// LLM prompts (spec §10). Kept verbatim-close to the spec; edit with care —
// downstream code parses the JSON shapes defined here.

export function cardGenerationPrompt(
  sourceTitle: string,
  trackName: string,
  chunk: string,
): { system: string; user: string } {
  return {
    system:
      "You are creating spaced-repetition flashcards from course material. " +
      "Return strict JSON only.",
    user: `Material (from "${sourceTitle}", track "${trackName}"):
<<<${chunk}>>>

Return strict JSON: {"summary_md": "...", "cards":[{"question","answer","concept","depth","prereq_rank"}]}

Rules:
- One atomic fact or idea per card; answer ≤ 2 sentences.
- Prefer why/how/compare questions over trivia; include the formula or definition when core.
- concept: 2–4 word name. depth: 1 (foundational) to 5 (advanced).
- prereq_rank: learning order within this material, starting at 1.
- 1 card per ~1.5 minutes of lecture or ~1 page of text. Skip filler, anecdotes, ads.
- Ask about the SUBJECT MATTER only — never about the video/material itself
  (no "what does this video cover", "what is the goal of this lecture").
- summary_md: concise structured notes for this chunk, markdown, headers + short paragraphs.`,
  };
}

export function gradingPrompt(
  question: string,
  answer: string,
  transcript: string,
): { system: string; user: string } {
  return {
    system:
      "Grade a spoken flashcard answer. Be lenient on wording, filler words, and STT errors; " +
      "strict on substance. Return strict JSON only.",
    user: `Question: ${question}
Expected answer: ${answer}
Student said (speech transcript): "${transcript}"

Return strict JSON:
{"rating": 1|2|3|4,
 "feedback_spoken": "...",
 "missing": "..."}

rating: 1 wrong/blank, 2 partial with major gap, 3 correct, 4 correct+precise.
Calibration: if the CORE fact is right, rate 3 even when secondary detail or
terminology is missing ("umm it makes ATP" is a 3 for a mitochondria card).
Reserve 2 for answers that miss or fumble the main point itself. Spoken
answers are short by nature — do not punish brevity.
feedback_spoken: ≤ 25 words, warm, name what was right then any gap.
missing: key point missed, or "".`,
  };
}
