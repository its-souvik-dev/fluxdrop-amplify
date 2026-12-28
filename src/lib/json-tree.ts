export interface TreeNode { id: string; key: string; kind: "object" | "list"; count: number; rows: { key: string; value: string; type: string }[]; children: TreeNode[]; depth: number }

export const MAX_NODES = 20_000;
const PREVIEW = 120;

/** One node per object or list. Plain values are rows inside it. */
export function buildTree(text: string): TreeNode {
  let nodes = 0;
  // Where the browser offers it, show numbers as written rather than rounded.
  const exact = new WeakMap<object, Record<string, string>>();
  const root = JSON.parse(text, function (this: object, key: string, value: unknown, ctx?: { source?: string }) {
    if (typeof value === "number" && ctx?.source && String(value) !== ctx.source) {
      const m = exact.get(this) ?? {};
      m[key] = ctx.source;
      exact.set(this, m);
    }
    return value;
  } as (key: string, value: unknown) => unknown) as unknown;
  const make = (key: string, v: object, id: string, depth: number): TreeNode => {
    if (++nodes > MAX_NODES) throw new Error("This JSON has more than 20,000 objects and lists, which is too many to draw.");
    const list = Array.isArray(v);
    const node: TreeNode = { id, key, kind: list ? "list" : "object", count: 0, rows: [], children: [], depth };
    const entries = Object.entries(v);
    node.count = entries.length;
    entries.forEach(([k, x], i) => {
      if (x && typeof x === "object") node.children.push(make(k, x as object, `${id}.${i}`, depth + 1));
      else {
        const s = typeof x === "number" ? exact.get(v)?.[k] ?? String(x) : typeof x === "string" ? JSON.stringify(x) : String(x);
        node.rows.push({ key: k, value: s.length > PREVIEW ? `${s.slice(0, PREVIEW)}…` : s, type: x === null ? "null" : typeof x });
      }
    });
    return node;
  };
  if (!root || typeof root !== "object") return { id: "0", key: "", kind: "object", count: 1, depth: 0, children: [], rows: [{ key: "", value: JSON.stringify(root), type: root === null ? "null" : typeof root }] };
  return make("", root, "0", 0);
}

export function eachNode(n: TreeNode, fn: (n: TreeNode) => void) { fn(n); for (const c of n.children) eachNode(c, fn); }

export const NODE_W = 260;
export const ROW_H = 24;
export const HEAD_H = 34;
export const MAX_ROWS = 12;
const GAP_X = 80;
const GAP_Y = 20;
export const heightOf = (n: TreeNode) => HEAD_H + Math.min(n.rows.length, MAX_ROWS + 1) * ROW_H + (n.rows.length ? 8 : 0);

export interface Placed { node: TreeNode; x: number; y: number; h: number; parent?: Placed; open: boolean }

/** Children go to the right of their parent, stacked, with the parent centred beside them. */
export function layout(root: TreeNode, closed: Set<string>): { items: Placed[]; width: number; height: number } {
  const items: Placed[] = [];
  let width = 0;
  const place = (node: TreeNode, top: number, parent?: Placed): [Placed, number] => {
    const h = heightOf(node);
    const open = !closed.has(node.id) && node.children.length > 0;
    const p: Placed = { node, x: node.depth * (NODE_W + GAP_X), y: top, h, parent, open };
    items.push(p);
    width = Math.max(width, p.x + NODE_W);
    if (!open) return [p, top + h];
    let at = top;
    const kids: Placed[] = [];
    for (const c of node.children) { const [k, end] = place(c, at, p); kids.push(k); at = end + GAP_Y; }
    const last = kids.at(-1)!;
    p.y = Math.max(top, (kids[0]!.y + last.y + last.h) / 2 - h / 2);
    return [p, Math.max(at - GAP_Y, p.y + h)];
  };
  const [, height] = place(root, 0);
  return { items, width, height };
}
