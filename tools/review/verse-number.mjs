// Phone regression check: what you do to a verse by tapping its NUMBER must work as for a tapped word.
// Safari gives a tapped button no focus: it goes to the scrolled box around it ("box"), or nowhere ("none").
// The number had it, and the selection was dropped before the button's click. Other browsers focus the
// button, so this script moves the focus as Safari does.
//   BASE=http://localhost:5173 COOKIES=cookies.txt node tools/review/verse-number.mjs
// Env: FOCUS (box,none), FROM (number,word), WEBKIT / CHROMIUM (path of the browser). Removes the ink it makes.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:5173";
const token = fs.readFileSync(process.env.COOKIES ?? "cookies.txt", "utf8").split("\n").find((l) => l.includes("session_token")).split("\t")[6];
const browser = process.env.WEBKIT ? await webkit.launch({ executablePath: process.env.WEBKIT }) : await chromium.launch({ executablePath: process.env.CHROMIUM });
let fails = 0;
const VERSE = 5;
for (const focus of (process.env.FOCUS ?? "box,none").split(","))
  for (const from of (process.env.FROM ?? "number,word").split(",")) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await ctx.addCookies([{ name: "better-auth.session_token", value: token, url: BASE }]);
    await ctx.addInitScript((to) => {
      localStorage.setItem("uiLanguage", "en");
      for (const k of ["note", "notes", "reader", "read"]) localStorage.setItem(`tour.${k}`, "seen");
      document.addEventListener("mousedown", (e) => {
        const b = e.target.closest("button, [role=menuitem]");
        if (!b) return;
        e.preventDefault();
        const box = to === "box" && b.closest("[tabindex]:not(button)");
        if (box) box.focus({ preventScroll: true });
        else document.activeElement?.blur();
      }, true);
    }, focus);
    const p = await ctx.newPage();
    const button = (name) => p.getByRole("button", { name, exact: true }).first();
    const more = async (item) => {
      await button("More").tap({ timeout: 3000 });
      await p.waitForTimeout(600);
      await item().tap({ timeout: 3000 });
    };
    const write = async () => {
      await button("Write in margin").tap({ timeout: 3000 });
      await p.locator("textarea:visible").last().fill("Verse number check", { timeout: 3000 });
      await p.getByRole("button", { name: /^(Save|Done)$/ }).last().tap({ timeout: 3000 });
    };
    const acts = {
      Highlight: ["highlights", () => button("Highlight").tap({ timeout: 3000 })],
      "a colour": ["highlights", () => more(() => p.getByLabel("Highlight (green)"))],
      "Write in margin": ["annotations", write],
      Underline: ["annotations", () => more(() => p.getByText("Underline", { exact: true }).or(p.getByLabel("Underline", { exact: true })).last())],
    };
    for (const [name, [kind, act]] of Object.entries(acts)) {
      let said = "";
      let made = null;
      try {
        await p.goto(`${BASE}/read/JHN/3`);
        const at = from === "number" ? p.getByTitle(`Select verse ${VERSE}`, { exact: true }).first() : p.locator(`[data-verse="${VERSE}"][data-word="2"]`).first();
        await at.waitFor();
        await at.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await p.waitForTimeout(900); // a tap right after a scroll is a stopped fling, not a tap
        const saved = p.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === `/api/${kind}`, { timeout: 9000 }).catch(() => null);
        await at.tap();
        await p.waitForTimeout(1000); // the page glides the verse clear of the bars
        await act();
        const r = await saved;
        made = r?.ok() ? await r.json() : null;
        const { startVerse, endVerse, startWord, endWord } = made ?? {};
        if (!made) said = "nothing saved";
        else if (startVerse !== VERSE || endVerse !== VERSE || (from === "number" ? startWord !== 0 || endWord < 5 : startWord !== 2 || endWord !== 2)) said = `wrong words: ${startVerse}:${startWord}-${endVerse}:${endWord}`;
      } catch (e) {
        said = e.message.split("\n")[0];
      }
      if (said) fails++;
      console.log(said ? "FAIL" : "PASS", `${focus} ${from}: ${name}`, said);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${focus}-${from}-${name.replaceAll(" ", "-")}.png` });
      if (made) await ctx.request.delete(`${BASE}/api/${kind}/${made.id}`, { headers: { Origin: BASE } });
    }
    await ctx.close();
  }
await browser.close();
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
