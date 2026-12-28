import type { Plugin } from "prettier";
import { serve } from "./serve";

export type CodeKind = "js" | "ts" | "html" | "css" | "sql" | "markdown" | "yaml";
export interface FormatJob { kind: CodeKind; text: string; width: number; tabs: boolean }

const estree = () => import("prettier/plugins/estree");
/** Each language is its own download, fetched the first time it's used. */
const NEEDS: Record<Exclude<CodeKind, "sql">, [string, () => Promise<unknown[]>]> = {
  js: ["babel", () => Promise.all([import("prettier/plugins/babel"), estree()])],
  ts: ["typescript", () => Promise.all([import("prettier/plugins/typescript"), estree()])],
  html: ["html", () => Promise.all([import("prettier/plugins/html"), import("prettier/plugins/postcss"), import("prettier/plugins/babel"), estree()])],
  css: ["scss", () => Promise.all([import("prettier/plugins/postcss")])],
  markdown: ["markdown", () => Promise.all([import("prettier/plugins/markdown")])],
  yaml: ["yaml", () => Promise.all([import("prettier/plugins/yaml")])],
};

serve<FormatJob, string>(async ({ kind, text, width, tabs }) => {
  if (kind === "sql") {
    const { format } = await import("sql-formatter");
    try { return `${format(text, { tabWidth: width, useTabs: tabs, keywordCase: "upper" })}\n`; } catch (e) { throw new Error(String((e as Error).message).split("\n")[0]); }
  }
  const [parser, load] = NEEDS[kind];
  const [{ format }, plugins] = await Promise.all([import("prettier/standalone"), load()]);
  try { return await format(text, { parser, plugins: plugins as Plugin[], tabWidth: width, useTabs: tabs }); } catch (e) {
    const at = (e as { loc?: { start?: { line: number; column: number } } }).loc?.start;
    throw new Error(`${at ? `Line ${at.line}, column ${at.column}. ` : ""}${(e as Error).message.split("\n")[0]!.replace(/\s*\(\d+:\d+\)$/, "").replace(/^\w*Error: /, "")}`);
  }
});
