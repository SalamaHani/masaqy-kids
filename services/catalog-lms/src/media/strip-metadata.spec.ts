import { stripImageMetadata } from './strip-metadata';

const seg = (marker: number, payload: string) => {
  const p = Buffer.from(payload, 'latin1');
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(p.length + 2, 2);
  return Buffer.concat([head, p]);
};

const pngChunk = (type: string, data: string) => {
  const d = Buffer.from(data, 'latin1');
  const out = Buffer.alloc(12 + d.length);
  out.writeUInt32BE(d.length, 0);
  out.write(type, 4, 'latin1');
  d.copy(out, 8);
  return out; // CRC left as zero: the stripper copies chunks, it does not decode them
};

describe('stripping photo metadata', () => {
  it('JPEG: EXIF/GPS and comments go, the picture and colour profile stay', () => {
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      seg(0xe0, 'JFIF\0\x01\x01'),
      seg(0xe1, 'Exif\0\0GPS 24.7136N 46.6753E'),
      seg(0xe2, 'ICC_PROFILE\0colour'),
      seg(0xfe, 'taken at home'),
      Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0xaa, 0xbb, 0xff, 0xd9]),
    ]);
    const out = stripImageMetadata(jpeg, 'image/jpeg')!;
    const text = out.toString('latin1');
    expect(text).not.toContain('GPS');
    expect(text).not.toContain('taken at home');
    expect(text).toContain('JFIF');
    expect(text).toContain('ICC_PROFILE');
    expect(out.subarray(-4)).toEqual(Buffer.from([0xaa, 0xbb, 0xff, 0xd9]));
  });

  it('PNG: text and EXIF chunks go', () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngChunk('IHDR', 'x'.repeat(13)),
      pngChunk('tEXt', 'Author\0Noura'),
      pngChunk('eXIf', 'GPS'),
      pngChunk('IDAT', 'pixels'),
      pngChunk('IEND', ''),
    ]);
    const out = stripImageMetadata(png, 'image/png')!;
    expect(out.toString('latin1')).not.toMatch(/Noura|GPS|tEXt|eXIf/);
    expect(out.toString('latin1')).toMatch(/IHDR[\s\S]*IDAT[\s\S]*IEND/);
    expect(stripImageMetadata(png.subarray(0, 30), 'image/png')).toBeNull();
  });

  it('WebP: EXIF and XMP chunks go, flags and sizes are fixed', () => {
    const chunk = (type: string, data: Buffer) => {
      const h = Buffer.alloc(8);
      h.write(type, 0, 'latin1');
      h.writeUInt32LE(data.length, 4);
      return Buffer.concat([h, data, data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)]);
    };
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0x08 | 0x04; // EXIF + XMP present
    const body = Buffer.concat([
      Buffer.from('WEBP', 'latin1'),
      chunk('VP8X', vp8x),
      chunk('VP8L', Buffer.from('image-data')),
      chunk('EXIF', Buffer.from('GPS 24.7N')),
      chunk('XMP ', Buffer.from('<x:creator>Noura</x:creator>')),
    ]);
    const size = Buffer.alloc(4);
    size.writeUInt32LE(body.length);
    const webp = Buffer.concat([Buffer.from('RIFF', 'latin1'), size, body]);
    const out = stripImageMetadata(webp, 'image/webp')!;
    expect(out.toString('latin1')).not.toMatch(/GPS|Noura/);
    expect(out.readUInt32LE(4)).toBe(out.length - 8);
    expect(out[20]! & 0x0c).toBe(0);
    expect(out.toString('latin1')).toContain('image-data');
  });
});
