// The security rules every host must send, in one place. Written out for each kind of host.
import { readFile } from "node:fs/promises";

const site = JSON.parse(await readFile(new URL("../site.config.json", import.meta.url), "utf8"));
/** FLUXDROP_INTRODUCER overrides the address for local testing. */
export const introducer = (process.env.FLUXDROP_INTRODUCER ?? site.introducer).replace(/\/+$/, "");
if (introducer && !/^(https:\/\/[\w.-]+|http:\/\/localhost)(:\d+)?$/.test(introducer)) throw new Error(`"${introducer}" isn't an introducer address. It should look like https://name.example.workers.dev`);

const socket = introducer && ` ${introducer.replace(/^http/, "ws")}`;
export const RULES = [
  ["/*", {
    "Content-Security-Policy": `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' blob: data:${socket}; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`,
    "Strict-Transport-Security": "max-age=31536000",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  }],
  ["/_next/static/*", { "Cache-Control": "public, max-age=31536000, immutable" }],
  ["/sw.js", { "Cache-Control": "no-cache" }],
];

/** Cloudflare Pages and Netlify. */
export const headersFile = () => RULES.map(([path, h]) => `${path}\n${Object.entries(h).map(([k, v]) => `  ${k}: ${v}\n`).join("")}`).join("");
/** AWS Amplify Hosting. */
export const amplifyFile = () => `# Written by "npm run build" from scripts/policy.mjs. Change it there.\ncustomHeaders:\n${RULES.map(([path, h]) => `  - pattern: ${JSON.stringify(path === "/*" ? "**" : path)}\n    headers:\n${Object.entries(h).map(([k, v]) => `      - key: ${JSON.stringify(k)}\n        value: ${JSON.stringify(v)}\n`).join("")}`).join("")}`;
