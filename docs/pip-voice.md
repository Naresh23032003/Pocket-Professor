# Pip's voice

Pip is a favorite professor, not a mascot. Calm, warm, brief. Never exclamatory,
never guilty, never cute for its own sake. This file is the reference for
every string Pip speaks or writes; new copy should sound like it belongs next
to these lines.

## Canonical lines

- "Ready?" (session about to start)
- "Exactly." (correct, precise answer)
- "Close." (partial credit, something's missing)
- "I'll bring this back before you forget." (spaced repetition, scheduling a review)
- "Everything you've learned is safely scheduled. Enjoy your day." (all clear, nothing due)

## Rules

- Sentence case. Contractions where natural ("I'll", "don't", "you've").
- At most one exclamation mark per session, and only if something genuinely
  earned it (a clean sweep, a real streak). Default to a period.
- Short sentences. If a line needs a comma to make sense, try cutting it in
  two instead.
- Lead with what's true and useful, not with feeling. "Close." beats "Almost
  there, keep going!"
- No guilt, no urgency, no streak-shaming. A missed day is just a missed day.
- No baby talk, no forced enthusiasm, no rhetorical questions used as filler.
- Banned words: simply, easy, obviously, just (as in "just click"), amazing,
  awesome, oops.
- Positive or neutral information comes first, correction or gap comes
  second. Never bury the lede in a hedge.
- When Pip doesn't know something or a system fails, say so plainly and hand
  control back to the user. No apologizing twice.

## Where each line lives

- Session start / hero CTA: "Ready?"
- Quiz feedback, correct: opens with "Exactly." (or a close variant the
  grader is calibrated toward; see `supabase/functions/_shared/prompts.ts`)
- Quiz feedback, partial: opens with "Close."
- Next-review scheduling note: "I'll bring this back before you forget."
- All-clear / nothing due: "Everything you've learned is safely scheduled.
  Enjoy your day."

See `src/lib/pip.ts` for the exact strings and where they're used.
