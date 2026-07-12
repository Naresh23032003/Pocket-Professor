// FSRS scheduling via ts-fsrs (spec §4): default parameters, retention 0.9.
// State lives in Postgres (card_state); this module is pure — map row in,
// review, map row out.
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating as FsrsRating,
  State,
  type Card as FsrsCard,
  type Grade,
} from "ts-fsrs";
import type { CardLifecycle, CardState, Rating } from "./types";

const scheduler = fsrs(generatorParameters({ request_retention: 0.9 }));

const RATING_MAP: Record<Rating, Grade> = {
  1: FsrsRating.Again,
  2: FsrsRating.Hard,
  3: FsrsRating.Good,
  4: FsrsRating.Easy,
};

function lifecycleToState(lifecycle: CardLifecycle): State {
  switch (lifecycle) {
    case "learning":
      return State.Learning;
    case "review":
      return State.Review;
    default:
      return State.New;
  }
}

function stateToLifecycle(state: State): CardLifecycle {
  switch (state) {
    case State.Review:
      return "review";
    case State.Learning:
    case State.Relearning:
      return "learning";
    default:
      return "new";
  }
}

function toFsrsCard(row: CardState | null, lifecycle: CardLifecycle): FsrsCard {
  if (!row || row.reps === 0) return createEmptyCard(new Date());
  const card = createEmptyCard(new Date());
  card.stability = row.stability ?? card.stability;
  card.difficulty = row.difficulty ?? card.difficulty;
  card.due = row.due ? new Date(row.due) : card.due;
  card.reps = row.reps;
  card.lapses = row.lapses;
  card.last_review = row.last_review ? new Date(row.last_review) : undefined;
  card.state = lifecycleToState(lifecycle);
  if (card.last_review && row.due) {
    card.scheduled_days = Math.max(
      0,
      Math.round(
        (new Date(row.due).getTime() - card.last_review.getTime()) / 86_400_000,
      ),
    );
  }
  return card;
}

export interface ScheduledReview {
  state: Pick<
    CardState,
    "stability" | "difficulty" | "due" | "reps" | "lapses" | "last_review"
  >;
  lifecycle: CardLifecycle;
  /** e.g. "8 days" — for the FSRS grade chip on the feedback screen. */
  nextIntervalLabel: string;
}

/** Apply a review at `now` and return the updated memory state. */
export function applyReview(
  row: CardState | null,
  lifecycle: CardLifecycle,
  rating: Rating,
  now: Date = new Date(),
): ScheduledReview {
  const next = scheduler.next(toFsrsCard(row, lifecycle), now, RATING_MAP[rating]);
  const card = next.card;
  return {
    state: {
      stability: card.stability,
      difficulty: card.difficulty,
      due: card.due.toISOString(),
      reps: card.reps,
      lapses: card.lapses,
      last_review: now.toISOString(),
    },
    lifecycle: stateToLifecycle(card.state),
    nextIntervalLabel: intervalLabel(now, card.due),
  };
}

/** Preview the "next review in …" label for each grade without committing. */
export function previewIntervals(
  row: CardState | null,
  lifecycle: CardLifecycle,
  now: Date = new Date(),
): Record<Rating, string> {
  const log = scheduler.repeat(toFsrsCard(row, lifecycle), now);
  return {
    1: intervalLabel(now, log[FsrsRating.Again].card.due),
    2: intervalLabel(now, log[FsrsRating.Hard].card.due),
    3: intervalLabel(now, log[FsrsRating.Good].card.due),
    4: intervalLabel(now, log[FsrsRating.Easy].card.due),
  };
}

function intervalLabel(now: Date, due: Date): string {
  const mins = Math.round((due.getTime() - now.getTime()) / 60_000);
  if (mins < 60) return `${Math.max(1, mins)} min`;
  if (mins < 60 * 36) return `${Math.round(mins / 60)} hours`;
  const days = Math.round(mins / (60 * 24));
  if (days < 30) return `${days} days`;
  return `${Math.round(days / 30)} months`;
}
