import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const svg = readFileSync("public/icon.svg", "utf8");
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
const shot = async (size, name, full) => {
  await p.setViewportSize({ width: size, height: size });
  const s = full ? svg.replace('rx="12"', "").replace("translate(9 11) scale(.303)", "translate(14.6 16.5) scale(.229)") : svg;
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${s}`);
  await p.screenshot({ path: `public/${name}`, omitBackground: !full });
};
await shot(192, "icon-192.png"); await shot(512, "icon-512.png"); await shot(512, "icon-maskable.png", true); await shot(180, "icon-180.png", true);
await b.close();
