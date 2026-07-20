// One-time admin run: precompute coursework for the curated catalog.
//
// Runs on a dev machine because YouTube serves captions to residential IPs
// but bot-blocks datacenters. For each catalog item this fetches transcripts
// locally (expanding playlists into their videos), then posts each video's
// text to the prepare-catalog edge function, which does the Groq generation
// and writes catalog_cards + catalog_items.summary_md. Items that already
// have cards are skipped, so the run is resumable.
//
// Usage:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/prepare-catalog.mjs
// Flags:
//   --item <substring>   only items whose title matches (case-insensitive)
//   --max-videos <n>     videos per playlist (default 12, 0 = all)
//   --force              reset and regenerate even if cards exist
//   --model <id>         Groq model override (free-tier daily token budgets
//                        are per model, so bulk runs can pick a fresh one)

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_KEY = process.env.PREPARE_CATALOG_ADMIN_KEY;
if (!SUPABASE_URL || !SERVICE_KEY || !ADMIN_KEY) {
  console.error(
    "Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and PREPARE_CATALOG_ADMIN_KEY " +
      "(the same value stored with: supabase secrets set PREPARE_CATALOG_ADMIN_KEY=...).",
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const ITEM_FILTER = flag("--item")?.toLowerCase();
const MAX_VIDEOS = Number(flag("--max-videos") ?? 12);
const FORCE = args.includes("--force");

// Free-tier Groq token budgets are daily and per model. When one model's
// budget runs out mid-run, rotate to the next; give up only when the whole
// chain is exhausted. --model puts a preferred model at the front.
const MODEL_CHAIN = [
  ...(flag("--model") ? [flag("--model")] : []),
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
].filter((m, i, a) => a.indexOf(m) === i);
let modelIdx = 0;

class BudgetExhausted extends Error {}

const rest = (path, init = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

async function callPrepare(payload) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/prepare-catalog`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-key": ADMIN_KEY },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    throw new Error(`prepare-catalog ${res.status}: ${body.error ?? "unknown"}`);
  }
  return body;
}

// ---------- YouTube (same innertube route as src/lib/youtube.ts) ----------

const ANDROID_CLIENT = {
  headers: {
    "Content-Type": "application/json",
    "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11)",
  },
  context: {
    client: {
      clientName: "ANDROID",
      clientVersion: "20.10.38",
      androidSdkVersion: 30,
      hl: "en",
    },
  },
};

function extractVideoId(url) {
  const m =
    url.match(/[?&]v=([\w-]{11})/) ??
    url.match(/youtu\.be\/([\w-]{11})/) ??
    url.match(/\/(?:shorts|embed|live)\/([\w-]{11})/);
  return m ? m[1] : null;
}

function extractPlaylistId(url) {
  const m = url.match(/[?&]list=([\w-]+)/);
  return m ? m[1] : null;
}

/** Returns { title, text } or null when the video has no usable captions. */
async function fetchTranscript(videoId) {
  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: ANDROID_CLIENT.headers,
    body: JSON.stringify({ context: ANDROID_CLIENT.context, videoId }),
  });
  if (!res.ok) return null;
  const body = await res.json();
  const title = body?.videoDetails?.title ?? videoId;
  const tracks = body?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  if (!tracks.length) return null;
  const track =
    tracks.find((t) => t.languageCode?.startsWith("en") && t.kind !== "asr") ??
    tracks.find((t) => t.languageCode?.startsWith("en")) ??
    tracks[0];
  const sep = track.baseUrl.includes("?") ? "&" : "?";
  const capRes = await fetch(`${track.baseUrl}${sep}fmt=json3`);
  if (!capRes.ok) return null;
  const lines = parseCaptions(await capRes.text());
  return lines.length ? { title, text: lines.join("\n") } : null;
}

function parseCaptions(payload) {
  const lines = [];
  const push = (ms, raw) => {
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
        push(ev.tStartMs ?? 0, (ev.segs ?? []).map((s) => s.utf8 ?? "").join(""));
      }
    } catch {}
    return lines;
  }
  for (const m of trimmed.matchAll(/<p[^>]*\bt="(\d+)"[^>]*>(.*?)<\/p>/gs)) {
    push(Number(m[1]), m[2].replace(/<[^>]+>/g, " "));
  }
  return lines;
}

/**
 * Ordered video ids from the first page of a playlist (up to ~100). The
 * page markup changes often, but the ordered "videoId" occurrences in its
 * embedded data stay stable; titles come from the player API later.
 */
async function fetchPlaylistVideos(listId) {
  const page = await fetch(`https://www.youtube.com/playlist?list=${listId}&hl=en`, {
    headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en" },
  }).then((r) => r.text());
  const ids = [];
  const seen = new Set();
  for (const m of page.matchAll(/"videoId":"([\w-]{11})"/g)) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      ids.push(m[1]);
    }
  }
  return ids.map((id) => ({ id }));
}

// ---------- main ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ingestSection(item, payload, attempt = 1) {
  try {
    return await callPrepare({
      action: "ingest",
      catalog_item_id: item.id,
      model: MODEL_CHAIN[modelIdx],
      ...payload,
    });
  } catch (err) {
    // Daily budget exhausted for this model: rotate instead of waiting.
    if (/tokens per day|TPD/.test(err.message)) {
      modelIdx++;
      if (modelIdx >= MODEL_CHAIN.length) throw new BudgetExhausted(err.message);
      console.log(`    daily budget hit, switching model to ${MODEL_CHAIN[modelIdx]}`);
      return ingestSection(item, payload, attempt);
    }
    if (attempt >= 3) throw err;
    console.log(`    retrying after error: ${err.message}`);
    await sleep(45_000);
    return ingestSection(item, payload, attempt + 1);
  }
}

const WINDOW = 2; // chunks per edge call, keeps each call under the wall-clock cap

/** Ingest one section (a video or a document) a few chunks per call. */
async function ingestWindowed(item, base, sectionTitle, rankOffset) {
  let start = 0;
  let totalChunks = Infinity;
  let cards = 0;
  while (start < totalChunks) {
    const res = await ingestSection(item, {
      ...base,
      section_title: start === 0 ? sectionTitle : undefined,
      rank_offset: rankOffset + cards,
      chunk_start: start,
      chunk_limit: WINDOW,
    });
    totalChunks = res.total_chunks;
    cards += res.card_count;
    start += WINDOW;
    if (start < totalChunks) await sleep(2_000);
  }
  return cards;
}

const itemsRes = await rest("catalog_items?select=*&order=track_template,order_rank");
const items = await itemsRes.json();
if (!Array.isArray(items)) {
  console.error("Could not list catalog items:", items);
  process.exit(1);
}

async function cardCount(itemId) {
  const res = await rest(`catalog_cards?select=id&catalog_item_id=eq.${itemId}&limit=1`, {
    method: "HEAD",
    headers: { Prefer: "count=exact" },
  });
  return Number(res.headers.get("content-range")?.split("/")[1] ?? 0);
}

let incomplete = 0;

for (const item of items) {
  if (ITEM_FILTER && !item.title?.toLowerCase().includes(ITEM_FILTER)) continue;
  const existingCards = FORCE ? 0 : await cardCount(item.id);
  // Playlists resume mid-way (each finished video left a "## " header in
  // summary_md); everything else is all-or-nothing.
  if (existingCards > 0 && item.kind !== "playlist") {
    console.log(`skip (already prepared): ${item.title}`);
    continue;
  }
  console.log(`\n=== ${item.title} [${item.kind}] ===`);
  if (existingCards === 0) await callPrepare({ action: "reset", catalog_item_id: item.id });

  try {
    if (item.kind === "pdf_link") {
      const count = await ingestWindowed(item, { fetch_url: item.url }, undefined, 0);
      console.log(`  document -> ${count} cards`);
      continue;
    }

    let videos;
    if (item.kind === "playlist") {
      const listId = extractPlaylistId(item.url);
      videos = listId ? await fetchPlaylistVideos(listId) : [];
      if (MAX_VIDEOS > 0 && videos.length > MAX_VIDEOS) {
        console.log(`  playlist has ${videos.length} videos, taking first ${MAX_VIDEOS}`);
        videos = videos.slice(0, MAX_VIDEOS);
      }
    } else {
      const id = extractVideoId(item.url);
      videos = id ? [{ id, title: item.title }] : [];
    }
    if (!videos.length) {
      console.log("  no videos resolved, skipping");
      incomplete++;
      continue;
    }

    let rankOffset = existingCards > 0 ? existingCards : 0;
    let total = 0;
    if (existingCards > 0) {
      console.log(`  resuming (${existingCards} cards so far)`);
    }
    for (const [i, video] of videos.entries()) {
      const t = await fetchTranscript(video.id);
      if (!t || t.text.length < 200) {
        console.log(`  ${i + 1}/${videos.length} ${video.id}: no captions, skipped`);
        continue;
      }
      // Videos finished by an earlier run left a section marker.
      if (
        existingCards > 0 &&
        (item.summary_md ?? "").includes(`<!-- section: ${t.title} -->`)
      ) {
        console.log(`  ${i + 1}/${videos.length} ${t.title}: already done`);
        continue;
      }
      const count = await ingestWindowed(
        item,
        { raw_text: t.text },
        videos.length > 1 ? t.title : undefined,
        rankOffset,
      );
      rankOffset += count;
      total += count;
      console.log(`  ${i + 1}/${videos.length} ${t.title}: ${count} cards`);
      await sleep(2_000); // stay friendly to Groq TPM limits
    }
    console.log(`  total: ${total} cards`);
  } catch (err) {
    console.error(`  FAILED: ${err.message}`);
    incomplete++;
    if (err instanceof BudgetExhausted) {
      console.error("\nAll model budgets are exhausted for today. Rerun later to resume.");
      break;
    }
  }
}

// Machine-readable tail so a wrapper loop can decide whether to run again.
console.log(`\nINCOMPLETE: ${incomplete}`);
console.log("Done.");
