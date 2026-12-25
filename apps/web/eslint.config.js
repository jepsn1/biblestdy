// Web lint (#68): a11y (jsx-a11y), hooks rules, and design-system rules that
// keep text and focus legible — see `biblestdy/*` below.
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/** Text colour tokens tuned to ≥ 4.5:1 on their background (app.css). */
const TEXT_TOKENS =
  "foreground|muted-foreground|primary|primary-foreground|secondary-foreground|accent-foreground|card-foreground|popover-foreground|destructive|destructive-foreground|sidebar-foreground|sidebar-primary|sidebar-accent-foreground|paper-accent|paper-accent-foreground";

/** `text-primary/80`, `hover:text-muted-foreground/60` — opacity drops the token below AA. */
const FADED_TEXT = new RegExp(`(?<![\\w-])(?:[\\w-]+:)*text-(?:${TEXT_TOKENS})/\\d+`, "g");

/** `ring-ring/50`, `outline-ring/50` — the focus ring token is opaque and
 * ≥ 3:1 on its page (WCAG 1.4.11); an alpha modifier fades it below that. */
const FADED_RING = /(?<![\w-])(?:[\w-]+:)*(?:ring|outline|border)-(?:ring|sidebar-ring)\/\d+/g;

/**
 * Type scale (#66): sizes come from the app.css tokens only. Arbitrary rem/px
 * sizes (`text-[0.65rem]`, `text-[13px]`) and Tailwind's own size names
 * (`text-sm` — reset in app.css, so they'd silently do nothing) are errors.
 * em stays allowed: sizes relative to the reading size inside Scripture.
 */
const ARBITRARY_SIZE = /(?<![\w-])(?:[\w-]+:)*text-\[\d*\.?\d+(?:rem|px)\]/g;
const TAILWIND_SIZE = /(?<![\w-])(?:[\w-]+:)*text-(?:xs|sm|base|lg|xl|[2-9]xl|eyebrow)(?![\w-])/g;

/** `env(safe-area-inset-*)` in a class (#251): read the app.css tokens
 * (`var(--safe-top)` …) instead — one source, and the review screenshots
 * override them to simulate an iPhone's insets. */
const RAW_SAFE_AREA = /env\(safe-area-inset-[a-z]+[^)]*\)/g;

/** Report every regex match inside string literals and template chunks. */
function classNameRule(description, scan) {
  return {
    meta: { type: "problem", docs: { description }, schema: [] },
    create(context) {
      const check = (node, text) => {
        for (const message of scan(text)) context.report({ node, message });
      };
      return {
        Literal: (node) => typeof node.value === "string" && check(node, node.value),
        TemplateElement: (node) => check(node, node.value.cooked ?? node.value.raw),
      };
    },
  };
}

const biblestdy = {
  rules: {
    "no-faded-text": classNameRule("Ban opacity modifiers on text colour tokens", (text) =>
      [...text.matchAll(FADED_TEXT)].map(
        ([m]) =>
          `\`${m}\` fades a text colour token below AA contrast — use the token itself, or add a token that passes.`,
      ),
    ),
    "no-faded-ring": classNameRule("Ban opacity modifiers on the focus ring token", (text) =>
      [...text.matchAll(FADED_RING)].map(
        ([m]) => `\`${m}\` fades the focus ring below 3:1 — use the ring token itself.`,
      ),
    ),
    "type-scale": classNameRule("Font sizes come from the type scale tokens", (text) =>
      [...text.matchAll(ARBITRARY_SIZE), ...text.matchAll(TAILWIND_SIZE)].map(
        ([m]) =>
          `\`${m}\` is off the type scale — use text-meta/list/control/phone/reading/lead/title/display/hero (app.css).`,
      ),
    ),
    "safe-area-token": classNameRule("Safe-area insets come from the app.css tokens", (text) =>
      [...text.matchAll(RAW_SAFE_AREA)].map(
        ([m]) => `\`${m}\` — use var(--safe-top|right|bottom|left) (app.css, #251).`,
      ),
    ),
  },
};

export default tseslint.config(
  { ignores: ["build/", "dist/", ".react-router/", "public/", "dev-dist/"] },
  {
    files: ["app/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      "jsx-a11y": jsxA11y,
      "react-hooks": reactHooks,
      "@typescript-eslint": tseslint.plugin,
      biblestdy,
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      "jsx-a11y/no-static-element-interactions": "error",
      "jsx-a11y/interactive-supports-focus": "error",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "biblestdy/no-faded-text": "error",
      "biblestdy/no-faded-ring": "error",
      "biblestdy/type-scale": "error",
      "biblestdy/safe-area-token": "error",
      // #228: Sonner loads after first paint — toast via ~/lib/toast
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "sonner", message: "Import { toast } from \"~/lib/toast\" — Sonner stays off the reader's first paint (#228)." }] },
      ],
    },
  },
  {
    // The one place Sonner is imported: the lazily loaded Toaster
    files: ["app/components/ui/sonner.tsx"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // The contrast test asserts on example class strings.
    files: ["app/**/*.test.ts"],
    rules: { "biblestdy/no-faded-text": "off", "biblestdy/no-faded-ring": "off", "biblestdy/type-scale": "off", "biblestdy/safe-area-token": "off" },
  },
);
