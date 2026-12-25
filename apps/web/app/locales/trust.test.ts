import { describe, expect, it } from "vitest";
import { TRASH_DAYS } from "@biblestdy/shared";
import i18n from "~/lib/i18n";
import "./trust";

describe("the words about personal data", () => {
  const t = { en: i18n.getFixedT("en"), da: i18n.getFixedT("da") };

  it.each(["en", "da"] as const)("%s: names who gets the photo, and what we keep and for how long", (lng) => {
    expect(t[lng]("trust.paper.lead")).toMatch(/Claude.*Anthropic.*USA/);
    expect(t[lng]("trust.paper.kept.trash")).toContain(String(TRASH_DAYS));
    expect(t[lng]("trust.paper.kept.unread")).toContain("7");
    expect(t[lng]("trust.paper.kept.backup")).toContain("14");
    expect(t[lng]("trust.deleteBody")).toContain("14");
  });

  it("makes no promise about how long Anthropic keeps a photo", () => {
    for (const lng of ["en", "da"] as const)
      for (const k of ["note", "trash", "unread", "device", "backup", "count"])
        expect(t[lng](`trust.paper.kept.${k}`)).not.toMatch(/Anthropic|Claude/);
  });
});
