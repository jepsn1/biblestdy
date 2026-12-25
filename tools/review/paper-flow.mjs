// Walks the main flows of photos of paper notes (docs/paper-notes-spec.md §13) in a real browser,
// against the SAMPLE reader only: it stops if the API would send pages to the real one.
// Takes about a minute and reads about 16 pages of the user's 30 a day.
// Usage (from a dir with `npm i playwright`), signed in by seed.sh:
//   BASE=http://localhost:5173 COOKIES=cookies.txt node tools/review/paper-flow.mjs
// The API must run with PAPER_READER=fake (unset is fake too, outside production).
// Env: ORIGIN (as for seed.sh), ONLY (comma list of flow names), CLIENT_IP (rate-limit bucket; a random one),
// SHOTS (directory: a screenshot of where a flow failed), CHROMIUM (path of a browser, when Playwright's own isn't installed).
//
// Cleans up what it made and nothing else: the notes and readings whose ids its own pages sent, and
// the consent if it gave it. Deleted notes stay 30 days in Recently deleted, as for anyone.
// The pages it photographs are drawn here, with invented words. Never point it at real photos.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:5173";
const ORIGIN = process.env.ORIGIN ?? BASE;
const ONLY = process.env.ONLY?.split(",");
const cookies = process.env.COOKIES ?? "cookies.txt";
const token = fs.readFileSync(cookies, "utf8").split("\n").find((l) => l.includes("session_token"))?.split("\t")[6];
if (!token) throw new Error(`no session in ${cookies}: run seed.sh first`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
// A run checks the session about 50 times, and 100 a minute are answered: each run counts for itself
const headers = { "X-Forwarded-For": process.env.CLIENT_IP ?? `203.0.113.${1 + Math.floor(Math.random() * 254)}` };
if (process.env.SHOTS) fs.mkdirSync(process.env.SHOTS, { recursive: true });
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const must = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

/** What this run made, by the ids its own pages sent. */
const made = { notes: new Set(), readings: new Set() };
/** Requests that would change a note (the "opened, not saved" flow). */
let noteWrites = [];

async function contextFor({ viewport = DESKTOP, signedIn = true, fixture = "leviticus" } = {}) {
  const phone = viewport === PHONE;
  const ctx = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, locale: "en-US", extraHTTPHeaders: headers });
  if (signedIn) await ctx.addCookies([{ name: "better-auth.session_token", value: token, url: BASE }]);
  await ctx.addInitScript((fixture) => {
    localStorage.setItem("uiLanguage", "en");
    localStorage.setItem("tour.note", "seen");
    localStorage.setItem("tour.notes", "seen");
    localStorage.setItem("paper.fixture", fixture);
  }, fixture);
  ctx.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.method() === "POST" && path === "/api/paper/readings") made.readings.add(r.postDataJSON().id);
    if (r.method() !== "GET" && /^\/api\/notes(\/|$)/.test(path)) noteWrites.push(`${r.method()} ${path}`);
  });
  ctx.on("response", async (r) => {
    if (r.request().method() !== "POST" || new URL(r.url()).pathname !== "/api/notes" || !r.ok()) return;
    const note = await r.json().catch(() => null);
    if (note?.id) made.notes.add(note.id);
  });
  return ctx;
}

const admin = await contextFor();
async function call(method, path, data) {
  const res = await admin.request.fetch(`${BASE}/api${path}`, { method, headers: { Origin: ORIGIN }, ...(data && { data }) });
  must(res.ok(), `${method} ${path} -> ${res.status()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
const notes = () => call("GET", "/notes");
const noteOf = async (id) => (await notes()).find((n) => n.id === id);
async function newNote(title, body) {
  const note = await call("POST", "/notes", { title, body });
  made.notes.add(note.id);
  return note;
}
/** Until `read()` answers something true. */
async function until(read, what, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value) return value;
    must(Date.now() < end, `waited in vain: ${what}`);
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** Invented handwriting on a page, as a JPEG that says where it was taken, as a phone's does. */
const PLACE = "GPS-55.6761N-12.5683E";
async function photo(lines) {
  const page = await admin.newPage();
  const base64 = await page.evaluate((lines) => {
    const c = Object.assign(document.createElement("canvas"), { width: 900, height: 1200 });
    const g = c.getContext("2d");
    g.fillStyle = "#f4efe2";
    g.fillRect(0, 0, 900, 1200);
    g.fillStyle = "#223";
    g.font = "italic 44px cursive";
    lines.forEach((l, i) => g.fillText(l, 70, 130 + i * 80));
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  }, lines);
  await page.close();
  const jpeg = Buffer.from(base64, "base64");
  const exif = Buffer.from(`Exif\0\0${PLACE}`, "latin1");
  const segment = Buffer.concat([Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif]);
  return { name: "page.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]) };
}
const PAGES = [await photo(["The lamp in the hall", "- keep it burning", "- who fills it?"]), await photo(["Second page", "a borrowed coat"])];

const sheet = (p) => p.locator("[data-paper-sheet]");
/** The way in on Notes: the button itself on a phone, one in the band on desktop. */
const slab = (p) => p.locator('button[data-tour="notes-paper"], [data-tour="notes-paper"] button:not([data-tour])').first();
const editor = (p) => p.locator('[data-tour="note-editor"] [contenteditable="true"]').first();
const button = (where, name) => where.getByRole("button", { name }).first();

async function home(ctx) {
  const p = await ctx.newPage();
  await p.goto(`${BASE}/notes`);
  await p.locator('[data-tour="notes-new"]').first().waitFor({ timeout: 20_000 });
  return p;
}
async function openNote(ctx, id) {
  const p = await ctx.newPage();
  await p.goto(`${BASE}/notes/${id}`);
  await editor(p).waitFor({ timeout: 20_000 });
  return p;
}
/** Presses `press`; the browser asks for files. */
async function choosePages(p, files, press = button(sheet(p), "Choose photos")) {
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), press.click()]);
  await chooser.setFiles(files);
}
/** Closes the sheet and lets its unread pages go. */
async function closeAndDelete(p) {
  await button(sheet(p), /^Close/).click();
  await button(p, "Delete them").click();
  await sheet(p).waitFor({ state: "detached" });
}
const openId = (p) => p.waitForURL(/\/notes\/[0-9a-f-]{36}/, { timeout: 20_000 }).then(() => new URL(p.url()).pathname.split("/")[2]);

const flows = {
  /** The privacy page is public: nothing on it asks the API and sends a visitor to sign-in. */
  async privacy() {
    const ctx = await contextFor({ signedIn: false });
    const p = await ctx.newPage();
    const asked = [];
    p.on("request", (r) => r.url().includes("/api/paper") && asked.push(r.url()));
    await p.goto(`${BASE}/privacy`);
    await p.getByRole("heading", { name: "Photos of your paper notes" }).waitFor();
    await p.waitForTimeout(1200);
    must(new URL(p.url()).pathname === "/privacy", `sent to ${p.url()}`);
    must(!asked.length, `asked ${asked[0]}`);
    await ctx.close();
  },

  /** Two photos become one saved note; the text and the photos are there after a reload. */
  async note() {
    const ctx = await contextFor({ fixture: "two-pages" });
    const p = await home(ctx);
    await choosePages(p, PAGES, slab(p));
    await button(sheet(p), "Read 2 pages").click();
    const id = await openId(p);
    await editor(p).waitFor();
    const text = await until(async () => (await editor(p).innerText()).trim(), "the note has text");
    await p.reload();
    await editor(p).waitFor();
    must((await editor(p).innerText()).trim() === text, "the text changed on reload");
    const note = await until(() => noteOf(id), "the note is in the list");
    must(note.paper?.photos.length === 2, `${note.paper?.photos.length} photos on the note`);
    for (const { id: pageId } of note.paper.photos) {
      const res = await admin.request.get(`${BASE}/api/paper/photos/${pageId}`);
      must(res.ok(), `photo -> ${res.status()}`);
      const bytes = await res.body();
      must(!bytes.includes(PLACE) && !bytes.includes("Exif"), "the stored photo still says where it was taken");
    }
    // A question answered stays answered
    must(note.paper.openChecks > 0, "the sample has nothing to check");
    const strip = p.locator("[data-paper-checks]");
    await button(p.locator("[data-note-paper]"), /^Check \d/).click();
    await strip.getByRole("button", { name: /^(No particular book|Yes|Leave it)/ }).first().click();
    await until(async () => (await noteOf(id)).paper.openChecks === note.paper.openChecks - 1, "one check fewer");
    await ctx.close();
  },

  /** A page goes into a note where the caret was, can be undone, and is kept once it isn't. */
  async insert() {
    const { id, body } = await newNote("Paper flow: insert", "The first lines.\n\nThe last lines.");
    const ctx = await contextFor({ fixture: "no-verses" });
    const p = await openNote(ctx, id);
    const add = async () => {
      await editor(p).getByText("The first lines.").click();
      await button(p.locator('[data-tour="note-editor"]'), "From paper").click();
      await choosePages(p, PAGES[0]);
      await button(sheet(p), "Read and add").click();
      await p.getByText("The page is added").waitFor({ timeout: 20_000 });
    };
    await add();
    await button(p, "Undo").click();
    await until(async () => (await editor(p).innerText()).replace(/\s+/g, " ").trim() === "The first lines. The last lines.", "Undo takes the page out");
    await until(async () => (await noteOf(id)).body.trim() === body, "the note is saved as it was");
    await add();
    const saved = await until(async () => {
      const now = await noteOf(id);
      return now.body.trim() !== body && now.paper?.photos.length && now;
    }, "the page is saved, with its photo");
    must(/^The first lines\.\n\n[^]+\n\nThe last lines\.$/.test(saved.body.trim()), "the page isn't between the paragraphs");
    const text = await editor(p).innerText();
    await p.reload();
    await editor(p).waitFor();
    must((await editor(p).innerText()) === text, "the text changed on reload");
    await ctx.close();
  },

  /** A blank note takes the page's heading as its title; Undo gives both back. */
  async blank() {
    const ctx = await contextFor({ fixture: "no-verses" });
    const p = await home(ctx);
    await button(p, "Write a note").click();
    const id = await openId(p);
    const title = p.locator("[data-note-title]");
    const add = async () => {
      await button(p.locator('[data-tour="note-editor"]'), "From paper").click();
      await choosePages(p, PAGES[0]);
      await button(sheet(p), "Read and add").click();
      await p.getByText("The page is added").waitFor({ timeout: 20_000 });
    };
    await add();
    const given = await until(() => title.inputValue(), "the note has the page's title");
    await until(async () => (await noteOf(id))?.title === given, "the title is saved");
    must(!(await editor(p).innerText()).includes(given), "the heading is there twice");
    await button(p, "Undo").click();
    await until(async () => !(await title.inputValue()) && !(await editor(p).innerText()).trim(), "Undo leaves it blank");
    await add();
    await until(async () => {
      const now = await noteOf(id);
      return now.title === given && now.body.trim() && now.paper?.photos.length;
    }, "the page is saved, with its photo");
    await ctx.close();
  },

  /** A phone: each question's words stand in the text below it, and the note's top stays on screen. */
  async checks() {
    const ctx = await contextFor({ viewport: PHONE });
    const p = await home(ctx);
    await slab(p).tap();
    await choosePages(p, PAGES[0]);
    await button(sheet(p), "Read 1 page").tap();
    await openId(p);
    await editor(p).waitFor();
    const strip = p.locator("[data-paper-checks]");
    await button(p.locator("[data-note-paper]"), /^Check \d/).tap();
    for (let n = 1; ; n++) {
      await p.waitForTimeout(700); // the scroll there is smooth
      const seen = await p.evaluate(() => {
        const [words] = CSS.highlights.get("paper-check") ?? [];
        const box = document.querySelector(".mdxeditor").getBoundingClientRect();
        const at = words?.getBoundingClientRect();
        return { words: !!at && at.top >= box.top && at.bottom <= box.bottom, moved: [...document.querySelectorAll("main, aside")].some((el) => el.scrollTop > 0) };
      });
      must(seen.words, `question ${n}: its words are out of sight`);
      must(!seen.moved, `question ${n}: the note's top was scrolled away`);
      const next = strip.getByRole("button", { name: "Next", exact: true });
      if (!(await next.count())) break;
      await next.tap();
    }
    await ctx.close();
  },

  /** A phone: the text is the note. At rest it has 55% of the screen, with the photo open the two have 80%;
   * the tools come with the caret and stay under the finger, and the verses open from their one row. */
  async room() {
    const ctx = await contextFor({ viewport: PHONE });
    const p = await home(ctx);
    await slab(p).tap();
    await choosePages(p, PAGES[0]);
    await button(sheet(p), "Read 1 page").tap();
    await openId(p);
    await button(p, "See the page").waitFor({ timeout: 10_000 });
    /** Shares of the screen's height, in %. */
    const shares = () =>
      p.evaluate(() => {
        const text = document.querySelector(".mdxeditor");
        const bar = text.querySelector('[role="toolbar"]').getBoundingClientRect();
        const photo = document.querySelector('[data-paper-compare] [data-slot="scroll-area"]');
        const of = (px) => Math.round((px / innerHeight) * 100);
        return { text: of(text.getBoundingClientRect().height - bar.height), photo: of(photo?.getBoundingClientRect().height ?? 0), tools: bar.height > 0 };
      });
    const rest = await shares();
    must(rest.text >= 55 && !rest.tools, `at rest: ${JSON.stringify(rest)}`);
    await button(p, "See the page").tap();
    await p.locator("[data-paper-compare] img").waitFor();
    const both = await shares();
    must(both.text + both.photo >= 80 && both.photo >= 30, `with the photo: ${JSON.stringify(both)}`);
    await button(p, "Hide the page").tap();
    await button(p, "See the page").waitFor();
    // The verses, from their row and back
    const foot = p.locator("[data-note-foot] button[aria-expanded]");
    const list = p.locator('[data-tour="note-refs"] [data-row]').first();
    await foot.tap();
    await list.waitFor();
    await foot.tap();
    await list.waitFor({ state: "hidden" });
    // Writing: the tools are there, and a tap on one keeps the caret
    await editor(p).locator("p, li").last().tap();
    must((await shares()).tools, "no tools while writing");
    await p.locator('.mdxeditor [role="toolbar"]').getByRole("radio", { name: /^Bold/ }).tap();
    must(await editor(p).evaluate((el) => el === document.activeElement), "the tool took the caret");
    must((await shares()).tools, "the tools went while in use");
    console.log(`     text ${rest.text}% at rest; with the photo: text ${both.text}%, photo ${both.photo}%`);
    await ctx.close();
  },

  /** A new device, no Bible chosen on it: a note's row and the open note count verses alike. */
  async numbers() {
    const { id } = await newNote("Paper flow: numbers", "[Ps 80:9](bible:PSA.80.8)");
    const ctx = await contextFor();
    await ctx.addInitScript(() => localStorage.setItem("uiLanguage", "da"));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/notes/${id}?book=all`); // rows, however many notes there are
    const verses = (where) => until(async () => (await where.innerText().catch(() => "")).match(/80,\d+/)?.[0], "the verse is named");
    const row = await verses(p.locator(`[data-note-row="${id}"]`));
    const open = await verses(p.locator('[data-tour="note-refs"]'));
    must(row === open, `the list says ${row}, the note ${open}`);
    await ctx.close();
  },

  /** The app dies after the page went in and before the note was saved: it is there once, saved, with its photo. */
  async killed() {
    const { id, body } = await newNote("Paper flow: killed", "The only line.");
    const ctx = await contextFor({ fixture: "no-verses" });
    const p = await openNote(ctx, id);
    const save = `**/api/notes/${id}`;
    await ctx.route(save, (r) => (r.request().method() === "PATCH" ? r.abort() : r.fallback()));
    await button(p.locator('[data-tour="note-editor"]'), "From paper").click();
    await choosePages(p, PAGES[0]);
    await button(sheet(p), "Read and add").click();
    await p.getByText("The page is added").waitFor({ timeout: 20_000 });
    const text = (await editor(p).innerText()).trim();
    await p.close();
    must((await noteOf(id)).body.trim() === body, "it was saved after all");
    await ctx.unroute(save);
    const again = await openNote(ctx, id);
    await until(async () => (await noteOf(id)).paper?.photos.length === 1, "the note has its photo", 15_000);
    must((await editor(again).innerText()).trim() === text, "the page isn't there exactly once");
    must((await noteOf(id)).body.trim() !== body, "the page isn't saved");
    await ctx.close();
  },

  /** The note changes on another device while its page is read: both texts are kept. */
  async elsewhere() {
    const { id } = await newNote("Paper flow: elsewhere", "Written here.");
    const ctx = await contextFor({ fixture: "no-verses" });
    const p = await openNote(ctx, id);
    await button(p.locator('[data-tour="note-editor"]'), "From paper").click();
    await choosePages(p, PAGES[0]);
    await button(sheet(p), "Read and add").click();
    await until(async () => (await call("GET", "/paper/readings")).some((r) => r.noteId === id && r.status !== "collecting"), "the page is being read");
    await p.close();
    await call("PATCH", `/notes/${id}`, { body: "Written here.\n\nWritten elsewhere." });
    await until(async () => (await call("GET", "/paper/readings")).some((r) => r.noteId === id && r.status === "ready"), "the page is read", 15_000);
    const again = await openNote(ctx, id);
    await button(again, "Insert").click();
    const saved = await until(async () => {
      const now = await noteOf(id);
      return now.paper?.photos.length && now;
    }, "the page is saved, with its photo");
    must(saved.body.startsWith("Written here.\n\nWritten elsewhere.\n\n"), "the other device's words are gone");
    await ctx.close();
  },

  /** The note stands open here while another device writes in it: its words are never saved over. */
  async devices() {
    const { id } = await newNote("Paper flow: two devices", "Written here.");
    const ctx = await contextFor();
    const p = await openNote(ctx, id);
    const there = (body) => call("PATCH", `/notes/${id}`, { body });
    await there("Written here.\n\nFrom the phone.");
    // Something else of the note is saved here, and its answer has the new text
    await button(p, "What is this note about?").click();
    await button(p.getByRole("dialog"), /^Genesis/).click();
    await button(p.getByRole("dialog"), "All of Genesis").click();
    await editor(p).getByText("From the phone.").waitFor();
    must((await noteOf(id)).about?.book === "GEN", "About isn't saved");
    // Words here that aren't saved, and newer ones there: the person chooses
    const type = async (words) => {
      await editor(p).getByText("Written here.").click();
      await p.keyboard.press("End");
      await p.keyboard.type(words);
      await p.getByText(/^Newer text from .* on another device$/).first().waitFor();
    };
    await there("Written here.\n\nFrom the phone, twice.");
    await type(" Mine");
    must((await noteOf(id)).body.includes("twice"), "the other device's words are gone");
    await button(p, "Use newer").click();
    await editor(p).getByText("From the phone, twice.").waitFor();
    await there("Written here.\n\nFrom the phone, again.");
    await type(" Mine");
    await button(p, "Keep current").click();
    await until(async () => (await noteOf(id)).body.includes("Mine"), "the words kept are saved");
    await p.goto(`${BASE}/notes`);
    must(!(await noteOf(id)).body.includes("again"), "both were kept");
    await ctx.close();
  },

  /** A page is ready for a note that also has older unsaved words here: first which text, then the page. */
  async undecided() {
    const { id, updatedAt } = await newNote("Paper flow: undecided", "Written here.");
    const ctx = await contextFor({ fixture: "no-verses" });
    const p = await openNote(ctx, id);
    await button(p.locator('[data-tour="note-editor"]'), "From paper").click();
    await choosePages(p, PAGES[0]);
    await button(sheet(p), "Read and add").click();
    await until(async () => (await call("GET", "/paper/readings")).some((r) => r.noteId === id && r.status !== "collecting"), "the page is being read");
    await p.close();
    await until(async () => (await call("GET", "/paper/readings")).some((r) => r.noteId === id && r.status === "ready"), "the page is read", 15_000);
    await call("PATCH", `/notes/${id}`, { body: "Written elsewhere." });
    const { user } = await call("GET", "/auth/get-session");
    const draft = JSON.stringify({ title: "Paper flow: undecided", body: "Unsaved here.", base: updatedAt, at: Date.now() });
    const again = await ctx.newPage();
    await again.addInitScript(([key, value]) => sessionStorage.getItem("kept") ?? (sessionStorage.setItem("kept", "1"), localStorage.setItem(key, value)), [`noteDraft:${user.id}:${id}`, draft]);
    await again.goto(`${BASE}/notes/${id}`);
    await button(again, "Use newer").waitFor({ timeout: 20_000 });
    await again.waitForTimeout(1500);
    must(!(await again.getByRole("button", { name: "Insert", exact: true }).count()), "the page is offered to a text that may be turned down");
    must((await noteOf(id)).body.trim() === "Written elsewhere.", "the page went in before the choice");
    await button(again, "Use newer").click();
    await again.getByRole("button", { name: "Insert", exact: true }).click();
    const saved = await until(async () => {
      const now = await noteOf(id);
      return now.paper?.photos.length && now;
    }, "the page is saved, with its photo");
    must(/^Unsaved here\.\n\n\S/.test(saved.body), "the words chosen and the page aren't both there");
    await ctx.close();
  },

  /** A photo that never left the device, for a note deleted since: Notes has it, for a new note. */
  async held() {
    const { id } = await newNote("Paper flow: held", "A line.");
    const ctx = await contextFor();
    const p = await openNote(ctx, id);
    await ctx.route("**/api/paper/readings**", (r) => (r.request().method() === "GET" ? r.fallback() : r.abort()));
    await button(p.locator('[data-tour="note-editor"]'), "From paper").click();
    await choosePages(p, PAGES[0]);
    await sheet(p).getByText(/No connection/).waitFor();
    await p.close();
    await ctx.unroute("**/api/paper/readings**");
    await call("DELETE", `/notes/${id}`);
    made.notes.delete(id);
    const again = await home(ctx);
    const row = again.locator("li", { hasText: "1 photo on this device isn't sent yet" });
    await row.waitFor();
    await button(row, "Continue").click();
    await button(sheet(again), "Read 1 page").waitFor();
    await closeAndDelete(again);
    await again.reload();
    await again.locator('[data-tour="notes-new"]').first().waitFor();
    await again.waitForTimeout(500);
    must(!(await row.count()), "it is still held");
    await ctx.close();
  },

  /** Leaving while a page is read is safe: Notes says so, also after a reload. */
  async leave() {
    const ctx = await contextFor({ fixture: "slow" });
    const p = await home(ctx);
    await choosePages(p, PAGES[0], slab(p));
    await button(sheet(p), "Read 1 page").click();
    await button(sheet(p), "Carry on meanwhile").click();
    await p.getByText("Reading your page…").first().waitFor();
    await p.reload();
    await p.getByText("Reading your page…").first().waitFor({ timeout: 10_000 });
    await ctx.close();
  },

  /** A page that can't be read says so, and the way out works. */
  async unreadable() {
    const ctx = await contextFor({ fixture: "unreadable" });
    const p = await home(ctx);
    await choosePages(p, PAGES[0], slab(p));
    await button(sheet(p), "Read 1 page").click();
    await sheet(p).getByText(/couldn’t read page 1/).waitFor({ timeout: 15_000 });
    await closeAndDelete(p);
    await ctx.close();
  },

  /** The connection goes between two pages: the photo stays, and is sent once it is back. */
  async offline() {
    const ctx = await contextFor({ fixture: "no-verses" });
    const p = await home(ctx);
    await choosePages(p, PAGES[0], slab(p));
    await button(sheet(p), "Read 1 page").waitFor();
    await ctx.setOffline(true);
    await choosePages(p, PAGES[1], button(sheet(p), "Next page"));
    await sheet(p).getByText(/No connection\. Your photos are still here\./).waitFor();
    await ctx.setOffline(false);
    // Sent by itself once there is a connection: nothing to press
    await until(async () => !(await sheet(p).getByText(/No connection/).count()), "the notice goes");
    await button(sheet(p), "Read 2 pages").click();
    await openId(p);
    await ctx.close();
  },

  /** A picture dropped or pasted on Notes opens the sheet with it, and never leaves the page. */
  async drop() {
    const ctx = await contextFor();
    const p = await home(ctx);
    await slab(p).waitFor();
    const give = (kind) =>
      p.evaluate(([kind, base64]) => {
        const data = new DataTransfer();
        data.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], "page.jpg", { type: "image/jpeg" }));
        const on = document.querySelector('[data-tour="notes-new"]');
        const init = { bubbles: true, cancelable: true };
        if (kind === "paste") on.dispatchEvent(new ClipboardEvent("paste", { ...init, clipboardData: data }));
        else for (const type of ["dragover", "drop"]) on.dispatchEvent(new DragEvent(type, { ...init, dataTransfer: data }));
      }, [kind, PAGES[0].buffer.toString("base64")]);
    for (const kind of ["drop", "paste"]) {
      await give(kind);
      await button(sheet(p), "Read 1 page").waitFor({ timeout: 8000 });
      await closeAndDelete(p);
    }
    must(new URL(p.url()).pathname === "/notes", `left for ${p.url()}`);
    await ctx.close();
  },

  /** Without a reader the ways in to paper are gone and writing is there. */
  async off() {
    const ctx = await contextFor();
    await ctx.route("**/api/paper/status", (r) => r.fulfill({ json: { available: false, sample: false, consentVersion: 0, consented: false, pagesLeft: 0 } }));
    const p = await home(ctx);
    await p.waitForTimeout(500);
    must(!(await slab(p).count()), "a way in to paper is still there");
    await ctx.close();
  },

  /** Opening a note never saves it, however its markdown is written. */
  async untouched() {
    const { id, body, updatedAt } = await newNote("Paper flow: untouched", "- one\n- two\n\n---\n\n```\nas it was\n```");
    const ctx = await contextFor();
    noteWrites = [];
    const p = await openNote(ctx, id);
    await p.waitForTimeout(2000); // autosave is 0.8s
    await p.goto(`${BASE}/notes`);
    await p.waitForTimeout(500);
    must(!noteWrites.length, `it was saved: ${noteWrites[0]}`);
    const now = await noteOf(id);
    must(now.body === body && now.updatedAt === updatedAt, "the note changed");
    await ctx.close();
  },

  /** A phone: the big button leads, nothing runs off the side, and it takes a page to a note. */
  async phone() {
    const ctx = await contextFor({ viewport: PHONE });
    const p = await home(ctx);
    const box = await slab(p).boundingBox();
    must(box && box.height >= 56 && box.x >= 0 && box.x + box.width <= PHONE.width, `the photo button is ${JSON.stringify(box)}`);
    must((await p.evaluate(() => document.documentElement.scrollWidth)) <= PHONE.width, "the page is wider than the phone");
    await slab(p).tap();
    await choosePages(p, PAGES[0]);
    await button(sheet(p), "Read 1 page").tap();
    await openId(p);
    await button(p, "See the page").waitFor({ timeout: 10_000 });
    await ctx.close();
  },
};

/** Deletes this run's unfinished readings: one being read keeps the next waiting. */
async function dropReadings() {
  for (const { id } of await call("GET", "/paper/readings")) if (made.readings.has(id)) await call("DELETE", `/paper/readings/${id}`);
}

let failed = 0;
let gaveConsent = false;
const began = Date.now();
try {
  const status = await call("GET", "/paper/status");
  must(status.available && status.sample, `not the sample reader (${JSON.stringify(status)}): start the API with PAPER_READER=fake`);
  must(ONLY || status.pagesLeft >= 17, `${status.pagesLeft} pages left today, about 16 are read: use another test user`);
  const before = (await notes()).map((n) => n.id);
  if (!status.consented) {
    // Asked for once, the way anyone meets it: before any photo can be chosen
    gaveConsent = true;
    const ctx = await contextFor();
    const p = await home(ctx);
    await slab(p).click();
    await button(sheet(p), "Yes, read my pages").click();
    await button(sheet(p), "Choose photos").waitFor();
    must((await call("GET", "/paper/status")).consented, "the yes was not kept");
    console.log("PASS consent");
    await ctx.close();
  }
  for (const [name, flow] of Object.entries(flows)) {
    if (ONLY && !ONLY.includes(name)) continue;
    const t = Date.now();
    try {
      await flow();
      console.log("PASS", name, `${((Date.now() - t) / 1000).toFixed(1)}s`);
    } catch (e) {
      failed++;
      const last = browser.contexts().at(-1)?.pages().at(-1);
      if (process.env.SHOTS) await last?.screenshot({ path: `${process.env.SHOTS}/${name}.png` }).catch(() => {});
      console.log("FAIL", name, e.message.split("\n").slice(0, 3).join(" | "));
    }
    await dropReadings();
  }
  const after = new Set((await notes()).map((n) => n.id));
  must(before.every((id) => after.has(id)), "a note that was here before is gone");
} catch (e) {
  failed++;
  console.log("FAIL", e.message);
} finally {
  const leftover = (e) => {
    failed++;
    console.log("FAIL cleanup", e.message);
  };
  await dropReadings().catch(leftover);
  // A new note's id is its reading's
  const live = new Set((await notes().catch(() => [])).map((n) => n.id));
  for (const id of new Set([...made.notes, ...made.readings])) if (live.has(id)) await call("DELETE", `/notes/${id}`).catch(leftover);
  if (gaveConsent) await call("DELETE", "/paper/consent").catch(leftover);
  await browser.close();
}
console.log(`${failed ? `${failed} FAILED` : "all passed"} in ${Math.round((Date.now() - began) / 1000)}s`);
process.exit(failed ? 1 : 0);
