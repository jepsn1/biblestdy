import { describe, expect, it } from 'vitest';
import { cleanJpeg } from './jpeg';
import { jpegOf, segment } from './testing';

const EXIF = segment(0xe1, 'Exif\0\0II*\0GPSLatitude 55.67');

describe('cleanJpeg', () => {
  it('reads the size and leaves a plain JPEG as it is', () => {
    const jpeg = jpegOf(1659, 2212);
    expect(cleanJpeg(jpeg)).toEqual({ width: 1659, height: 2212, data: jpeg });
  });

  it('removes where and with what the photo was taken', () => {
    const dirty = jpegOf(10, 20, [
      EXIF,
      segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0<GPS/>'),
      segment(0xe2, 'MPF\0GPS'),
      segment(0xed, 'Photoshop 3.0\0GPS'),
      segment(0xfe, 'GPS in a comment'),
      segment(0xe0, 'JFXX\0GPS'),
    ]);
    expect(cleanJpeg(dirty)?.data.equals(jpegOf(10, 20))).toBe(true);
  });

  it('keeps the colour profile', () => {
    const profile = segment(0xe2, 'ICC_PROFILE\0\x01\x01data');
    const adobe = segment(0xee, 'Adobe\0d\0\0\0\0\x01');
    const jpeg = jpegOf(10, 20, [profile, adobe]);
    expect(
      cleanJpeg(jpegOf(10, 20, [profile, EXIF, adobe]))?.data.equals(jpeg),
    ).toBe(true);
  });

  it('removes more pictures after the end, and metadata between scans', () => {
    const jpeg = jpegOf();
    const two = Buffer.concat([jpeg, jpegOf(10, 10, [EXIF])]);
    expect(cleanJpeg(two)?.data.equals(jpeg)).toBe(true);

    const body = jpeg.subarray(0, -2);
    const scan = Buffer.concat([
      segment(0xda, '\x01\x01\0\0\x3f\0'),
      Buffer.from([9, 9]),
    ]);
    const end = Buffer.from([0xff, 0xd9]);
    const progressive = cleanJpeg(Buffer.concat([body, EXIF, scan, end]));
    expect(progressive?.data.equals(Buffer.concat([body, scan, end]))).toBe(
      true,
    );
  });

  it('refuses other formats and damaged files', () => {
    const jpeg = jpegOf();
    expect(cleanJpeg(Buffer.alloc(0))).toBeNull();
    expect(cleanJpeg(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'))).toBeNull();
    expect(cleanJpeg(jpegOf(0, 100))).toBeNull();
    // Cut short anywhere
    for (let n = 0; n < jpeg.length; n++) {
      expect(cleanJpeg(jpeg.subarray(0, n))).toBeNull();
    }
  });
});
