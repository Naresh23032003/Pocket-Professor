// Client-side YouTube caption fetch. Runs on the device because YouTube
// blocks datacenter IPs ("sign in to confirm you're not a bot") but not
// phones. The transcript is stored on the source row; the edge function
// only fetches server-side as a fallback when this fails.

interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  kind?: string; // "asr" = auto-generated
}

export function extractVideoId(url: string): string | null {
  const m =
    url.match(/[?&]v=([\w-]{11})/) ??
    url.match(/youtu\.be\/([\w-]{11})/) ??
    url.match(/\/(?:shorts|embed|live)\/([\w-]{11})/);
  return m ? m[1] : null;
}

export function isYoutubeUrl(url: string): boolean {
  return extractVideoId(url) !== null;
}

/** Returns "[m:ss] line" transcript, or null if no captions are available. */
export async function fetchTranscript(url: string): Promise<string | null> {
  const videoId = extractVideoId(url);
  if (!videoId) return null;
  try {
    const res = await fetch(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // YouTube only serves the ANDROID client payload to its UA.
          "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11)",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "ANDROID",
              clientVersion: "20.10.38",
              androidSdkVersion: 30,
              hl: "en",
            },
          },
          videoId,
        }),
      },
    );
    if (!res.ok) return null;
    const body = await res.json();
    const tracks: CaptionTrack[] =
      body?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    if (!tracks.length) return null;

    const track =
      tracks.find((t) => t.languageCode?.startsWith("en") && t.kind !== "asr") ??
      tracks.find((t) => t.languageCode?.startsWith("en")) ??
      tracks[0];

    const sep = track.baseUrl.includes("?") ? "&" : "?";
    const capRes = await fetch(`${track.baseUrl}${sep}fmt=json3`);
    if (!capRes.ok) return null;
    const lines = parseCaptions(await capRes.text());
    return lines.length ? lines.join("\n") : null;
  } catch {
    return null;
  }
}

/**
 * Parse caption payloads into "[m:ss] line" rows. YouTube may return json3
 * (events/segs) or srv3 timedtext XML (<p t="ms">…</p>) regardless of the
 * fmt param, depending on client type — handle both.
 */
export function parseCaptions(payload: string): string[] {
  const lines: string[] = [];
  const push = (ms: number, raw: string) => {
    const text = decodeEntities(raw).replace(/\s+/g, " ").trim();
    if (!text) return;
    const secs = Math.floor(ms / 1000);
    lines.push(
      `[${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}] ${text}`,
    );
  };

  const trimmed = payload.trim();
  if (trimmed.startsWith("{")) {
    try {
      const data = JSON.parse(trimmed);
      for (const ev of data.events ?? []) {
        const text = (ev.segs ?? [])
          .map((s: { utf8?: string }) => s.utf8 ?? "")
          .join("");
        push(ev.tStartMs ?? 0, text);
      }
      return lines;
    } catch {
      return [];
    }
  }

  // srv3 / timedtext XML.
  for (const m of trimmed.matchAll(/<p[^>]*\bt="(\d+)"[^>]*>(.*?)<\/p>/gs)) {
    push(Number(m[1]), m[2].replace(/<[^>]+>/g, " "));
  }
  return lines;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}
