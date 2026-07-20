// Ingestion pipeline (spec §3). Client creates a `sources` row, then invokes
// this with { source_id }; it polls/subscribes on `sources.status` for the result.
import { createClient } from "npm:@supabase/supabase-js@2";
import { chat, MODELS } from "../_shared/groq.ts";
import { cardGenerationPrompt } from "../_shared/prompts.ts";
import { chunkText, cleanText } from "../_shared/text.ts";

interface GeneratedCard {
  question: string;
  answer: string;
  concept: string;
  depth: number;
  prereq_rank: number;
}

Deno.serve(async (req) => {
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Authenticate the caller and confirm they own the source.
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: userData } = await admin.auth.getUser(jwt);
  if (!userData?.user) return json({ error: "unauthorized" }, 401);

  const { source_id } = await req.json();
  const { data: source } = await admin
    .from("sources")
    .select("*, tracks(name)")
    .eq("id", source_id)
    .eq("user_id", userData.user.id)
    .single();
  if (!source) return json({ error: "source not found" }, 404);

  await admin.from("sources").update({ status: "processing" }).eq("id", source_id);

  try {
    // 1. Get raw text.
    let rawText = source.raw_text as string | null;
    if (!rawText) {
      if (source.kind === "pdf") {
        rawText = await extractPdfText(admin, source.url);
      } else {
        rawText = await fetchYoutubeTranscript(source.url);
      }
    }
    if (!rawText || rawText.trim().length < 200) {
      throw new IngestError(
        source.kind === "pdf"
          ? "We couldn't read text from this PDF. It may be a scanned document. Vision fallback is coming soon."
          : "This video has no captions we can read. Try one with captions, or upgrade for full transcription.",
      );
    }

    // 2. Clean + chunk.
    const chunks = chunkText(cleanText(rawText));

    // 3. LLM pass per chunk → summary section + cards.
    const summaryParts: string[] = [];
    const cards: GeneratedCard[] = [];
    let rankOffset = 0;
    for (const chunk of chunks) {
      const { system, user } = cardGenerationPrompt(
        source.title ?? "Untitled",
        source.tracks?.name ?? "General",
        chunk,
      );
      const raw = await chat(system, user, {
        model: MODELS.generation,
        temperature: 0.4,
        json: true,
      });
      const parsed = JSON.parse(raw) as { summary_md: string; cards: GeneratedCard[] };
      summaryParts.push(parsed.summary_md);
      for (const c of parsed.cards ?? []) {
        cards.push({ ...c, prereq_rank: rankOffset + (c.prereq_rank ?? 1) });
      }
      rankOffset += (parsed.cards ?? []).length;
    }
    if (cards.length === 0) {
      throw new IngestError(
        "We couldn't find enough substance here to make cards. Try a longer or more technical source.",
      );
    }

    // 4. Insert cards as new (user reviews/trims them before they enter the queue).
    const { error: cardErr } = await admin.from("cards").insert(
      cards.map((c) => ({
        user_id: source.user_id,
        source_id: source.id,
        track_id: source.track_id,
        question: c.question,
        answer: c.answer,
        concept: c.concept,
        depth: clamp(c.depth ?? 1, 1, 5),
        prereq_rank: c.prereq_rank,
        state: "new",
      })),
    );
    if (cardErr) throw cardErr;

    await admin
      .from("sources")
      .update({
        status: "ready",
        raw_text: rawText,
        summary_md: summaryParts.join("\n\n"),
        failure_reason: null,
      })
      .eq("id", source_id);

    return json({ ok: true, card_count: cards.length });
  } catch (err) {
    const detail = err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
    const reason =
      err instanceof IngestError
        ? err.message
        : `Something went wrong while processing this source. (${detail})`;
    console.error("ingest failed", source_id, err);
    await admin
      .from("sources")
      .update({ status: "failed", failure_reason: reason })
      .eq("id", source_id);
    return json({ ok: false, error: reason }, 422);
  }
});

class IngestError extends Error {}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  kind?: string; // "asr" = auto-generated
}

/**
 * Fetch captions for a YouTube URL. Primary: the Innertube player API with an
 * Android client context (works from datacenter IPs where the watch page
 * doesn't). Fallback: watch-page scrape.
 */
async function fetchYoutubeTranscript(url: string | null): Promise<string> {
  if (!url) throw new IngestError("No URL was provided for this video.");
  const videoId = extractVideoId(url);
  if (!videoId) throw new IngestError("That doesn't look like a YouTube video link.");

  let tracks = await innertubeCaptionTracks(videoId);
  if (!tracks?.length) tracks = await watchPageCaptionTracks(url);
  if (!tracks?.length) {
    throw new IngestError(
      "We couldn't pull captions for this video from our servers. Add it from the app on your phone instead. That route works.",
    );
  }

  // Prefer human English captions, then auto-generated English, then anything.
  const track =
    tracks.find((t) => t.languageCode?.startsWith("en") && t.kind !== "asr") ??
    tracks.find((t) => t.languageCode?.startsWith("en")) ??
    tracks[0];

  const sep = track.baseUrl.includes("?") ? "&" : "?";
  const res = await fetch(`${track.baseUrl}${sep}fmt=json3`);
  if (!res.ok) {
    throw new IngestError("YouTube wouldn't hand over the captions. Try again in a minute.");
  }
  return parseCaptions(await res.text()).join("\n");
}

/** Handles both json3 (events/segs) and srv3 timedtext XML (<p t="ms">…</p>). */
function parseCaptions(payload: string): string[] {
  const lines: string[] = [];
  const push = (ms: number, raw: string) => {
    const text = raw
      .replace(/&amp;/g, "&")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return;
    const secs = Math.floor(ms / 1000);
    lines.push(`[${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}] ${text}`);
  };

  const trimmed = payload.trim();
  if (trimmed.startsWith("{")) {
    try {
      const data = JSON.parse(trimmed);
      for (const ev of data.events ?? []) {
        push(
          ev.tStartMs ?? 0,
          (ev.segs ?? []).map((s: { utf8?: string }) => s.utf8 ?? "").join(""),
        );
      }
    } catch {
      // fall through with whatever parsed
    }
    return lines;
  }
  for (const m of trimmed.matchAll(/<p[^>]*\bt="(\d+)"[^>]*>(.*?)<\/p>/gs)) {
    push(Number(m[1]), m[2].replace(/<[^>]+>/g, " "));
  }
  return lines;
}

function extractVideoId(url: string): string | null {
  const m =
    url.match(/[?&]v=([\w-]{11})/) ??
    url.match(/youtu\.be\/([\w-]{11})/) ??
    url.match(/\/(?:shorts|embed|live)\/([\w-]{11})/);
  return m ? m[1] : null;
}

async function innertubeCaptionTracks(videoId: string): Promise<CaptionTrack[] | null> {
  try {
    const res = await fetch(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11)",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "ANDROID",
              clientVersion: "20.10.38",
              androidSdkVersion: 30,
              hl: "en",
            },
          },
          videoId,
        }),
      },
    );
    if (!res.ok) return null;
    const body = await res.json();
    return body?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? null;
  } catch {
    return null;
  }
}

async function watchPageCaptionTracks(url: string): Promise<CaptionTrack[] | null> {
  try {
    const page = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } }).then(
      (r) => r.text(),
    );
    const m = page.match(/"captionTracks":(\[.*?\])/);
    return m ? JSON.parse(m[1].replace(/\\u0026/g, "&")) : null;
  } catch {
    return null;
  }
}

/**
 * Extract text for a PDF source. The url is either a storage path from the
 * in-app picker or, when it starts with http, a pasted web link (arxiv etc.)
 * fetched directly.
 */
async function extractPdfText(
  admin: ReturnType<typeof createClient>,
  storagePath: string | null,
): Promise<string> {
  if (!storagePath) throw new IngestError("No file was provided for this PDF.");

  let bytes: Uint8Array;
  if (/^https?:\/\//.test(storagePath)) {
    const res = await fetch(storagePath, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new IngestError("We couldn't fetch that link. Check that it's public.");
    bytes = new Uint8Array(await res.arrayBuffer());
    const isPdf =
      res.headers.get("content-type")?.includes("pdf") ||
      (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46);
    if (!isPdf) {
      // Not a PDF: treat it as a web page and strip the markup.
      return new TextDecoder()
        .decode(bytes)
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }
  } else {
    const { data, error } = await admin.storage.from("uploads").download(storagePath);
    if (error || !data) throw new IngestError("We couldn't download this PDF from storage.");
    bytes = new Uint8Array(await data.arrayBuffer());
  }

  const { extractText } = await import("npm:unpdf@0.11.0");
  const { text } = await extractText(bytes, { mergePages: true });
  return text;
}
