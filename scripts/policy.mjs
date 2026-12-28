// The security rules, in one place. They go out three ways: as headers for hosts that support them,
// inside each page, and through the service worker. AWS Amplify can't send headers for a static site.
import { readFile } from "node:fs/promises";

const site = JSON.parse(await readFile(new URL("../site.config.json", import.meta.url), "utf8"));
/** Where the site is published, or nothing for a test build. */
export const live = process.env.FLUXDROP_INTRODUCER === undefined ? (site.site ?? "").replace(/\/+$/, "") : "";
/** FLUXDROP_INTRODUCER overrides the address for local testing. */
export const introducer = (process.env.FLUXDROP_INTRODUCER ?? site.introducer).replace(/\/+$/, "");
if (introducer && !/^(https:\/\/[\w.-]+|http:\/\/localhost)(:\d+)?$/.test(introducer)) throw new Error(`"${introducer}" isn't an introducer address. It should look like https://name.example.workers.dev`);

const service = introducer && ` ${introducer} ${introducer.replace(/^http/, "ws")}`;
export const RULES = [
  ["/*", {
    "Content-Security-Policy": `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' blob: data:${service}; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`,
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
/** For a <meta> tag, with this page's own scripts named. Browsers ignore frame-ancestors there. */
export const pagePolicy = (hashes) => RULES[0][1]["Content-Security-Policy"].replace("'unsafe-inline' 'wasm-unsafe-eval'", `'wasm-unsafe-eval' ${hashes.join(" ")}`).replace("; frame-ancestors 'none'", "");
