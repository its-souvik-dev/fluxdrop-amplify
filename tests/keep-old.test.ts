import { createServer } from "node:http";
import { mkdtemp, readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
// @ts-expect-error A plain build script.
import { keepOld } from "../scripts/keep-old.mjs";

it("carries earlier releases' files for a week, and only those", async () => {
  const now = 1e12, day = 864e5;
  const files: Record<string, string> = {
    "/sw.js": `const FILES = ${JSON.stringify(["/", "/_next/static/a.css", "/_next/static/same.js", "/_next/static/../x.js", "/_next/static/gone.js"])};\nconst known = 1;`,
    "/kept.json": JSON.stringify({ "/_next/static/b.js": now - 3 * day, "/_next/static/old.js": now - 8 * day }),
    "/_next/static/a.css": "a", "/_next/static/b.js": "b", "/_next/static/old.js": "old", "/_next/static/same.js": "same",
  };
  const s = createServer((q, r) => { const f = files[new URL(q.url!, "http://x").pathname]; r.writeHead(f === undefined ? 404 : 200).end(f); }).listen(0);
  const out = await mkdtemp(join(tmpdir(), "fluxdrop-keep-")), at = `http://localhost:${(s.address() as AddressInfo).port}`;
  expect(await keepOld(out, at, ["/_next/static/same.js"], now)).toBe(2);
  expect(JSON.parse(await readFile(`${out}/kept.json`, "utf8"))).toEqual({ "/_next/static/a.css": now, "/_next/static/b.js": now - 3 * day });
  expect(await readFile(`${out}/_next/static/a.css`, "utf8")).toBe("a");
  s.close();
  expect(await keepOld(out, at, [], now)).toBe(0);
});
