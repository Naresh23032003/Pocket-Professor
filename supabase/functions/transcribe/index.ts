// STT proxy (spec §1): client records audio, posts it here as multipart form
// data; we forward to Groq Whisper large-v3-turbo and return { text }.
// Fallback for offline is on-device STT (expo-speech-recognition), client-side.
import { createClient } from "npm:@supabase/supabase-js@2";
import { transcribe } from "../_shared/groq.ts";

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

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return new Response(JSON.stringify({ error: "missing file" }), { status: 400 });
  }
  // Answers are short; anything huge is a client bug, not an answer.
  if (file.size > 10 * 1024 * 1024) {
    return new Response(JSON.stringify({ error: "file too large" }), { status: 413 });
  }

  try {
    const text = await transcribe(file, file.name || "answer.m4a");
    return new Response(JSON.stringify({ text }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("transcription failed", err);
    return new Response(JSON.stringify({ error: "transcription failed" }), {
      status: 502,
    });
  }
});
