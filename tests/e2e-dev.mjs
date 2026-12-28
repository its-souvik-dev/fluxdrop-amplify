import { ok, start, suite } from "./helpers.mjs";

const ctx = await start(4193);
const context = await ctx.browser.newContext({ timezoneId: "Asia/Kolkata", permissions: ["clipboard-read", "clipboard-write"] });
const page = await context.newPage();
ctx.watch(page, "page");
page.setDefaultTimeout(12000);
const SLUGS = ["code-formatter", "data-converter", "regex-tester", "id-generator", "timestamp", "cron", "url-encoder", "text-hash", "colour-converter", "number-converter"];
const open = (slug) => page.goto(`${ctx.base}/tools/${slug}/`);
const id = (t) => page.getByTestId(t);
const value = async (t, want) => { await page.waitForFunction(([t, want]) => document.querySelector(`[data-testid="${t}"]`)?.value === want, [t, want]).catch(async () => { throw new Error(`${t}: got ${JSON.stringify(await id(t).inputValue())}, wanted ${JSON.stringify(want)}`); }); };
const row = async (k, want) => { await page.waitForFunction(([k, want]) => [...document.querySelectorAll("[data-row]")].some((e) => e.dataset.row === k && e.textContent === want), [k, want]).catch(async () => { throw new Error(`${k}: got ${(await page.locator(`[data-row="${k}"]`).allTextContents()).join()}, wanted ${want}`); }); };

process.exit(await suite("dev", [
  ["tidies seven languages", async () => {
    await open("code-formatter");
    for (const [kind, code, want] of [
      ["js", "const a={b:1}", "const a = { b: 1 };\n"], ["ts", "type A={b:number}", "type A = { b: number };\n"], ["html", "<div><p>Hi</p></div>", "<div><p>Hi</p></div>\n"],
      ["css", "a{color:red}", "a {\n  color: red;\n}\n"], ["sql", "select a from b", "SELECT\n  a\nFROM\n  b\n"], ["markdown", "# Hi\n* a", "# Hi\n\n- a\n"], ["yaml", "a:   1", "a: 1\n"],
    ]) { await page.getByLabel("Language").selectOption(kind); await page.getByLabel("Your code").fill(code); await page.getByRole("button", { name: "Tidy code" }).click(); await value("tidied", want); }
    await page.getByLabel("Language").selectOption("js"); await page.getByLabel("Your code").fill("const a = ;"); await page.getByRole("button", { name: "Tidy code" }).click();
    await page.getByText(/Line 1, column \d+\. Unexpected token/).waitFor();
  }],
  ["converts data", async () => {
    await open("data-converter");
    const box = page.locator("textarea").first();
    await box.fill('[{"id":1,"n":"a"}]'); await value("converted", "- id: 1\n  n: a\n");
    await page.getByLabel("To", { exact: true }).selectOption("csv"); await value("converted", "id,n\n1,a");
    await page.getByLabel("To", { exact: true }).selectOption("ts"); await value("converted", "export type Data = Root[];\n\nexport interface Root {\n  id: number;\n  n: string;\n}");
    await page.getByLabel("From").selectOption("csv"); await page.getByLabel("To", { exact: true }).selectOption("json"); await box.fill("zip\n00501"); await value("converted", '[\n  {\n    "zip": "00501"\n  }\n]');
    await page.getByLabel("From").selectOption("json"); await box.fill("{oops}"); await page.getByText("Line 1, column 2. Keys need double quotes.").waitFor();
    await box.fill('{"a":90071992547409931}'); await page.getByText("last digits were rounded").waitFor();
  }],
  ["tests patterns, and stops ones that never end", async () => {
    await open("regex-tester");
    await page.getByText("2 matches", { exact: true }).waitFor(); ok(await id("marked").locator("mark").count() === 2, "not marked");
    await page.getByRole("switch", { name: "Replace matches" }).click(); await value("swapped", "Write to asha at example.com or ravi.k at test.org.");
    await page.getByLabel("Pattern").fill("("); await page.getByText(/Unterminated group/).waitFor();
    await page.getByLabel("Text to search").fill(`${"a".repeat(40)}!`); await page.getByLabel("Pattern").fill("^(a+)+$"); await page.getByText("takes too long").waitFor();
    await page.getByLabel("Pattern").fill("a!"); await page.getByText("1 match", { exact: true }).waitFor();
  }],
  ["makes and reads IDs", async () => {
    await open("id-generator");
    for (const [name, re] of [["UUID v4", /^[0-9a-f-]{14}4/], ["UUID v7", /^[0-9a-f-]{14}7/], ["ULID", /^[0-9A-Z]{26}$/], ["Nano ID", /^[\w-]{21}$/]]) {
      await page.getByRole("radio", { name }).click(); await page.waitForFunction((s) => new RegExp(s).test(document.querySelector('[data-testid="ids"]').value.split("\n")[0]), re.source);
      ok(new Set((await id("ids").inputValue()).split("\n")).size === 5, "not five");
    }
    const before = await id("ids").inputValue(); await page.getByRole("button", { name: "Copy all" }).click(); await page.getByText("Copied").waitFor(); ok(await page.evaluate(() => navigator.clipboard.readText()) === before, "copied something else");
    await page.getByRole("button", { name: "Make new ones" }).click(); ok(await id("ids").inputValue() !== before, "same again");
    await page.getByLabel("Check an ID").fill("017F22E2-79B0-7CC3-98C4-DC0C0C07398F"); await page.getByText(/UUID version 7, made .*2022/).waitFor();
  }],
  ["converts times", async () => {
    await open("timestamp"); await page.getByLabel("Timestamp or date").fill("1700000000");
    await row("ISO 8601", "2023-11-14T22:13:20.000Z"); ok(/^Wednesday,? 15 November 2023 at 03:43:20 GMT\+5:30$/.test(await page.locator('[data-row="In that zone"]').textContent()), "wrong local time");
    await page.getByLabel("Time zone").selectOption("America/New_York"); ok(/17:13:20/.test(await page.locator('[data-row="In that zone"]').textContent()), "wrong zone");
    await page.getByLabel("Timestamp or date").fill("2023-11-15 03:43:20"); await row("Seconds", "1700000000"); await page.getByLabel("Timestamp or date").fill("soon"); await page.getByText("isn’t a timestamp").waitFor();
  }],
  ["reads schedules", async () => {
    await open("cron"); await page.getByRole("button", { name: "Every 5 minutes" }).click(); await page.getByText(/^Every 5 minutes/, { exact: false }).nth(1).waitFor(); ok(await id("cron-next").locator("li").count() === 5, "not five runs");
    await page.getByLabel("Schedule").fill("0 9 * *"); await page.getByText("This has 4.").waitFor();
  }],
  ["encodes addresses", async () => {
    await open("url-encoder"); await value("url-out", "https://example.com/search?q=café near me&page=2#results"); await row("q", "café near me"); await row("page", "2");
    await page.getByRole("radio", { name: "Encode" }).click(); await page.getByLabel("Text", { exact: true }).fill("a b&c"); await value("url-out", "a%20b%26c"); await page.getByRole("switch").click(); await value("url-out", "a%20b&c");
    await page.getByRole("radio", { name: "Decode" }).click(); await page.getByLabel("Encoded", { exact: true }).fill("50%"); await page.getByText("isn’t followed by a valid code").waitFor();
  }],
  ["hashes and signs text", async () => {
    await open("text-hash"); await page.getByLabel("Text", { exact: true }).fill("abc");
    await row("SHA-256", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"); await row("MD5", "900150983cd24fb0d6963f7d28e17f72");
    // RFC 4231, test case 2.
    await page.getByRole("switch", { name: "Sign with a key" }).click(); await page.getByLabel("Secret key").fill("Jefe"); await page.getByLabel("Text", { exact: true }).fill("what do ya want for nothing?"); await row("SHA-256", "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    await page.getByRole("radio", { name: "Base64" }).click(); await row("SHA-256", "W9zBRr9gdU5qBCQmCJV1x1oAPwidJzmDnexYuWTsOEM=");
  }],
  ["converts colours", async () => {
    await open("colour-converter"); const c = page.getByLabel("Colour", { exact: true });
    await c.fill("teal"); await row("Hex", "#008080"); await c.fill("hsl(0 100% 50%)"); await row("Hex", "#ff0000"); await c.fill("#767676"); ok(/4\.54:1.*AA/.test(await id("contrast").textContent()), await id("contrast").textContent()); await c.fill("nope"); await page.getByText("That isn’t a colour").waitFor();
  }],
  ["converts number bases", async () => {
    await open("number-converter"); await row("Binary", "1111 1111"); await page.getByLabel("Number", { exact: true }).fill("-1"); await row("32-bit", "0xFFFFFFFF");
    await page.getByLabel("Written in").selectOption("16"); await page.getByLabel("Number", { exact: true }).fill("0xffffffffffffffffff"); await row("Decimal", "4,722,366,482,869,645,213,695"); await page.getByText("too big for 64 bits").waitFor();
  }],
  ["fits a phone and a computer", async () => {
    const wide = [];
    await Promise.all([["d", 1280, 900, "light"], ["m", 375, 812, "dark"]].map(async ([n, width, height, colorScheme]) => {
      const c = await ctx.browser.newContext({ viewport: { width, height }, colorScheme }), p = await c.newPage(); ctx.watch(p, n);
      for (const s of SLUGS) {
        await p.goto(`${ctx.base}/tools/${s}/`); await p.locator("main textarea, main input").first().waitFor(); await p.waitForTimeout(250);
        const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) wide.push(`${s} ${n} +${over}`);
        if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${s}-${n}.png`, fullPage: true });
      }
      await c.close();
    }));
    ok(!wide.length, `sideways scrolling: ${wide.join(", ")}`);
  }],
], ctx));
