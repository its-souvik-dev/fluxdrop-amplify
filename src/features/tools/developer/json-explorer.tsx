"use client";
import { Download, Maximize2, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice, Segmented } from "@/components/ui/controls";
import { usePageDrop } from "@/hooks/use-file-drop";
import { saveFile } from "@/lib/download";
import { formatJson } from "@/lib/format-json";
import { buildTree, eachNode, HEAD_H, layout, MAX_ROWS, NODE_W, ROW_H, type TreeNode } from "@/lib/json-tree";
import { cn } from "@/utils/cn";
import { plural } from "@/utils/format";

const SAMPLE = JSON.stringify({ order: 4821, paid: true, customer: { name: "Asha Roy", email: "asha@example.com", address: { city: "Kolkata", zip: "700001" } }, items: [{ sku: "LMP-02", name: "Desk lamp", qty: 1, tags: ["home", "light"] }, { sku: "CBL-11", name: "USB-C cable", qty: 3, tags: ["tech"] }], coupon: null }, null, 2);
const AUTO_OPEN = 60;
const DRAW = 1200;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function JsonExplorer() {
  const [text, setText] = useState(SAMPLE);
  const [view, setView] = useState<"map" | "outline">("map");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  usePageDrop(async (f) => { if (f[0]) setText(await f[0].text()); });

  const { root, error, total } = useMemo((): { root?: TreeNode; error?: string; total: number } => {
    if (!text.trim()) return { total: 0 };
    const v = formatJson(text, null);
    if (!v.ok) return { total: 0, error: `Line ${v.line}, column ${v.column}. ${v.message}` };
    try { const r = buildTree(text); let n = 0; eachNode(r, () => { n++; }); return { root: r, total: n }; } catch (e) { return { total: 0, error: (e as Error).message }; }
  }, [text]);

  // Large documents start folded so the first view is readable.
  useEffect(() => {
    const s = new Set<string>();
    if (root && total > AUTO_OPEN) eachNode(root, (n) => { if (n.depth >= 1 && n.children.length) s.add(n.id); });
    setClosed(s);
  }, [root, total]);

  const hits = useMemo(() => {
    const s = new Set<string>();
    const x = q.trim().toLowerCase();
    if (root && x) eachNode(root, (n) => { if (n.key.toLowerCase().includes(x) || n.rows.some((r) => r.key.toLowerCase().includes(x) || r.value.toLowerCase().includes(x))) s.add(n.id); });
    return s;
  }, [root, q]);
  // Matches inside folded parts are opened up.
  useEffect(() => {
    if (!hits.size) return;
    setClosed((c) => {
      const next = new Set(c);
      for (const h of [...hits].slice(0, 200)) { const p = h.split("."); for (let i = 1; i < p.length; i++) next.delete(p.slice(0, i).join(".")); }
      return next.size === c.size ? c : next;
    });
  }, [hits]);
  const toggle = useCallback((id: string) => setClosed((c) => { const n = new Set(c); if (!n.delete(id)) n.add(id); return n; }), []);

  return (
    <div>
      <details open={!root || undefined} className="mb-5 border bg-panel">
        <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Paste or edit JSON</summary>
        <textarea aria-label="JSON" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder="Paste JSON or drop a file" className="block h-64 w-full resize-y border-t bg-panel p-4 font-mono text-[14px] leading-relaxed max-sm:text-base" />
      </details>
      {error && <Notice tone="error">{error}</Notice>}
      {root && (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="w-full max-w-[340px]"><Input label="Find a key or value" type="search" value={q} onChange={(e) => setQ(e.target.value)} hint={q ? `${plural(hits.size, "match", "matches")}` : plural(total, "object or list", "objects and lists")} /></div>
            <Segmented label="View" value={view} onChange={setView} options={[{ value: "map", label: "Map" }, { value: "outline", label: "Outline" }]} />
          </div>
          {view === "map" ? <Map root={root} closed={closed} toggle={toggle} hits={hits} /> : <div className="overflow-x-auto border bg-panel p-4 font-mono text-[14px] leading-7"><Outline node={root} closed={closed} toggle={toggle} hits={hits} /></div>}
        </>
      )}
    </div>
  );
}

function Map({ root, closed, toggle, hits }: { root: TreeNode; closed: Set<string>; toggle: (id: string) => void; hits: Set<string> }) {
  const { items, width, height } = useMemo(() => layout(root, closed), [root, closed]);
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [v, setV] = useState({ x: 24, y: 24, k: 1 });
  const pointers = useRef(new globalThis.Map<number, { x: number; y: number }>());
  const moved = useRef(false);

  const fit = useCallback((least = 0.15) => {
    const b = box.current!.getBoundingClientRect();
    const k = Math.max(least, Math.min(1, (b.width - 48) / width, (b.height - 48) / height));
    setV({ k, x: Math.max(24, (b.width - width * k) / 2), y: height * k > b.height - 48 && least > 0.15 ? b.height / 2 - (items[0]!.y + items[0]!.h / 2) * k : Math.max(24, (b.height - height * k) / 2) });
  }, [width, height, items]);
  const fitRef = useRef(fit);
  useEffect(() => { fitRef.current = fit; });
  // Start at a readable size, even if some of a large map is out of view.
  useEffect(() => fitRef.current(0.75), [root]);

  const zoom = useCallback((f: number, cx?: number, cy?: number) => setV((o) => {
    const b = box.current!.getBoundingClientRect();
    const x = cx ?? b.width / 2, y = cy ?? b.height / 2;
    const k = Math.min(3, Math.max(0.1, o.k * f));
    return { k, x: x - ((x - o.x) * k) / o.k, y: y - ((y - o.y) * k) / o.k };
  }), []);
  useEffect(() => {
    const el = box.current!;
    // Plain scrolling still scrolls the page. Pinch, or Ctrl or Command with the wheel, zooms.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const b = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.008), e.clientX - b.left, e.clientY - b.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]);

  const save = async (kind: "svg" | "png") => {
    const s = getComputedStyle(document.documentElement);
    const c = svg.current!.cloneNode(true) as SVGSVGElement;
    c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    c.setAttribute("viewBox", `-24 -24 ${width + 48} ${height + 48}`);
    c.setAttribute("width", String(width + 48)); c.setAttribute("height", String(height + 48));
    c.removeAttribute("class");
    c.querySelector("g")!.removeAttribute("transform");
    const out = new XMLSerializer().serializeToString(c).replace(/var\((--[\w-]+)\)/g, (_, n) => s.getPropertyValue(n).trim() || "#888")
      .replace(/(<svg[^>]*>)/, `$1<rect x="-24" y="-24" width="100%" height="100%" fill="${s.getPropertyValue("--bg").trim()}"/>`);
    const blob = new Blob([out], { type: "image/svg+xml" });
    if (kind === "svg") return saveFile(blob, "json-map.svg");
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const k = Math.min(2, 8000 / Math.max(width + 48, height + 48));
      const cv = document.createElement("canvas");
      cv.width = (width + 48) * k; cv.height = (height + 48) * k;
      cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob((b) => b && saveFile(b, "json-map.png"));
    } finally { URL.revokeObjectURL(url); }
  };

  return (
    <div>
      <div ref={box} className="relative h-[min(66vh,640px)] touch-none overflow-hidden border bg-bg select-none"
        onPointerDown={(e) => { pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = false; }}
        onPointerMove={(e) => {
          const p = pointers.current.get(e.pointerId);
          if (!p) return;
          const dx = e.clientX - p.x, dy = e.clientY - p.y;
          if (!moved.current && Math.hypot(dx, dy) < 4) return;
          if (!moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
          const other = [...pointers.current].find(([i]) => i !== e.pointerId)?.[1];
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (other) {
            const b = e.currentTarget.getBoundingClientRect();
            zoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / Math.max(1, Math.hypot(p.x - other.x, p.y - other.y)), (e.clientX + other.x) / 2 - b.left, (e.clientY + other.y) / 2 - b.top);
          } else setV((o) => ({ ...o, x: o.x + dx, y: o.y + dy }));
        }}
        onPointerUp={(e) => pointers.current.delete(e.pointerId)} onPointerCancel={(e) => pointers.current.delete(e.pointerId)}>
        <svg ref={svg} className="size-full cursor-grab active:cursor-grabbing" role="group" aria-label="Map of the JSON" fontFamily="ui-monospace, Menlo, monospace" fontSize="13">
          <g transform={`translate(${v.x} ${v.y}) scale(${v.k})`}>
            {items.slice(0, DRAW).map((p) => p.parent && (
              <path key={`l${p.node.id}`} fill="none" stroke="var(--line-strong)" strokeWidth="1.5" d={`M${p.parent.x + NODE_W} ${p.parent.y + p.parent.h / 2}h24L${p.x - 24} ${p.y + p.h / 2}h24`} />
            ))}
            {items.slice(0, DRAW).map(({ node: n, x, y, h, open }) => {
              const can = n.children.length > 0;
              return (
                <g key={n.id} transform={`translate(${x} ${y})`} data-node={n.key || "root"} data-hit={hits.has(n.id) || undefined}
                  {...(can ? { role: "button", tabIndex: 0, "aria-expanded": open, "aria-label": `${n.key || "Top level"}, ${n.count} entries`, onClick: () => { if (!moved.current) toggle(n.id); }, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(n.id); } }, className: "cursor-pointer" } : {})}>
                  <rect width={NODE_W} height={h} rx="5" fill="var(--panel)" stroke={hits.has(n.id) ? "var(--ink)" : "var(--line-strong)"} strokeWidth={hits.has(n.id) ? 3 : 1} />
                  {hits.has(n.id) && <rect x="1.5" y="1.5" width={NODE_W - 3} height={HEAD_H - 3} rx="4" fill="var(--lime)" />}
                  <text x="12" y="22" fontWeight="600" fill={hits.has(n.id) ? "var(--on-lime)" : "var(--ink)"}>{cut(n.key || "Top level", 20)}</text>
                  <text x={NODE_W - 12} y="22" textAnchor="end" fill={hits.has(n.id) ? "var(--on-lime)" : "var(--soft)"}>{n.kind === "list" ? `[${n.count}]` : `{${n.count}}`}{can ? (open ? " −" : " +") : ""}</text>
                  {n.rows.slice(0, MAX_ROWS).map((r, i) => (
                    <text key={i} x="12" y={HEAD_H + 16 + i * ROW_H}><tspan fill="var(--soft)">{r.key && `${cut(r.key, 13)}: `}</tspan><tspan fill="var(--ink)" fontStyle={r.type === "null" ? "italic" : undefined}>{cut(r.value, 28 - Math.min(13, r.key.length))}</tspan></text>
                  ))}
                  {n.rows.length > MAX_ROWS && <text x="12" y={HEAD_H + 16 + MAX_ROWS * ROW_H} fill="var(--soft)">and {n.rows.length - MAX_ROWS} more</text>}
                </g>
              );
            })}
          </g>
        </svg>
        <div className="absolute right-3 bottom-3 flex border border-line-strong bg-panel" onPointerDown={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon" aria-label="Zoom out" onClick={() => zoom(0.8)}><Minus /></Button>
          <Button variant="ghost" size="icon" aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus /></Button>
          <Button variant="ghost" size="icon" aria-label="Fit to view" onClick={() => fit()}><Maximize2 /></Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className={cn("text-sm", items.length > DRAW ? "text-danger" : "text-soft")}>{items.length > DRAW ? `Showing the first ${DRAW.toLocaleString("en")} parts. Fold some to see others.` : "Drag to move. Select a box to fold it."}</p>
        <div className="flex gap-2"><Button variant="quiet" onClick={() => void save("png")}><Download />PNG</Button><Button variant="quiet" onClick={() => void save("svg")}><Download />SVG</Button></div>
      </div>
    </div>
  );
}

function Outline({ node, closed, toggle, hits }: { node: TreeNode; closed: Set<string>; toggle: (id: string) => void; hits: Set<string> }) {
  const open = !closed.has(node.id);
  return (
    <div>
      <button onClick={() => toggle(node.id)} aria-expanded={open} className={cn("min-h-8 text-left hover:underline", hits.has(node.id) && "bg-lime px-1 text-on-lime")}><span aria-hidden="true">{open ? "− " : "+ "}</span><strong className="font-medium">{node.key || "Top level"}</strong> <span className={hits.has(node.id) ? "" : "text-soft"}>{node.kind === "list" ? `list of ${node.count}` : plural(node.count, "entry", "entries")}</span></button>
      {open && (
        <div className="ml-1.5 border-l pl-5">
          {node.rows.slice(0, 200).map((r, i) => <div key={i} className="whitespace-nowrap">{r.key && <span className="text-soft">{r.key}: </span>}{r.value}</div>)}
          {node.children.slice(0, 200).map((c) => <Outline key={c.id} node={c} closed={closed} toggle={toggle} hits={hits} />)}
          {(node.rows.length > 200 || node.children.length > 200) && <div className="text-soft">and more, not shown</div>}
        </div>
      )}
    </div>
  );
}
