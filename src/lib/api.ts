// Data access + edge-function calls. All Groq usage goes through edge
// functions; the client never holds an LLM key (spec §1).
import { applyReview } from "./fsrs";
import { supabase } from "./supabase";
import { fetchTranscript } from "./youtube";
import type {
  Card,
  CardState,
  CatalogItem,
  GradeResult,
  Profile,
  Rating,
  Source,
  Track,
} from "./types";

export interface TodayData {
  profile: Profile;
  tracks: Track[];
  cards: Card[];
  states: Map<string, CardState>;
  newSeenToday: number;
  /** ISO dates (yyyy-mm-dd) with ≥1 review, for the week consistency dots. */
  studyDaysThisWeek: Set<string>;
}

export async function fetchTodayData(userId: string): Promise<TodayData> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const weekAgo = new Date(startOfDay.getTime() - 6 * 86_400_000);

  // Ensure the access token is fresh before fanning out: parallel queries
  // fired with an expired stored token race the auto-refresh and 401.
  await supabase.auth.getSession();

  const [profileRes, tracksRes, cardsRes, statesRes, weekReviewsRes] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).single(),
      supabase.from("tracks").select("*").eq("user_id", userId),
      supabase.from("cards").select("*").eq("user_id", userId),
      supabase.from("card_state").select("*").eq("user_id", userId),
      supabase
        .from("reviews")
        .select("card_id, reviewed_at")
        .eq("user_id", userId)
        .gte("reviewed_at", weekAgo.toISOString()),
    ]);

  // Partial data poisons the whole screen (missing tracks disable Add,
  // missing states break the queue); fail loudly instead.
  const firstError =
    profileRes.error ?? tracksRes.error ?? cardsRes.error ?? statesRes.error ?? weekReviewsRes.error;
  if (firstError) throw firstError;

  const states = new Map<string, CardState>(
    ((statesRes.data ?? []) as CardState[]).map((s) => [s.card_id, s]),
  );

  const weekReviews = weekReviewsRes.data ?? [];
  const studyDaysThisWeek = new Set(
    weekReviews.map((r) => r.reviewed_at.slice(0, 10)),
  );

  // New cards seen today = today's reviews whose card had no prior review.
  const todayIso = startOfDay.toISOString();
  const firstSeen = new Map<string, string>();
  for (const r of weekReviews) {
    const prev = firstSeen.get(r.card_id);
    if (!prev || r.reviewed_at < prev) firstSeen.set(r.card_id, r.reviewed_at);
  }
  let newSeenToday = 0;
  for (const [cardId, at] of firstSeen) {
    const st = states.get(cardId);
    if (at >= todayIso && st && st.reps <= 2) newSeenToday++;
  }

  return {
    profile: profileRes.data as Profile,
    tracks: (tracksRes.data ?? []) as Track[],
    cards: (cardsRes.data ?? []) as Card[],
    states,
    newSeenToday,
    studyDaysThisWeek,
  };
}

/**
 * Commit a graded review: FSRS update + card_state upsert + lifecycle update
 * + append-only review row. Free practice must NOT call this (spec §4).
 */
export async function commitReview(args: {
  card: Card;
  state: CardState | null;
  rating: Rating;
  mode: "voice" | "text";
  transcript?: string;
  graderFeedback?: string;
}): Promise<string> {
  const { card, state, rating } = args;
  const scheduled = applyReview(state, card.state, rating);

  const { error: stateErr } = await supabase.from("card_state").upsert({
    card_id: card.id,
    user_id: card.user_id,
    ...scheduled.state,
  });
  if (stateErr) throw stateErr;

  const { error: cardErr } = await supabase
    .from("cards")
    .update({ state: scheduled.lifecycle })
    .eq("id", card.id);
  if (cardErr) throw cardErr;

  const { error: reviewErr } = await supabase.from("reviews").insert({
    user_id: card.user_id,
    card_id: card.id,
    rating,
    mode: args.mode,
    answer_transcript: args.transcript ?? null,
    grader_feedback: args.graderFeedback ?? null,
  });
  if (reviewErr) throw reviewErr;

  return scheduled.nextIntervalLabel;
}

export async function gradeAnswer(
  question: string,
  answer: string,
  transcript: string,
): Promise<GradeResult> {
  const { data, error } = await supabase.functions.invoke("grade-answer", {
    body: { question, answer, transcript },
  });
  if (error) throw error;
  return data as GradeResult;
}

/** Upload recorded audio to the transcribe edge function; returns the text. */
export async function transcribeAudio(uri: string): Promise<string> {
  const form = new FormData();
  // React Native FormData file part: { uri, name, type }.
  form.append("file", {
    uri,
    name: "answer.m4a",
    type: "audio/m4a",
  } as unknown as Blob);
  const { data, error } = await supabase.functions.invoke("transcribe", {
    body: form,
  });
  if (error) throw error;
  return (data as { text: string }).text;
}

/**
 * Create a sources row and kick off server-side ingestion. For YouTube we
 * fetch the transcript on-device first (datacenter IPs get bot-blocked by
 * YouTube; phones don't) and store it so the edge function can skip fetching.
 */
export async function addSource(args: {
  userId: string;
  trackId: string;
  kind: Source["kind"];
  title: string;
  url: string;
}): Promise<Source> {
  let rawText: string | null = null;
  if (args.kind === "youtube") {
    rawText = await fetchTranscript(args.url); // null → server-side fallback
  }

  const { data, error } = await supabase
    .from("sources")
    .insert({
      user_id: args.userId,
      track_id: args.trackId,
      kind: args.kind,
      title: args.title,
      url: args.url,
      raw_text: rawText,
    })
    .select()
    .single();
  if (error) throw error;

  // Fire-and-forget; the client watches sources.status for the outcome.
  supabase.functions
    .invoke("ingest-source", { body: { source_id: data.id } })
    .catch((err) => console.warn("ingest invoke failed", err));

  return data as Source;
}

/**
 * Add a curated catalog item. Curated picks have their coursework
 * precomputed (catalog_cards, via scripts/prepare-catalog.mjs), so the
 * server copies the ready-made cards into the user's account in one RPC,
 * with no LLM run. Falls back to live ingestion of the underlying URL for
 * items that haven't been prepared yet.
 */
export async function addCatalogSource(args: {
  userId: string;
  trackId: string;
  item: CatalogItem;
}): Promise<{ instant: boolean }> {
  const { data, error } = await supabase.rpc("clone_catalog_item", {
    item_id: args.item.id,
    target_track: args.trackId,
  });
  if (!error && data) return { instant: true };
  if (error) console.warn("clone_catalog_item failed, falling back", error);

  await addSource({
    userId: args.userId,
    trackId: args.trackId,
    kind: args.item.kind === "pdf_link" ? "pdf" : "youtube",
    title: args.item.title ?? "Untitled",
    url: args.item.url ?? "",
  });
  return { instant: false };
}
