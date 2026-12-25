import { PAPER_MAX_EDGE, paperSizeFits } from "@biblestdy/shared";
import { describe, expect, it } from "vitest";
import { fitSize, stripMetadata, UndecodableImage } from "./prepare-image";

describe("fitSize", () => {
  it("makes a phone's 3:4 photo as large as the reader takes", () => {
    expect(fitSize(3024, 4032)).toEqual({ width: 1659, height: 2212 });
    expect(fitSize(4032, 3024)).toEqual({ width: 2212, height: 1659 });
  });
  it("never enlarges", () => {
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it("stays within the limits for any shape", () => {
    for (const [w, h] of [[8000, 6000], [2576, 2576], [12000, 900], [50, 9000], [1, 1], [10000, 1]] as const) {
      const s = fitSize(w, h);
      expect(paperSizeFits(s.width, s.height)).toBe(true);
      expect(Math.max(s.width, s.height)).toBeLessThanOrEqual(PAPER_MAX_EDGE);
    }
  });
});

const bytes = (s: string) => [...s].map((c) => c.charCodeAt(0));
const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
const jpeg = (...parts: number[][]) => new Uint8Array([0xff, 0xd8, ...parts.flat()]);
const text = (b: Uint8Array) => String.fromCharCode(...b);

const JFIF = segment(0xe0, [...bytes("JFIF\0"), 1, 1]);
const EXIF = segment(0xe1, bytes("Exif\0\0GPSLatitude 55.6761 GPSLongitude 12.5683 2026:12:25"));
const XMP = segment(0xe1, bytes("http://ns.adobe.com/xap/1.0/\0<GPSLatitude>"));
const PROFILE = segment(0xe2, bytes("ICC_PROFILE\0colours"));
const MULTI = segment(0xe2, bytes("MPF\0second picture"));
const IPTC = segment(0xed, bytes("Photoshop 3.0\0city"));
const COMMENT = segment(0xfe, bytes("taken at home"));
const TABLE = segment(0xdb, [0, 1, 2, 3]);
// Data with a stuffed 0xff and a restart marker: neither ends the scan
const SCAN = [...segment(0xda, [1, 2]), 10, 0xff, 0, 20, 0xff, 0xd0, 30];
const END = [0xff, 0xd9];

describe("stripMetadata", () => {
  it("removes where, when and with what the photo was taken", () => {
    const out = stripMetadata(jpeg(JFIF, EXIF, XMP, PROFILE, MULTI, IPTC, COMMENT, TABLE, SCAN, END));
    expect([...out]).toEqual([...jpeg(JFIF, PROFILE, TABLE, SCAN, END)]);
    expect(text(out)).not.toMatch(/GPS|Exif|MPF|city|home/);
  });
  it("cuts what follows the picture: a second one with its own GPS", () => {
    const out = stripMetadata(jpeg(TABLE, SCAN, END, [...jpeg(EXIF, SCAN, END)]));
    expect([...out]).toEqual([...jpeg(TABLE, SCAN, END)]);
  });
  it("finds metadata between the scans of a progressive photo", () => {
    expect([...stripMetadata(jpeg(TABLE, SCAN, EXIF, SCAN, END))]).toEqual([...jpeg(TABLE, SCAN, SCAN, END)]);
  });
  it("refuses what it can't vouch for", () => {
    for (const bad of [new Uint8Array([]), new Uint8Array(bytes("<html>")), jpeg(TABLE, SCAN), jpeg(TABLE, [0xff, 0xe1, 0xff, 0xff]), jpeg([1, 2])])
      expect(() => stripMetadata(bad)).toThrow(UndecodableImage);
  });
});
