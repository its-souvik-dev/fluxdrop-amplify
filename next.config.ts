import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import site from "./site.config.json" with { type: "json" };

export default function config(phase: string): NextConfig {
  const local = phase === PHASE_DEVELOPMENT_SERVER ? "http://localhost:8787" : "";
  return {
    output: "export",
    trailingSlash: true,
    images: { unoptimized: true },
    reactStrictMode: true,
    turbopack: { root: import.meta.dirname },
    // Built into the pages. Empty means six-digit codes are switched off.
    env: { NEXT_PUBLIC_INTRODUCER: (process.env.FLUXDROP_INTRODUCER ?? (site.introducer || local)).replace(/\/+$/, "") },
  };
}
