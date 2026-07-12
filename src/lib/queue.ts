// Daily queue construction (spec §4). Pure function, unit-testable.
//
// 1. Due cards first — overdue-longest first, round-robin across tracks.
// 2. Then new cards up to (daily limit − new seen today), by track priority
//    score, then prereq_rank within source (foundations before advanced).
// 3. Cap at ~session_target_minutes (≈20s/card); report the overflow count
//    ("and 12 more") instead of an endless queue.
import type { Card, CardState, Profile, Track } from "./types";

export const SECONDS_PER_CARD = 20;

export interface QueueCard {
  card: Card;
  state: CardState | null;
  isNew: boolean;
}

export interface DailyQueue {
  cards: QueueCard[];
  /** Cards due today but beyond the session cap — "and N more". */
  overflow: number;
  dueCount: number;
  newCount: number;
  estimatedMinutes: number;
}

/** Priority score: user priority × exam proximity boost (spec §4.3). */
export function trackPriorityScore(track: Track, now: Date): number {
  let score = track.priority;
  if (track.exam_date) {
    const days = (new Date(track.exam_date).getTime() - now.getTime()) / 86_400_000;
    if (days >= 0 && days <= 7) score *= 3;
    else if (days >= 0 && days <= 30) score *= 2;
  }
  return score;
}

export function buildDailyQueue(
  cards: Card[],
  states: Map<string, CardState>,
  tracks: Track[],
  profile: Pick<Profile, "daily_new_card_limit" | "session_target_minutes">,
  newSeenToday: number,
  now: Date = new Date(),
): DailyQueue {
  const active = cards.filter((c) => c.state !== "suspended");

  // --- Due cards: overdue-longest first within each track, then round-robin.
  const due = active
    .filter((c) => {
      const s = states.get(c.id);
      return c.state !== "new" && s?.due && new Date(s.due) <= now;
    })
    .sort(
      (a, b) =>
        new Date(states.get(a.id)!.due!).getTime() -
        new Date(states.get(b.id)!.due!).getTime(),
    );

  const byTrack = new Map<string, Card[]>();
  for (const c of due) {
    const key = c.track_id ?? "none";
    if (!byTrack.has(key)) byTrack.set(key, []);
    byTrack.get(key)!.push(c);
  }
  // Track order by most-overdue head card, so the longest-waiting subject leads.
  const trackQueues = [...byTrack.values()];
  const interleavedDue: Card[] = [];
  while (trackQueues.some((q) => q.length > 0)) {
    for (const q of trackQueues) {
      const next = q.shift();
      if (next) interleavedDue.push(next);
    }
  }

  // --- New cards: track priority score → prereq_rank within source.
  const newBudget = Math.max(0, profile.daily_new_card_limit - newSeenToday);
  const scores = new Map(tracks.map((t) => [t.id, trackPriorityScore(t, now)]));
  const fresh = active
    .filter((c) => c.state === "new")
    .sort((a, b) => {
      const scoreDiff =
        (scores.get(b.track_id ?? "") ?? 1) - (scores.get(a.track_id ?? "") ?? 1);
      if (scoreDiff !== 0) return scoreDiff;
      if (a.source_id !== b.source_id) {
        return (a.source_id ?? "").localeCompare(b.source_id ?? "");
      }
      return (a.prereq_rank ?? 0) - (b.prereq_rank ?? 0);
    })
    .slice(0, newBudget);

  const ordered: QueueCard[] = [
    ...interleavedDue.map((card) => ({
      card,
      state: states.get(card.id) ?? null,
      isNew: false,
    })),
    ...fresh.map((card) => ({
      card,
      state: states.get(card.id) ?? null,
      isNew: true,
    })),
  ];

  // --- Session cap: ~20s per card, "and N more" beyond it.
  const cap = Math.max(
    1,
    Math.round((profile.session_target_minutes * 60) / SECONDS_PER_CARD),
  );
  const session = ordered.slice(0, cap);

  return {
    cards: session,
    overflow: ordered.length - session.length,
    dueCount: session.filter((q) => !q.isNew).length,
    newCount: session.filter((q) => q.isNew).length,
    estimatedMinutes: Math.max(
      1,
      Math.round((session.length * SECONDS_PER_CARD) / 60),
    ),
  };
}

/**
 * Pick cards for free practice: random, and the caller must NOT write any
 * FSRS update or review row for these (spec §4 — "doesn't affect your schedule").
 */
export function pickFreePractice(cards: Card[], count = 10): Card[] {
  const pool = cards.filter((c) => c.state !== "suspended" && c.state !== "new");
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}
