import { pair, start, suite } from "./helpers.mjs";

const ctx = await start(4183);
const open = async (n) => { const p = await (await ctx.browser.newContext()).newPage(); ctx.watch(p, n); return p; };
process.exit(await suite("slow pairing", [
  ["still connects when the reply is scanned 45 seconds later", async () => { await pair(await open("A"), await open("B"), ctx.base, { wait: 45000 }); }],
], ctx));
