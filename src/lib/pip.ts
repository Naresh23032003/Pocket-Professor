// Pip's voice (spec §9, docs/pip-voice.md): warm, brief, dryly encouraging.
// A favorite professor, not a mascot. Sentence case, contractions, ≤1
// exclamation mark per session. Banned everywhere: "simply", "easy",
// "obviously", guilt, urgency, baby talk.

export const pip = {
  ready: "Ready?",
  letsBegin: "Let's begin",
  sessionDone: "Done. See you tomorrow.",
  allClear: "Everything you've learned is safely scheduled. Enjoy your day.",
  freePracticeLabel: "Free practice",
  freePracticeNote: "Doesn't affect your schedule",
  learnMoreLabel: "Learn more new cards",
  sttUnclearOnce:
    "I couldn't quite catch that. Noisy room, maybe. Want to type it instead?",
  suggestHoldToTalk:
    "The mic keeps missing you. Hold-to-talk is steadier. Want to switch? It's in settings.",
  gradeFail: "I couldn't grade that one. Check the answer and grade yourself.",
  notificationOffer:
    "Want a quiet daily reminder? One per day at most, you pick the time.",
  autoQuietedNotice:
    "Reminders weren't landing, so I've switched to a weekly summary. Turn daily back on anytime in settings.",
} as const;

/** "I'll bring this back before you forget, in {label}." Scheduling, framed as a promise, not a fact. */
export function nextReviewLine(label: string): string {
  return `I'll bring this back before you forget, in ${label}.`;
}

/** "{n} cards due · about {m} min", informative, never emotional leverage. */
export function notificationBody(due: number, minutes: number): string {
  return `${due} card${due === 1 ? "" : "s"} due · about ${minutes} min`;
}

export function weeklyDigestBody(due: number): string {
  return `You have ${due} card${due === 1 ? "" : "s"} due this week`;
}

/** Rotating neutral-warm variants for the daily reminder title. */
const reminderTitles = [
  "Pocket Professor",
  "A few minutes with Pip",
  "Today's review is short",
];

export function reminderTitle(dayOfYear: number): string {
  return reminderTitles[dayOfYear % reminderTitles.length];
}

/** Session-end line, occasionally noting real progress. Intrinsic-first. */
export function sessionSignoff(reviewed: number, correct: number): string {
  if (reviewed === 0) return pip.allClear;
  if (correct === reviewed && reviewed >= 5) {
    return `Clean sweep, ${reviewed} for ${reviewed}. Done. See you tomorrow.`;
  }
  return pip.sessionDone;
}
