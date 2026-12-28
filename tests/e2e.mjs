// Runs every browser suite at once. Each has its own server port and browser.
// "codes", "share" and "notes" need a build that looks for the introducer on this computer: npm run build:test
import { spawn } from "node:child_process";
import { introducer } from "./helpers.mjs";
// "plain" is for the ordinary build, so it only runs when named.
const named = process.argv.slice(2);
const suites = named.length ? named : ["transfer", "delay", "files", "text", "dev", "preview", "together", "offline", "release", "introducer", "codes", "share", "store", "notes"];
// The site is built to look for one introducer address, so the suites that need it share one.
const shared = suites.some((s) => ["codes", "share", "notes"].includes(s)) ? await introducer(8787, "http://localhost:4189,http://localhost:4191,http://localhost:4192") : () => {};
const codes = await Promise.all(suites.map((s) => new Promise((done) => {
  let log = "";
  const p = spawn(process.execPath, [`tests/e2e-${s}.mjs`], { env: { ...process.env, INTRODUCER_READY: "1" } });
  p.stdout.on("data", (d) => { log += d; }); p.stderr.on("data", (d) => { log += d; });
  p.on("close", (c) => { console.log(log.trimEnd()); done(c ?? 1); });
})));
shared();
process.exit(codes.some(Boolean) ? 1 : 0);
