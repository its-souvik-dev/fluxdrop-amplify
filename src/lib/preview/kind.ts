import { splitName } from "@/utils/format";

export type PreviewKind = "image" | "pdf" | "video" | "audio" | "word" | "sheet" | "slides" | "table" | "text" | "unknown" | "none";

const IMAGE: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif", bmp: "image/bmp", ico: "image/x-icon", svg: "image/svg+xml", heic: "image/heic", heif: "image/heif" };
const VIDEO: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", ogv: "video/ogg" };
const AUDIO: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", opus: "audio/ogg", flac: "audio/flac" };
const NONE = /^(zip|7z|rar|gz|tgz|tar|bz2|xz|exe|dmg|pkg|msi|apk|iso|bin|age|doc|xls|ppt|woff2?|ttf|otf|wasm|psd|ai|sqlite|db)$/;
const TEXT = /^(txt|md|markdown|json|xml|html?|css|m?[jt]sx?|cjs|py|rb|go|rs|java|c|h|cpp|cs|php|sh|sql|ya?ml|toml|ini|conf|env|log|srt|vtt|tex|svelte|vue|swift|kt)$/;

/** What a file can be shown as. "unknown" means its contents decide: it's shown if it turns out to be text. */
export function previewKind(name: string, type = ""): PreviewKind {
  const ext = splitName(name.split("/").pop()!)[1].toLowerCase();
  if (ext in IMAGE) return "image";
  if (ext in VIDEO) return "video";
  if (ext in AUDIO) return "audio";
  if (ext === "pdf") return "pdf";
  if (ext === "docx" || ext === "docm") return "word";
  if (ext === "xlsx" || ext === "xlsm") return "sheet";
  if (ext === "pptx" || ext === "pptm") return "slides";
  if (ext === "csv" || ext === "tsv") return "table";
  if (TEXT.test(ext)) return "text";
  if (NONE.test(ext)) return "none";
  if (type === "application/pdf") return "pdf";
  const group = /^(image|video|audio|text)\//.exec(type)?.[1];
  return (group as PreviewKind | undefined) ?? "unknown";
}

/** Received files don't always say what they are, and browsers won't play or draw some of them without it. */
export function typed(blob: Blob, name: string): Blob {
  const ext = splitName(name)[1].toLowerCase();
  const type = IMAGE[ext] ?? VIDEO[ext] ?? AUDIO[ext];
  return type && blob.type !== type ? blob.slice(0, blob.size, type) : blob;
}
