export function formatBytes(n: number): string {
  if (n < 1000) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n;
  let i = -1;
  do {
    v /= 1000;
    i++;
  } while (v >= 999.5 && i < units.length - 1);
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return "";
  if (seconds < 1) return "less than a second";
  if (seconds < 60) return `${Math.ceil(seconds)} sec`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} sec`;
  return `${Math.floor(seconds / 3600)} hr ${Math.round((seconds % 3600) / 60)} min`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

export function splitName(name: string): [string, string] {
  const i = name.lastIndexOf(".");
  return i > 0 ? [name.slice(0, i), name.slice(i + 1)] : [name, ""];
}

/** Makes a name from another device or an archive safe to save. */
export function safeName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*\u202a-\u202e\u2066-\u2069]/g, "_")
    .replace(/^\.+/, "")
    .replace(/[. ]+$/, "")
    .slice(0, 200);
  return clean || "file";
}

/** Keeps folders but drops anything that could climb out of them. */
export function safePath(path: string): string {
  return path
    .split(/[\\/]/)
    .filter((p) => p && p !== "." && p !== "..")
    .map(safeName)
    .join("/") || "file";
}

/** Gives every entry a different name: photo.jpg, photo (2).jpg. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  return names.map((name) => {
    const slash = name.lastIndexOf("/") + 1;
    const dir = name.slice(0, slash);
    const [stem, ext] = splitName(name.slice(slash));
    let out = name;
    for (let i = 2; seen.has(out.toLowerCase()); i++) out = `${dir}${stem} (${i})${ext ? `.${ext}` : ""}`;
    seen.add(out.toLowerCase());
    return out;
  });
}
