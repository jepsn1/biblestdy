import { HIGHLIGHT_COLORS } from "@biblestdy/shared";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Contrast of the design tokens, worked out from app.css itself: quiet text
 * and red text hold 4.5:1 (WCAG 1.4.3) on every surface they may stand on, and
 * marks that carry a state 3:1, the main button's words 4.5:1 at rest and
 * while it answers, in
 * all four looks — and in a look shown inside a page of the other theme (the
 * style chooser, the landing page).
 */
const css = readFileSync(new URL("../app.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Top-level rules that set tokens, in order. */
const RULES = [...css.matchAll(/(?:^|\n)([:.][^{}@]+)\{([^{}]*)\}/g)]
  .map(([, selectors, body]) => ({
    selectors: selectors.split(",").map((s) => s.trim()),
    tokens: [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()] as const),
  }))
  .filter((r) => r.tokens.length);

/** `path`: the classes of an element and those round it, outermost first. */
type Path = string[][];

/** Specificity of `selector` on the last element of `path`; null: no match. */
function matches(selector: string, path: Path): number | null {
  const parts = selector.split(/\s+/);
  const fits = (part: string, at: number) =>
    part.startsWith(":root")
      ? at === 0 && part === ":root"
      : /^(\.[\w-]+)+$/.test(part) && part.slice(1).split(".").every((c) => path[at].includes(c));
  if (!fits(parts[parts.length - 1], path.length - 1)) return null;
  let at = path.length - 2;
  for (const part of parts.slice(0, -1).reverse()) {
    while (at >= 0 && !fits(part, at)) at--;
    if (at-- < 0) return null;
  }
  return parts.join("").split(/[.:]/).length - 1;
}

/** Every token as the browser computes it: var() is filled in on the element
 * that sets it, then inherited. */
function tokensOf(path: Path): Map<string, string> {
  let inherited = new Map<string, string>();
  path.forEach((_, depth) => {
    const here = path.slice(0, depth + 1);
    const own = new Map<string, { value: string; weight: number }>();
    for (const { selectors, tokens } of RULES) {
      const weights = selectors.map((s) => matches(s, here)).filter((w) => w !== null);
      if (!weights.length) continue;
      const weight = Math.max(...weights);
      for (const [name, value] of tokens) if (weight >= (own.get(name)?.weight ?? 0)) own.set(name, { value, weight });
    }
    const fill = (value: string): string =>
      value.replace(/var\((--[\w-]+)\)/g, (_, name: string) => {
        const set = own.get(name);
        return set ? fill(set.value) : (inherited.get(name) ?? `missing(${name})`);
      });
    inherited = new Map([...inherited, ...[...own].map(([name, { value }]) => [name, fill(value)] as const)]);
  });
  return inherited;
}

type Rgba = [number, number, number, number];

/** oklch(L C H / A%), rgb(R G B / A%) and "a colour, thinned" (color-mix with
 * transparent) or a step darker or lighter (with black or white), as sRGB. */
function parse(value: string): Rgba {
  const step = /^color-mix\(in oklch,\s*oklch\(([\d.]+) ([\d.]+) ([\d.]+)\),\s*(black|white) ([\d.]+)%\)$/.exec(value);
  if (step) {
    const by = Number(step[5]) / 100;
    const l = Number(step[1]) * (1 - by) + (step[4] === "white" ? by : 0);
    return parse(`oklch(${l} ${Number(step[2]) * (1 - by)} ${step[3]})`);
  }
  const mix = /^color-mix\(in oklch,\s*(.+)\s+([\d.]+)%,\s*transparent\)$/.exec(value);
  if (mix) {
    const [r, g, b, a] = parse(mix[1]);
    return [r, g, b, (a * Number(mix[2])) / 100];
  }
  const m = /^(oklch|rgb)\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+)%)?\)$/.exec(value);
  if (!m) throw new Error(`can't read the colour "${value}"`);
  const [x, y, z] = m.slice(2, 5).map(Number);
  const alpha = m[5] === undefined ? 1 : Number(m[5]) / 100;
  if (m[1] === "rgb") return [x / 255, y / 255, z / 255, alpha];
  const h = (z * Math.PI) / 180;
  const [a, b] = [y * Math.cos(h), y * Math.sin(h)];
  const l = (x + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const n = (x - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (x - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const gamma = (v: number) => {
    const c = Math.min(1, Math.max(0, v));
    return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  };
  return [
    gamma(4.0767416621 * l - 3.3077115913 * n + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * n - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * n + 1.707614701 * s),
    alpha,
  ];
}

const over = (top: Rgba, under: Rgba): Rgba => [
  ...([0, 1, 2] as const).map((i) => top[i] * top[3] + under[i] * (1 - top[3])),
  1,
] as Rgba;

const luminance = (c: Rgba) => {
  const [r, g, b] = c.slice(0, 3).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

function contrast(a: Rgba, b: Rgba) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

/** The filled button's steps under the pointer and the finger, read from
 * button.tsx itself. */
const STEPS = [...readFileSync(new URL("../components/ui/button.tsx", import.meta.url), "utf8").matchAll(/var\(--paper-accent\),var\(--accent-step\)_(\d+)%/g)].map((m) => Number(m[1]));

const LOOKS: Record<string, Path> = {
  "Paper light": [[]],
  "Paper dark": [["dark"]],
  "Clean light": [["style-clean"]],
  "Clean dark": [["dark", "style-clean"]],
  // A look inside a page of another
  "Paper light in a dark page": [["dark"], ["force-light"]],
  "Clean light in a dark page": [["dark"], ["force-light", "style-clean"]],
  "Clean dark in a dark page": [["dark"], ["style-clean"]],
  "Paper dark in Clean dark": [["dark", "style-clean"], ["style-paper"]],
};

/** What falls short of `least` to one, as "text on surface: ratio". */
function tooWeak(path: Path, text: string, surfaces: string[], tints: (string | null)[], least = 4.5): string[] {
  const tokens = tokensOf(path);
  const colour = (name: string) => {
    const value = tokens.get(name);
    if (!value) throw new Error(`no token ${name}`);
    return parse(value);
  };
  return surfaces.flatMap((surface) =>
    tints.flatMap((tint) => {
      const under = tint ? over(colour(tint), colour(surface)) : colour(surface);
      const ratio = contrast(over(colour(text), under), under);
      return ratio < least ? [`${text} on ${surface}${tint ? ` under ${tint}` : ""}: ${ratio.toFixed(2)}`] : [];
    }),
  );
}

const SURFACES = ["--background", "--surface-page", "--surface-pane", "--surface-raised", "--surface-door", "--surface-float"];
/** Where a deletion or a form's error may stand. */
const RED_SURFACES = SURFACES.filter((s) => s !== "--surface-door");

it("a clipping is printed with the light paper's markers", () => {
  const print = /@media print \{\s*\.clipping \{([^}]*)\}/.exec(css)![1];
  for (const c of HIGHLIGHT_COLORS) expect(print).toContain(`--hl-${c}: ${tokensOf([[]]).get(`--hl-${c}`)};`);
});

describe.each(Object.entries(LOOKS))("contrast in %s", (_, path) => {
  it("quiet text reads on every surface, also hovered and on a chip's fill", () => {
    expect(tooWeak(path, "--muted-foreground", SURFACES, [null, "--wash", "--wash-fill"])).toEqual([]);
  });
  it("red reads as text, also hovered, and as a filled button", () => {
    expect(tooWeak(path, "--destructive", RED_SURFACES, [null, "--wash"])).toEqual([]);
    expect(tooWeak(path, "--destructive-foreground", ["--destructive"], [null])).toEqual([]);
  });
  it("the main button reads, at rest, hovered and pressed, and answers", () => {
    const t = (name: string) => tokensOf(path).get(name)!;
    expect(STEPS).toEqual([9, 16]);
    const rest = parse(t("--paper-accent"));
    for (const fill of [rest, ...STEPS.map((by) => parse(`color-mix(in oklch, ${t("--paper-accent")}, ${t("--accent-step")} ${by}%)`))]) {
      expect(contrast(parse(t("--paper-accent-foreground")), fill)).toBeGreaterThanOrEqual(4.5);
      if (fill !== rest) expect(contrast(rest, fill)).toBeGreaterThan(1.1);
    }
    expect(tooWeak(path, "--paper-accent", SURFACES, [null], 3)).toEqual([]);
  });
  it("a clipping's strip: the verse, the annotation, where it is from, the pen", () => {
    for (const text of ["--foreground", "--note-ink-text", "--muted-foreground"]) expect(tooWeak(path, text, ["--strip-paper"], [null])).toEqual([]);
    expect(tooWeak(path, "--note-ink", ["--strip-paper"], [null], 3)).toEqual([]);
    // Under the highlighter too
    const washes = HIGHLIGHT_COLORS.map((c) => `--hl-${c}`);
    expect(tooWeak(path, "--foreground", ["--strip-paper"], washes)).toEqual([]);
    expect(tooWeak(path, "--note-ink", ["--strip-paper"], washes, 3)).toEqual([]);
  });
  it("one main colour: the button's is the switch's and the tick's", () => {
    expect(tokensOf(path).get("--paper-accent")).toBe(tokensOf(path).get("--primary"));
  });
  it("the parts of a segmented control read in their groove", () => {
    expect(tooWeak(path, "--muted-foreground", SURFACES, ["--track"])).toEqual([]);
    expect(tooWeak(path, "--foreground", ["--surface-button"], [null])).toEqual([]);
  });
  // WCAG 1.4.11; the switch's thumb has the page's colour
  it("a switch, a tick and the focus ring stand out, on and off", () => {
    for (const mark of ["--primary", "--switch-off", "--ring"]) {
      expect(tooWeak(path, mark, SURFACES, [null, "--wash"], 3)).toEqual([]);
    }
    // Off is quieter than on
    const strength = (mark: string) => contrast(parse(tokensOf(path).get(mark)!), parse(tokensOf(path).get("--surface-float")!));
    expect(strength("--switch-off")).toBeLessThan(strength("--primary") * 0.8);
  });
});
