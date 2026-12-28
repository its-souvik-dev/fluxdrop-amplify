import { INTRODUCER } from "./introducer";

export type ToolGroup = "Images" | "PDF" | "Together" | "Privacy" | "Everyday" | "Developer";
export type FileKind = "image" | "pdf" | "zip" | "other";

export interface Tool {
  slug: string;
  name: string;
  group: ToolGroup;
  /** One line that says what you get. */
  blurb: string;
  words: string;
  /** Kinds of dropped file this tool can start from. */
  takes?: FileKind[];
  min?: number;
}

const ANY: FileKind[] = ["image", "pdf", "zip", "other"];

export const TOOLS: Tool[] = [
  { slug: "compress-image", name: "Compress images", group: "Images", blurb: "Make photos smaller and see the difference before you save.", words: "shrink reduce size jpg jpeg png webp avif photo", takes: ["image"] },
  { slug: "resize-image", name: "Resize and crop", group: "Images", blurb: "Set exact dimensions or crop to a shape.", words: "scale dimensions square aspect ratio cut photo", takes: ["image"] },
  { slug: "convert-image", name: "Convert images", group: "Images", blurb: "Switch between JPEG, PNG, WebP and AVIF.", words: "jpg png webp avif format change photo", takes: ["image"] },
  { slug: "remove-metadata", name: "Remove photo metadata", group: "Images", blurb: "See the location and camera details inside a photo, then remove them.", words: "exif gps location privacy camera strip photo", takes: ["image"] },
  { slug: "merge-pdf", name: "Merge PDFs", group: "PDF", blurb: "Join several PDFs into one, in the order you choose.", words: "combine join documents", takes: ["pdf"], min: 2 },
  { slug: "split-pdf", name: "Split a PDF", group: "PDF", blurb: "Pull out the pages you need, or cut a document into parts.", words: "extract pages separate cut", takes: ["pdf"] },
  { slug: "organize-pdf", name: "Reorder and rotate PDF", group: "PDF", blurb: "Move, turn and delete pages.", words: "arrange rotate delete pages sort", takes: ["pdf"] },
  { slug: "images-to-pdf", name: "Images to PDF", group: "PDF", blurb: "Put photos or scans into one PDF.", words: "jpg png scan document photo convert", takes: ["image"] },
  { slug: "screen-share", name: "Share your screen", group: "Together", blurb: "Show a screen, window or tab on a nearby device, with sound.", words: "present broadcast display cast mirror stream" },
  { slug: "notepad", name: "Notepad", group: "Together", blurb: INTRODUCER ? "Write with other people live using a six-digit code, or keep notes on this device." : "Write notes that stay on this device, or type together live.", words: "code room editor google docs notes text collaborate shared live write markdown" },
  { slug: "encrypt-file", name: "Encrypt a file", group: "Privacy", blurb: "Lock a file with a passphrase, or open one you locked.", words: "decrypt password protect lock age secure secret", takes: ANY },
  { slug: "password-generator", name: "Password generator", group: "Privacy", blurb: "Strong random passwords and passphrases you can remember.", words: "passphrase random secure diceware" },
  { slug: "password-checker", name: "Password checker", group: "Privacy", blurb: "See how long a password would take to guess, and why.", words: "strength audit auditor crack security test" },
  { slug: "link-inspector", name: "Link inspector", group: "Privacy", blurb: "Spot fake addresses and strip tracking from a link before you open it.", words: "url phishing suspicious clean tracking utm safe scam" },
  { slug: "checksum", name: "File checksum", group: "Privacy", blurb: "Check that a download matches what its publisher released.", words: "hash sha256 sha512 md5 verify integrity", takes: ANY },
  { slug: "zip", name: "Zip and unzip", group: "Everyday", blurb: "Pack files into a ZIP, or look inside one.", words: "archive compress extract unpack folder", takes: ANY },
  { slug: "qr-code", name: "QR codes", group: "Everyday", blurb: "Create a QR code, or read one from a picture or camera.", words: "scan barcode link wifi generate read" },
  { slug: "web-to-text", name: "Web page to text", group: "Everyday", blurb: "Turn a copied or saved web page into clean text or Markdown.", words: "html markdown extract article llm convert reader" },
  { slug: "json-formatter", name: "JSON formatter", group: "Developer", blurb: "Tidy, compact and check JSON, with errors shown by line.", words: "beautify minify validate pretty lint" },
  { slug: "json-explorer", name: "JSON explorer", group: "Developer", blurb: "See nested JSON as a map you can search, fold and export.", words: "graph tree visualize cracker nodes diagram" },
  { slug: "base64", name: "Base64", group: "Developer", blurb: "Encode or decode text and files.", words: "encode decode url safe data uri" },
  { slug: "jwt-decoder", name: "JWT decoder", group: "Developer", blurb: "Read a token, check when it expires and verify its signature.", words: "json web token bearer verify hmac claims" },
  { slug: "diff-checker", name: "Diff checker", group: "Developer", blurb: "Compare two texts by line, word or character.", words: "compare text code changes difference" },
  { slug: "code-formatter", name: "Code formatter", group: "Developer", blurb: "Tidy JavaScript, TypeScript, HTML, CSS, SQL and more.", words: "beautify prettier pretty lint indent js ts jsx scss markdown yaml sql" },
  { slug: "data-converter", name: "Data converter", group: "Developer", blurb: "Switch between JSON, YAML and CSV, or turn data into TypeScript types.", words: "json yaml csv typescript interface convert spreadsheet excel" },
  { slug: "regex-tester", name: "Regex tester", group: "Developer", blurb: "Try a pattern on your text and see every match and group.", words: "regular expression pattern match replace regexp" },
  { slug: "id-generator", name: "UUID generator", group: "Developer", blurb: "Make random or time-ordered IDs, and read when one was made.", words: "uuid guid ulid nanoid unique identifier random" },
  { slug: "timestamp", name: "Timestamp converter", group: "Developer", blurb: "Turn Unix times into dates in any time zone, and back.", words: "unix epoch date time zone iso utc milliseconds" },
  { slug: "cron", name: "Cron schedule", group: "Developer", blurb: "See what a cron schedule means and when it runs next.", words: "crontab job schedule expression timer" },
  { slug: "url-encoder", name: "URL encoder", group: "Developer", blurb: "Encode or decode web addresses, and see each part.", words: "percent uri query string parameters escape decode" },
  { slug: "text-hash", name: "Text hash and HMAC", group: "Developer", blurb: "Get SHA-256, SHA-512, MD5 and signed hashes of text.", words: "sha256 md5 sha1 hmac webhook signature digest" },
  { slug: "colour-converter", name: "Colour converter", group: "Developer", blurb: "Change between hex, RGB, HSL and OKLCH, and check contrast.", words: "color palette hex rgb hsl oklch contrast wcag accessibility shades picker" },
  { slug: "number-converter", name: "Number bases", group: "Developer", blurb: "Convert between decimal, hex, binary and octal.", words: "binary hexadecimal octal decimal radix bits" },
];

export const TOOL_GROUPS: ToolGroup[] = ["Images", "PDF", "Together", "Privacy", "Everyday", "Developer"];
export const toolBySlug = (slug: string) => TOOLS.find((t) => t.slug === slug);

const IMAGE = /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i;

export function kindOf(file: { name: string; type: string }): FileKind {
  if (/^image\/(?!svg)/.test(file.type) || IMAGE.test(file.name)) return "image";
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf";
  if (/zip/.test(file.type) || /\.zip$/i.test(file.name)) return "zip";
  return "other";
}

/** Tools that can start from every one of these files, most specific first. */
export function toolsFor(files: { name: string; type: string }[]): Tool[] {
  if (!files.length) return [];
  const kinds = new Set(files.map(kindOf));
  return TOOLS.filter((t) => t.takes && files.length >= (t.min ?? 1) && [...kinds].every((k) => t.takes!.includes(k)))
    .sort((a, b) => a.takes!.length - b.takes!.length);
}
