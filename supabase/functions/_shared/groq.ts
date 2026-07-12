// Shared Groq helpers for edge functions.
// All Groq calls happen server-side; the client never sees the key. (spec §1)

const GROQ_BASE = "https://api.groq.com/openai/v1";

export const MODELS = {
  generation: "llama-3.3-70b-versatile", // card generation + summaries
  grading: "llama-3.1-8b-instant", // fast spoken-answer grading
  whisper: "whisper-large-v3-turbo", // STT
  vision: "meta-llama/llama-4-scout-17b-16e-instruct", // slide/diagram reading
} as const;

function apiKey(): string {
  const key = Deno.env.get("GROQ_API_KEY");
  if (!key) throw new Error("GROQ_API_KEY is not set");
  return key;
}

export interface ChatOptions {
  model: string;
  temperature?: number;
  maxTokens?: number;
  json?: boolean; // request strict JSON output
}

export async function chat(
  system: string,
  user: string,
  opts: ChatOptions,
): Promise<string> {
  const res = await fetch(`${GROQ_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.model,
      temperature: opts.temperature ?? 0,
      max_tokens: opts.maxTokens ?? 4096,
      response_format: opts.json ? { type: "json_object" } : undefined,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Groq ${opts.model} failed: ${res.status} ${await res.text()}`);
  }
  const body = await res.json();
  return body.choices[0].message.content as string;
}

/** Transcribe audio with Groq Whisper. Accepts the raw file blob. */
export async function transcribe(file: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.append("file", file, filename);
  form.append("model", MODELS.whisper);
  form.append("response_format", "json");
  const res = await fetch(`${GROQ_BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Groq whisper failed: ${res.status} ${await res.text()}`);
  }
  const body = await res.json();
  return body.text as string;
}
