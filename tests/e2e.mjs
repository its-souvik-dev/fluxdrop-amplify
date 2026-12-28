// Runs every browser suite at once. Each has its own server port and browser.
// "codes" needs a build that looks for the introducer on this computer: npm run build:test
import { spawn } from "node:child_process";
const suites = ["transfer", "delay", "files", "text", "together", "offline", "introducer", "codes"].filter((s) => !process.argv[2] || process.argv.slice(2).includes(s));
const codes = await Promise.all(suites.map((s) => new Promise((done) => {
  let log = "";
  const p = spawn(process.execPath, [`tests/e2e-${s}.mjs`]);
  p.stdout.on("data", (d) => { log += d; }); p.stderr.on("data", (d) => { log += d; });
  p.on("close", (c) => { console.log(log.trimEnd()); done(c ?? 1); });
})));
process.exit(codes.some(Boolean) ? 1 : 0);
