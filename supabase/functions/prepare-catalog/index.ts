// Admin-only: precompute coursework for a curated catalog item.
//
// The driver (scripts/prepare-catalog.mjs) runs on a dev machine, fetches
// YouTube transcripts there (residential IPs are not bot-blocked), and posts
// them here one video at a time. This function runs the Groq generation pass
// and stores cards + summary on the catalog tables; users then copy the
// finished coursework via clone_catalog_item() with no LLM cost.
//
// Auth: verify_jwt is off for this function; callers must instead present
// the PREPARE_CATALOG_ADMIN_KEY secret in x-admin-key. Never call this
// from the app.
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
  const adminKey = Deno.env.get("PREPARE_CATALOG_ADMIN_KEY");
  if (!adminKey || req.headers.get("x-admin-key") !== adminKey) {
    return json({ error: "unauthorized" }, 401);
  }
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const body = await req.json();

  if (body.action === "models") {
    // Diagnostic: which Groq models this key can use.
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${Deno.env.get("GROQ_API_KEY")}` },
    });
    return json(await res.json(), res.status);
  }

  const itemId = body.catalog_item_id as string;
  const { data: item } = await admin
    .from("catalog_items")
    .select("*")
    .eq("id", itemId)
    .single();
  if (!item) return json({ error: "catalog item not found" }, 404);

  if (body.action === "reset") {
    await admin.from("catalog_cards").delete().eq("catalog_item_id", itemId);
    await admin.from("catalog_items").update({ summary_md: null }).eq("id", itemId);
    return json({ ok: true });
  }
  if (body.action !== "ingest") return json({ error: "unknown action" }, 400);
  try {
    return await ingest(admin, item, body);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json({ ok: false, error: msg.slice(0, 300) }, 500);
  }
});

// deno-lint-ignore no-explicit-any
async function ingest(admin: any, item: any, body: any): Promise<Response> {
  const itemId = body.catalog_item_id as string;

  // Text arrives from the driver (YouTube transcripts), or we fetch it here
  // for documents (PDF / web page), which datacenter IPs can fetch fine.
  let rawText = (body.raw_text as string | null) ?? null;
  if (!rawText && body.fetch_url) rawText = await fetchDocumentText(body.fetch_url);
  if (!rawText || rawText.trim().length < 200) {
    return json({ ok: false, error: "not enough text to ingest" }, 422);
  }

  const rankBase = (body.rank_offset as number | undefined) ?? 0;
  const section = (body.section_title as string | undefined) ?? item.title ?? "Untitled";

  // Optional model override: Groq free-tier token budgets are per model and
  // per day, so bulk runs can use a model whose budget is not exhausted.
  const allowedModels = new Set<string>([
    MODELS.generation,
    "llama-3.1-8b-instant",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.6-27b",
  ]);
  const model =
    body.model && allowedModels.has(body.model) ? (body.model as string) : MODELS.generation;

  // The driver windows long material across calls (chunk_start/chunk_limit)
  // so a single invocation stays inside the edge wall-clock limit. Chunks
  // are smaller than ingest-source's: free-tier Groq caps a single request
  // at 6-8k tokens (TPM), and input + max_tokens must fit under it.
  const allChunks = chunkText(cleanText(rawText), 8_000);
  const start = (body.chunk_start as number | undefined) ?? 0;
  const limit = (body.chunk_limit as number | undefined) ?? allChunks.length;
  const chunks = allChunks.slice(start, start + limit);
  const summaryParts: string[] = [];
  const cards: GeneratedCard[] = [];
  let offset = 0;
  for (const chunk of chunks) {
    const { system, user } = cardGenerationPrompt(section, item.track_template, chunk);
    const raw = await chat(system, user, {
      model,
      temperature: 0.4,
      json: true,
      maxTokens: 3000,
    });
    const parsed = JSON.parse(raw) as { summary_md: string; cards: GeneratedCard[] };
    summaryParts.push(parsed.summary_md);
    for (const c of parsed.cards ?? []) {
      cards.push({ ...c, prereq_rank: rankBase + offset + (c.prereq_rank ?? 1) });
    }
    offset += (parsed.cards ?? []).length;
  }

  if (cards.length > 0) {
    const { error } = await admin.from("catalog_cards").insert(
      cards.map((c) => ({
        catalog_item_id: itemId,
        question: c.question,
        answer: c.answer,
        concept: c.concept,
        depth: clamp(c.depth ?? 1, 1, 5),
        prereq_rank: c.prereq_rank,
      })),
    );
    if (error) return json({ ok: false, error: error.message }, 500);
  }

  // Append this section's notes under a header so a multi-video playlist
  // reads as one continuous set of course notes. The comment marker is the
  // driver's resume signal: model-written "## " headers inside the notes
  // must not be mistaken for section boundaries.
  const header = body.section_title
    ? `<!-- section: ${body.section_title} -->\n## ${body.section_title}\n\n`
    : "";
  const prior = item.summary_md ? `${item.summary_md}\n\n` : "";
  await admin
    .from("catalog_items")
    .update({ summary_md: prior + header + summaryParts.join("\n\n") })
    .eq("id", itemId);

  return json({ ok: true, card_count: cards.length, total_chunks: allChunks.length });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Fetch a document URL: PDFs go through unpdf, HTML gets its tags stripped. */
async function fetchDocumentText(url: string): Promise<string | null> {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  const isPdf =
    res.headers.get("content-type")?.includes("pdf") ||
    (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46);
  if (isPdf) {
    const { extractText } = await import("npm:unpdf@0.11.0");
    const { text } = await extractText(bytes, { mergePages: true });
    return text;
  }
  const html = new TextDecoder().decode(bytes);
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
