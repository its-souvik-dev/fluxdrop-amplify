import { isProbablyReaderable, Readability } from "@mozilla/readability";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

export interface PageText { title: string; markdown: string; text: string; usedArticle: boolean }

const NOWHERE = "https://page.invalid/";

/** Turns a page's HTML into Markdown. The page is only parsed: its scripts never run and nothing it links to loads. */
export function pageToText(html: string, scope: "main" | "all"): PageText {
  const doc = new DOMParser().parseFromString(html, "text/html");
  // Relative links would otherwise be read as FluxDrop's own.
  const from = doc.querySelector("link[rel=canonical]")?.getAttribute("href") ?? doc.querySelector('meta[property="og:url"]')?.getAttribute("content") ?? "";
  // FluxDrop's own security policy also applies here and blocks <base>, so links are completed by hand.
  const own = doc.querySelector("base[href]")?.getAttribute("href") ?? "";
  const base = [own, from].find((u) => /^https?:\/\//.test(u)) ?? NOWHERE;
  doc.querySelectorAll("base").forEach((e) => e.remove());
  for (const [sel, attr] of [["a[href]", "href"], ["img[src]", "src"]] as const) {
    for (const e of doc.querySelectorAll(sel)) { try { e.setAttribute(attr, new URL(e.getAttribute(attr)!, base).href); } catch { e.removeAttribute(attr); } }
  }
  let title = doc.title.trim();
  let node: Element = doc.body;
  let usedArticle = false;
  if (scope === "main" && isProbablyReaderable(doc, { minContentLength: 80 })) {
    const article = new Readability(doc.cloneNode(true) as Document, { serializer: (el) => el }).parse();
    if (article?.content && (article.textContent?.trim().length ?? 0) > 100) {
      node = article.content as unknown as Element;
      title = article.title?.trim() || title;
      usedArticle = true;
    }
  }
  const root = node.cloneNode(true) as Element;
  root.querySelectorAll("script,style,noscript,template,iframe,object,embed,svg,canvas,link,meta,form button,input,select,textarea,[hidden],[aria-hidden=true]").forEach((e) => e.remove());
  if (scope === "main" && !usedArticle) root.querySelectorAll("nav,header,footer,aside").forEach((e) => e.remove());
  for (const a of root.querySelectorAll("a[href]")) {
    const href = (a as HTMLAnchorElement).href;
    if (!/^(https?|mailto):/i.test(href) || !a.textContent?.trim()) a.replaceWith(...a.childNodes);
    else a.setAttribute("href", href.replace(NOWHERE, "/"));
  }
  for (const img of root.querySelectorAll("img")) {
    if (!img.alt.trim() || /^data:/.test(img.src)) img.remove();
    else img.setAttribute("src", img.src.replace(NOWHERE, "/"));
  }
  const td = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-", emDelimiter: "*" });
  td.use(gfm);
  const body = td.turndown(root as HTMLElement).replace(/\n{3,}/g, "\n\n").trim();
  const markdown = title && !body.startsWith("# ") ? `# ${title}\n\n${body}` : body;
  const text = markdown.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^#{1,6} /gm, "").replace(/(\*\*|__|`)/g, "").replace(/\\([\\`*_{}[\]()#+\-.!>|])/g, "$1");
  return { title, markdown, text, usedArticle };
}
