// Transcript cleanup + chunking, shared by ingest-source and prepare-catalog.

export const CHUNK_CHARS = 12_000; // ~3k tokens

export function cleanText(text: string): string {
  return text
    .replace(/\[(music|applause|laughter)\]/gi, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function chunkText(text: string, size = CHUNK_CHARS): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    // Break on a sentence boundary when possible.
    if (end < text.length) {
      const cut = text.lastIndexOf(". ", end);
      if (cut > start + size / 2) end = cut + 1;
    }
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}
