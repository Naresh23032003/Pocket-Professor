// Spoken-answer grading (spec §5, §10). Small fast model, temperature 0.
// Latency matters: feedback audio must start ~2.5s after mic release.
import { createClient } from "npm:@supabase/supabase-js@2";
import { chat, MODELS } from "../_shared/groq.ts";
import { gradingPrompt } from "../_shared/prompts.ts";

interface GradeResult {
  rating: 1 | 2 | 3 | 4;
  feedback_spoken: string;
  missing: string;
}

Deno.serve(async (req) => {
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: userData } = await admin.auth.getUser(jwt);
  if (!userData?.user) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }

  const { question, answer, transcript } = await req.json();
  if (!question || !answer || typeof transcript !== "string") {
    return new Response(JSON.stringify({ error: "bad request" }), { status: 400 });
  }

  const { system, user } = gradingPrompt(question, answer, transcript);
  const raw = await chat(system, user, {
    model: MODELS.grading,
    temperature: 0,
    maxTokens: 256,
    json: true,
  });

  let result: GradeResult;
  try {
    const parsed = JSON.parse(raw);
    result = {
      rating: [1, 2, 3, 4].includes(parsed.rating) ? parsed.rating : 2,
      feedback_spoken: String(parsed.feedback_spoken ?? "").slice(0, 200),
      missing: String(parsed.missing ?? ""),
    };
  } catch {
    // Grader glitched — fail soft, let the user self-grade.
    result = {
      rating: 2,
      feedback_spoken: "I couldn't grade that one — check the answer and grade yourself.",
      missing: "",
    };
  }

  return new Response(JSON.stringify(result), {
    headers: { "Content-Type": "application/json" },
  });
});
