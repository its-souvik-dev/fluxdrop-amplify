// Someone can be handed a page from an earlier release, by a cache or a tab left open. That page asks
// for that release's own files, so each new release carries them along for a week.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const WEEK = 7 * 864e5;
const SAFE = /^\/_next\/static\/(?!.*\.\.)[\w./~-]+\.(?:css|js|woff2)$/;
const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r; };

/** Never fails a build: without the old files, the site is only back to refreshing itself. */
export async function keepOld(out, live, files, now = Date.now()) {
  const kept = {};
  try {
    const fresh = `?at=${now}`, mine = new Set(files);
    const list = JSON.parse(/const FILES = (\[.*?\]);/.exec(await (await get(`${live}/sw.js${fresh}`)).text())[1]);
    const before = await get(`${live}/kept.json${fresh}`).then((r) => r.json(), () => ({}));
    const want = new Map(list.map((f) => [f, now]));
    for (const [f, since] of Object.entries(before)) if (typeof since === "number" && now - since < WEEK && !want.has(f)) want.set(f, since);
    const todo = [...want].filter(([f]) => SAFE.test(f) && !mine.has(f));
    await Promise.all(Array.from({ length: 12 }, async () => {
      for (let next; (next = todo.pop()); ) {
        const [f, since] = next;
        try { const data = Buffer.from(await (await get(live + f)).arrayBuffer()); await mkdir(dirname(out + f), { recursive: true }); await writeFile(out + f, data); kept[f] = since; } catch { /* This one is already gone. */ }
      }
    }));
  } catch (e) { console.log(`Couldn't read the live site, so no older files were kept: ${e.message}`); }
  await writeFile(`${out}/kept.json`, JSON.stringify(kept));
  return Object.keys(kept).length;
}
