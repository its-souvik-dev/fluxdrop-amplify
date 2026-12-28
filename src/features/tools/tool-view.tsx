"use client";
import dynamic from "next/dynamic";
import type { ComponentType } from "react";

// Each tool is its own download, fetched when its page opens.
const loading = () => <div className="min-h-[340px] border bg-panel" aria-busy="true" />;
const VIEWS: Record<string, ComponentType> = {
  "compress-image": dynamic(() => import("./images/encode-tool").then((m) => () => <m.EncodeTool mode="compress" />), { ssr: false, loading }),
  "convert-image": dynamic(() => import("./images/encode-tool").then((m) => () => <m.EncodeTool mode="convert" />), { ssr: false, loading }),
  "resize-image": dynamic(() => import("./images/resize-tool").then((m) => m.ResizeTool), { ssr: false, loading }),
  "remove-metadata": dynamic(() => import("./images/metadata-tool").then((m) => m.MetadataTool), { ssr: false, loading }),
  "merge-pdf": dynamic(() => import("./pdf/combine-tools").then((m) => m.MergePdfTool), { ssr: false, loading }),
  "images-to-pdf": dynamic(() => import("./pdf/combine-tools").then((m) => m.ImagesToPdfTool), { ssr: false, loading }),
  "split-pdf": dynamic(() => import("./pdf/page-tools").then((m) => m.SplitPdfTool), { ssr: false, loading }),
  "organize-pdf": dynamic(() => import("./pdf/page-tools").then((m) => m.OrganizePdfTool), { ssr: false, loading }),
  "encrypt-file": dynamic(() => import("./privacy/encrypt-tool").then((m) => m.EncryptTool), { ssr: false, loading }),
  "password-generator": dynamic(() => import("./privacy/password-tool").then((m) => m.PasswordTool), { ssr: false, loading }),
  checksum: dynamic(() => import("./privacy/checksum-tool").then((m) => m.ChecksumTool), { ssr: false, loading }),
  zip: dynamic(() => import("./everyday/zip-tool").then((m) => m.ZipTool), { ssr: false, loading }),
  "qr-code": dynamic(() => import("./everyday/qr-tool").then((m) => m.QrTool), { ssr: false, loading }),
  "password-checker": dynamic(() => import("./privacy/password-checker").then((m) => m.PasswordChecker), { ssr: false, loading }),
  "link-inspector": dynamic(() => import("./privacy/link-tool").then((m) => m.LinkTool), { ssr: false, loading }),
  "screen-share": dynamic(() => import("./together/screen-tool").then((m) => m.ScreenTool), { ssr: false, loading }),
  notepad: dynamic(() => import("./together/notepad-tool").then((m) => m.NotepadTool), { ssr: false, loading }),
  "web-to-text": dynamic(() => import("./everyday/web-text-tool").then((m) => m.WebTextTool), { ssr: false, loading }),
  "json-explorer": dynamic(() => import("./developer/json-explorer").then((m) => m.JsonExplorer), { ssr: false, loading }),
  base64: dynamic(() => import("./developer/base64-tool").then((m) => m.Base64Tool), { ssr: false, loading }),
  "jwt-decoder": dynamic(() => import("./developer/jwt-tool").then((m) => m.JwtTool), { ssr: false, loading }),
  "json-formatter": dynamic(() => import("./developer/json-tool").then((m) => m.JsonTool), { ssr: false, loading }),
  "diff-checker": dynamic(() => import("./developer/diff-tool").then((m) => m.DiffTool), { ssr: false, loading }),
  "code-formatter": dynamic(() => import("./developer/code-tool").then((m) => m.CodeTool), { ssr: false, loading }),
  "data-converter": dynamic(() => import("./developer/convert-tool").then((m) => m.ConvertTool), { ssr: false, loading }),
  "regex-tester": dynamic(() => import("./developer/regex-tool").then((m) => m.RegexTool), { ssr: false, loading }),
  "id-generator": dynamic(() => import("./developer/id-tool").then((m) => m.IdTool), { ssr: false, loading }),
  "timestamp": dynamic(() => import("./developer/time-tool").then((m) => m.TimeTool), { ssr: false, loading }),
  "cron": dynamic(() => import("./developer/cron-tool").then((m) => m.CronTool), { ssr: false, loading }),
  "url-encoder": dynamic(() => import("./developer/url-tool").then((m) => m.UrlTool), { ssr: false, loading }),
  "text-hash": dynamic(() => import("./developer/hash-tool").then((m) => m.HashTool), { ssr: false, loading }),
  "colour-converter": dynamic(() => import("./developer/colour-tool").then((m) => m.ColourTool), { ssr: false, loading }),
  "number-converter": dynamic(() => import("./developer/number-tool").then((m) => m.NumberTool), { ssr: false, loading }),
};

export function ToolView({ slug }: { slug: string }) {
  const View = VIEWS[slug];
  return View ? <View /> : null;
}
