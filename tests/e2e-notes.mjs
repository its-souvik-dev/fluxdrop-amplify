import * as Y from "yjs";
import { introducer, ok, start, suite } from "./helpers.mjs";
const [ctx, stop] = await Promise.all([start(4192, { bare: true }), introducer(8787, "http://localhost:4192")]);
const open = async (n) => { const p = await (await ctx.browser.newContext()).newPage(); ctx.watch(p, n); p.setDefaultTimeout(12000); return p; };
const [a, b, c] = await Promise.all(["A", "B", "C"].map(open)), all = [a, b, c];
const note = (p) => p.getByTestId("note");
// Cursor name tags are part of the page but not of the note.
const html = (p) => note(p).evaluate((el) => { const x = el.cloneNode(true); x.querySelectorAll(".collaboration-carets__caret, .ProseMirror-separator, .ProseMirror-trailingBreak, .ProseMirror-widget").forEach((n) => n.remove()); x.querySelectorAll(".ProseMirror-yjs-selection").forEach((n) => n.replaceWith(...n.childNodes)); x.querySelectorAll("[data-placeholder]").forEach((n) => { n.removeAttribute("data-placeholder"); n.removeAttribute("class"); }); x.querySelectorAll(".ProseMirror-selectednode").forEach((n) => n.classList.remove("ProseMirror-selectednode")); for (const k of ["style", "class"]) x.querySelectorAll(`[${k}=""]`).forEach((n) => n.removeAttribute(k)); x.normalize(); return x.innerHTML.replace(/\u2060/g, ""); });
const same = async (list, has, ms = 6000) => { let h; for (const end = Date.now() + ms; Date.now() < end;) { h = await Promise.all(list.map(html)); if (h.every((x) => x === h[0]) && (has instanceof RegExp ? has.test(h[0]) : has.every((w) => h[0].includes(w)))) return h[0]; await new Promise((r) => setTimeout(r, 60)); } const at = [...h[0]].findIndex((c, i) => h.some((x) => x[i] !== c)); throw new Error(`not the same, or missing ${has}. From ${at}:\n${h.map((x) => x.slice(at < 0 ? -250 : Math.max(0, at - 60), at < 0 ? undefined : at + 190)).join("\n")}`); };
const live = (p, n) => p.waitForFunction((n) => { const s = document.querySelector('[data-testid="note-status"]'); return s?.dataset.status === "live" && document.querySelectorAll('[data-testid="people"] li').length === n; }, n);
const join = async (p, code) => { await p.goto("about:blank"); await p.goto(`${ctx.base}/tools/notepad/`); await p.getByLabel("Six-digit code").fill(code); await p.getByRole("button", { name: "Join note" }).click(); };
const raw = (path, v = "?v=2") => new Promise((done) => { const w = new WebSocket(`ws://localhost:8787/note/${path}${v}`, { headers: { Origin: "http://localhost:4192", "CF-Connecting-IP": "203.0.113.50" } }); w.binaryType = "arraybuffer"; w.got = []; w.onmessage = (e) => { w.got.push(typeof e.data === "string" ? JSON.parse(e.data) : e.data); if (w.got[0].t === "note") done(w); }; w.onclose = (e) => { w.code = e.code; done(w); }; });
// The editor puts the cursor back if it jumps within a moment of typing, faster than people do it.
const mac = process.platform === "darwin", END = mac ? "Meta+ArrowDown" : "Control+End", LINE = mac ? "Meta+Shift+ArrowLeft" : "Shift+Home";
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
// Menus give the keyboard back to the note when they close.
const choose = async (n) => { await a.getByRole("menu").getByLabel(n, { exact: true }).or(a.getByRole("menu").getByText(n, { exact: true })).click(); await a.getByRole("menu").waitFor({ state: "detached" }); await a.waitForFunction(() => document.activeElement?.dataset.testid === "note", null, { timeout: 3000 }); };
let code;
// Lets a test cut the connection and hold it down.
await b.addInitScript(() => { window.sockets = []; const W = window.WebSocket; window.WebSocket = class extends W { constructor(u) { super(window.blocked ? "ws://localhost:1/" : u); window.sockets.push(this); } }; });

const failed = await suite("notes", [
  ["three people join with one code", async () => {
    await a.goto(`${ctx.base}/tools/notepad/`); await a.getByRole("button", { name: "Start a live note" }).click();
    await a.getByTestId("note-code").waitFor(); code = await a.getByTestId("note-code").getAttribute("data-code");
    await a.getByRole("button", { name: "Change name, Guest" }).click(); await a.getByRole("textbox", { name: "Your name" }).fill("Asha"); await a.getByRole("button", { name: "Done" }).click(); await note(a).click(); await a.keyboard.type("Trip plan");
    await join(b, code); await c.goto(`${ctx.base}/tools/notepad/#note=${code}`);
    await Promise.all(all.map((p) => live(p, 3)));
    await same(all, ["Trip plan"]);
    ok((await b.getByTestId("people").innerText()).includes("Asha"), "name missing");
    await b.locator(".collaboration-carets__label", { hasText: "Asha" }).waitFor();
    await b.getByRole("button", { name: "Invite" }).click(); await b.getByRole("dialog", { name: "Invite people" }).getByRole("img").waitFor();
    if (process.env.SHOTS) for (const [n, w] of [["wide", 1320], ["phone", 375]]) {
      await b.setViewportSize({ width: w, height: 860 }); await b.waitForTimeout(300); await b.screenshot({ path: `${process.env.SHOTS}/${n}-invite.png` });
      await a.setViewportSize({ width: w, height: 860 }); await a.waitForTimeout(300); await a.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
      ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `too wide at ${w}`);
    }
    await b.keyboard.press("Escape");
  }],
  ["everyone types at once and nothing is lost", async () => {
    for (const p of all) { await note(p).click(); await p.keyboard.press(END); }
    await Promise.all(all.map(async (p, i) => { await p.keyboard.press("Enter"); await p.keyboard.type(["alpha one two three", "bravo four five six", "charlie seven eight"][i], { delay: 12 }); }));
    const h = await same(all, ["Trip plan"]);
    const t = h.replace(/<[^>]+>/g, "\n"); for (const w of ["alpha", "bravo", "charlie", "three", "six", "eight"]) ok(t.includes(w), `${w} lost: ${h}`);
  }],
  ["every writing tool shows up for the others", async () => {
    await note(a).click(); await a.keyboard.press("ControlOrMeta+a"); await a.keyboard.press("Backspace");
    const tool = (n) => a.getByRole("button", { name: n, exact: true }).click(), pick = async (m, n) => { await tool(m); await choose(n); }, type = (t) => a.keyboard.type(t), enter = () => a.keyboard.press("Enter");
    await a.getByLabel("Text style").selectOption("1"); await type("Head"); await enter();
    for (const n of ["Bold", "Italic", "Underline", "Strikethrough", "Highlight"]) { await tool(n); await type(n.toLowerCase()); await tool(n); await type(" "); }
    await enter(); await pick("Align", "Align centre"); await type("mid"); await enter(); await pick("Align", "Align left");
    for (const n of ["Bulleted list", "Numbered list", "Checklist", "Quote"]) { await (n === "Quote" ? pick("Insert", n) : tool(n)); await type(n); await enter(); await enter(); }
    await pick("Insert", "Dividing line"); await type("site"); await a.waitForTimeout(700); await a.keyboard.press(LINE); await tool("Link"); await a.getByLabel("Link address").fill("example.com"); await a.getByRole("button", { name: "Add link" }).click();
    const h = await same(all, /<h1[^>]*>Head/);
    for (const w of ["<strong>bold", "<em>italic", "<u>underline", "<s>strikethrough", "<mark>highlight", "text-align: center", "<ul", "<ol", 'data-type="taskList"', "<blockquote", "<hr", 'href="https://example.com"']) ok(h.includes(w), `no ${w}: ${h}`);
    await b.locator('.note input[type="checkbox"]').first().check(); await same(all, /data-checked="true"/);
    await note(b).click(); await b.keyboard.press(END); await b.keyboard.type(" extra"); await same(all, /extra/);
    await a.getByRole("button", { name: "Undo" }).click(); ok(/extra/.test(await same(all, /Head/)), "undo took back someone else's words");
    await a.getByRole("button", { name: "Save as" }).click(); const [d] = await Promise.all([a.waitForEvent("download"), a.getByRole("menuitem", { name: "Markdown" }).click()]);
    ok(d.suggestedFilename() === "Head.md", d.suggestedFilename());
  }],
  ["sends colours, sizes, fonts, tables and more", async () => {
    const tool = (n) => a.getByRole("button", { name: n, exact: true }).click(), pick = async (m, n) => { await tool(m); await choose(n); }, type = (t) => a.keyboard.type(t);
    await note(a).click(); await a.keyboard.press(END); await a.keyboard.press("Enter"); await tool("Clear formatting");
    for (const [m, on, w, off] of [["Colours", "Red text", "crimson", "Normal text colour"], ["Colours", "Yellow highlight", "sunny", "Remove highlight"], ["Font and size", "Huge", "giant", "Normal size"], ["Font and size", "Serif", "bookish", "Normal font"], ["Font and size", "Superscript", "up", "Superscript"], ["Font and size", "Subscript", "down", "Subscript"], ["Font and size", "Code in a line", "coded", "Code in a line"]]) { await pick(m, on); await type(w); await pick(m, off); await type(" "); }
    await type("sel"); await a.waitForTimeout(700); for (let i = 0; i < 3; i++) await a.keyboard.press("Shift+ArrowLeft"); await pick("Colours", "Blue text"); await pick("Font and size", "Large");
    ok(/data-colour="blue"[^>]*data-size="large"[^>]*>sel</.test(await same(all, /data-size="large"/)), "selected text lost a setting"); await pick("Colours", "Normal text colour"); await pick("Font and size", "Normal size"); ok(/<\/code> sel</.test(await same(all, /sel/)), "left something behind"); await a.keyboard.press(END);
    await a.keyboard.press("Enter"); await pick("Insert", "Today’s date"); await a.keyboard.press("Enter"); await pick("Align", "Justify"); await type("justified"); await a.keyboard.press("Enter"); await pick("Align", "Align left");
    await tool("Bulleted list"); await type("outer"); await a.keyboard.press("Enter"); await tool("Move in"); await type("inner"); await tool("Move out"); await tool("Move in"); await a.keyboard.press("Enter"); await a.keyboard.press("Enter"); await a.keyboard.press("Enter");
    await pick("Insert", "Table"); await type("Item"); await tool("Add row"); await tool("Add column");
    const h = await same(all, /<table[\s\S]*Item/);
    for (const w of [/data-colour="red"[^>]*>crimson/, /data-tint="yellow"[^>]*>sunny/, /data-size="huge"[^>]*>giant/, /data-font="serif"[^>]*>bookish/, /<sup>up/, /<sub>down/, /<code>coded/, /text-align: justify/, new RegExp(String(new Date().getFullYear())), /outer[\s\S]*<ul[\s\S]*inner/]) ok(w.test(h), `no ${w}: ${h}`);
    ok((h.match(/<tr/g) ?? []).length === 4 && (h.match(/<th/g) ?? []).length === 4, "table is the wrong size");
    await a.context().grantPermissions(["clipboard-read", "clipboard-write"]); await tool("Copy all"); await a.getByRole("button", { name: "Copied" }).waitFor();
    const [plain, rich] = await a.evaluate(async () => { const [i] = await navigator.clipboard.read(); return Promise.all(["text/plain", "text/html"].map(async (t) => (await i.getType(t)).text())); });
    for (const w of ["Head", "bold", "Checklist", "crimson", "inner", "Item"]) ok(plain.includes(w) && rich.includes(w), `${w} wasn't copied`); ok(/<strong>bold/.test(rich) && !/Guest/.test(plain), "copied without its formatting, or with cursor names");
    if (process.env.SHOTS) for (const [n, w] of [["tools-wide", 1320], ["tools-phone", 375]]) { await a.setViewportSize({ width: w, height: 900 }); await a.waitForTimeout(300); await a.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); if (w > 400) { await tool("Colours"); await a.waitForTimeout(200); await a.screenshot({ path: `${process.env.SHOTS}/colours.png` }); await a.keyboard.press("Escape"); } ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `too wide at ${w}`); }
    await a.setViewportSize({ width: 1280, height: 720 });
    await tool("Delete table"); ok(!/<table/.test(await html(a)), "table is still there");
  }],
  ["syncs with one button, even over a dead connection", async () => {
    await b.getByRole("button", { name: "Sync", exact: true }).click(); await b.getByRole("button", { name: "Synced" }).waitFor();
    // A connection that looks open but passes nothing on.
    await b.evaluate(() => { const w = window.sockets.at(-1); w.send = () => {}; w.onmessage = null; });
    await note(b).click(); await b.keyboard.press(END); await b.keyboard.type(" unstuck");
    await b.getByRole("button", { name: "Sync", exact: true }).click(); await b.getByRole("button", { name: "Synced" }).waitFor({ timeout: 11000 });
    await same(all, /unstuck/);
    const solo = await (await ctx.browser.newContext()).newPage(); ctx.watch(solo, "solo");
    await solo.goto(`${ctx.base}/tools/notepad/`); await solo.getByRole("button", { name: "Private note" }).click(); await note(solo).click(); await solo.keyboard.type("Mine");
    await solo.getByRole("button", { name: "Sync", exact: true }).click(); await solo.getByTestId("note-code").waitFor(); await live(solo, 1);
    await solo.close();
  }],
  ["refuses links that run code", async () => {
    await note(a).click(); await a.keyboard.press(END); await a.keyboard.type("bad"); await a.waitForTimeout(700); await a.keyboard.press(LINE);
    await a.getByRole("button", { name: "Link", exact: true }).click(); await a.getByLabel("Link address").fill("javascript:alert(1)"); await a.getByRole("button", { name: "Add link" }).click();
    await a.getByRole("button", { name: "Cancel" }).click();
    ok(!/javascript:/.test(await html(a)), "link was accepted");
  }],
  ["catches up after losing the connection", async () => {
    await b.evaluate(() => { for (const w of window.sockets) w.close(); window.blocked = true; });
    await b.waitForFunction(() => document.querySelector('[data-testid="note-status"]').dataset.status === "waiting");
    await live(a, 2);
    await note(b).click(); await b.keyboard.press(END); await b.keyboard.press("Enter"); await b.keyboard.type("written offline");
    await note(a).click(); await a.keyboard.press(END); await a.keyboard.press("Enter"); await a.keyboard.type("meanwhile");
    await b.evaluate(() => { window.blocked = false; });
    await live(b, 3); await same(all, ["written offline", "meanwhile"]);
    await b.reload(); await b.getByRole("button", { name: /^Head/ }).click();
    await live(b, 3); await same(all, ["written offline", "meanwhile"]);
  }],
  ["shows people leaving, and ends for everyone", async () => {
    await c.getByRole("button", { name: "More for this note" }).click(); await c.getByRole("menuitem", { name: "Leave this note" }).click(); await Promise.all([live(a, 2), live(b, 2)]);
    await b.getByRole("button", { name: "More for this note" }).click(); await b.getByRole("menuitem", { name: "Leave this note" }).waitFor();
    ok(!(await b.getByRole("menuitem", { name: "End for everyone" }).count()), "a guest can end it"); await b.keyboard.press("Escape");
    await a.getByRole("button", { name: "More for this note" }).click(); await a.getByRole("menuitem", { name: "End for everyone" }).click(); await a.getByRole("button", { name: "End note" }).click();
    await b.getByText("This live note has ended").waitFor();
    ok((await html(b)).includes("Head"), "copy lost");
    await join(c, code); await c.getByText("No live note has that code").waitFor();
    ok(!(await c.getByRole("button", { name: "Untitled note", exact: true }).count()), "left an empty note behind");
  }],
  ["survives odd messages, crowds, oversized notes and guessing", async () => {
    ok((await raw("new", "")).code === 4503 && (await raw("new", "?v=1")).code === 4426, "an out-of-date page got in");
    const host = await raw("new"), { code: k, key } = host.got[0];
    const bad = await raw(`${k}/${key}`); ok(!("token" in bad.got[0]), "guests get the owner's token");
    bad.send(JSON.stringify({ t: "end", token: "0".repeat(32) })); bad.send(Buffer.from([1, 255, 255, 255, 9])); await tick(200);
    ok(bad.code && !host.code, "a broken edit wasn't refused, or hurt others");
    const d = new Y.Doc(); d.getText("x").insert(0, "z".repeat(1_100_000)); const big = await raw(`${k}/${key}`); big.send(Buffer.concat([Buffer.from([1]), Y.encodeStateAsUpdate(d)])); await tick(400);
    ok(big.code === 4413, `size: ${big.code}`);
    const crowd = await Promise.all(Array.from({ length: 22 }, () => raw(`${k}/${key}`))); await tick(200);
    ok(crowd.filter((w) => w.code === 4423).length === 3, `crowd: ${crowd.map((w) => w.code)}`);
    ok((await raw(`${k}/${"0".repeat(32)}`)).code === 4404, "wrong key got in");
    const g = await Promise.all(Array.from({ length: 30 }, (_, i) => raw(String(100000 + i)))); ok(g.filter((w) => w.code === 4429).length >= 10, "guessing not limited");
    for (const w of [host, ...crowd]) w.close();
  }],
], ctx);
stop();
process.exit(failed);
