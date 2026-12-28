export type JsonResult =
  | { ok: true; text: string; values: number; depth: number }
  | { ok: false; message: string; line: number; column: number; at: number };

type Expect = "value" | "value-or-end" | "key" | "key-or-end" | "colon" | "comma-or-end" | "done";

/**
 * Checks and lays out JSON without converting it, so long numbers, repeated keys
 * and escapes come out exactly as they went in. JSON.parse would change them.
 */
export function formatJson(src: string, indent: string | null): JsonResult {
  let i = src.charCodeAt(0) === 0xfeff ? 1 : 0;
  const out: string[] = [];
  const stack: ("{" | "[")[] = [];
  let expect = "value" as Expect;
  let values = 0;
  let depth = 0;
  const nl = () => (indent === null ? "" : `\n${indent.repeat(stack.length)}`);
  const fail = (message: string, at = i): JsonResult => {
    const before = src.slice(0, at);
    return { ok: false, message, at, line: before.split("\n").length, column: at - before.lastIndexOf("\n") };
  };
  const after = () => { expect = stack.length ? "comma-or-end" : "done"; };
  const str = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const prim = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])|(?:true|false|null)(?!\w)/y;
  const space = /[ \t\n\r]*/y;

  for (;;) {
    space.lastIndex = i;
    space.exec(src);
    i = space.lastIndex;
    if (i >= src.length) {
      if (expect === "done") return { ok: true, text: out.join(""), values, depth };
      if (!out.length) return fail("There's nothing here yet.");
      return fail(stack.length ? `The text ends before this ${stack.at(-1) === "{" ? "object is closed with }" : "list is closed with ]"}.` : "The text ends too soon.");
    }
    const c = src[i]!;
    if (expect === "done") return fail("There's extra text after the end of the JSON.");

    if (c === "}" || c === "]") {
      const open = stack.at(-1);
      if (!open) return fail(`This ${c} doesn't close anything.`);
      if ((c === "}") !== (open === "{")) return fail(`Expected ${open === "{" ? "}" : "]"} here, not ${c}.`);
      if (expect === "value" || expect === "key") return fail("Remove the comma before this closing bracket.");
      if (expect === "colon") return fail("This key needs a colon and a value.");
      const empty = expect === "value-or-end" || expect === "key-or-end";
      stack.pop();
      out.push(empty ? c : nl() + c);
      i++;
      after();
      continue;
    }
    if (expect === "comma-or-end") {
      if (c !== ",") return fail("A comma is missing before this.");
      out.push(`,${nl()}`);
      expect = stack.at(-1) === "{" ? "key" : "value";
      i++;
      continue;
    }
    if (expect === "colon") {
      if (c !== ":") return fail("A colon is missing after the key.");
      out.push(indent === null ? ":" : ": ");
      expect = "value";
      i++;
      continue;
    }
    const first = expect === "value-or-end" || expect === "key-or-end";
    if (expect === "key" || expect === "key-or-end") {
      if (c !== '"') return fail(c === "'" ? "Use double quotes, not single quotes." : "Keys need double quotes.");
      str.lastIndex = i;
      const m = str.exec(src);
      if (!m) return fail("This text isn't closed, or has a character that needs escaping.");
      out.push((first ? nl() : "") + m[0]);
      i = str.lastIndex;
      expect = "colon";
      continue;
    }
    if (first) out.push(nl());
    if (c === "{" || c === "[") {
      stack.push(c);
      depth = Math.max(depth, stack.length);
      values++;
      out.push(c);
      expect = c === "{" ? "key-or-end" : "value-or-end";
      i++;
      continue;
    }
    const re = c === '"' ? str : prim;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) {
      if (c === '"') return fail("This text isn't closed, or has a character that needs escaping.");
      if (c === "'") return fail("Use double quotes, not single quotes.");
      if (c === "/") return fail("JSON can't contain comments.");
      if (c === ",") return fail("There's a comma where a value should be.");
      return fail(`“${src.slice(i, i + 20).split(/[\s,\]}]/)[0]}” isn't a valid value.`);
    }
    out.push(m[0]);
    values++;
    i = re.lastIndex;
    after();
  }
}
