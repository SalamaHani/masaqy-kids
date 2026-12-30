/**
 * Removes hidden metadata from children's photos before they are stored (ADR 0015): EXIF (camera,
 * date, GPS location), XMP, IPTC and text comments. The picture itself is not re-encoded.
 * Returns null when the file is not a well-formed PNG, JPEG or WebP.
 */
export function stripImageMetadata(
  buf: Buffer,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
): Buffer | null {
  try {
    if (mime === 'image/jpeg') return stripJpeg(buf);
    if (mime === 'image/png') return stripPng(buf);
    return stripWebp(buf);
  } catch {
    return null;
  }
}

/** JPEG: drop APP1..APP15 (EXIF, XMP, IPTC) and comments; keep the ICC colour profile (APP2). */
function stripJpeg(b: Buffer): Buffer | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts: Buffer[] = [b.subarray(0, 2)];
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker === 0xd9) {
      parts.push(b.subarray(i, i + 2));
      break;
    }
    // start of scan: the rest is image data
    if (marker === 0xda) {
      parts.push(b.subarray(i));
      break;
    }
    const len = b.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > b.length) return null;
    const segment = b.subarray(i, i + 2 + len);
    const isApp = marker >= 0xe1 && marker <= 0xef;
    const keepIcc = marker === 0xe2 && segment.toString('latin1', 4, 15) === 'ICC_PROFILE';
    if ((!isApp || keepIcc) && marker !== 0xfe) parts.push(segment);
    i += 2 + len;
  }
  return Buffer.concat(parts);
}

const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

/** PNG: drop the metadata chunks; every chunk is length + type + data + CRC. */
function stripPng(b: Buffer): Buffer | null {
  const parts: Buffer[] = [b.subarray(0, 8)];
  let i = 8;
  let ended = false;
  while (i + 12 <= b.length) {
    const len = b.readUInt32BE(i);
    const type = b.toString('latin1', i + 4, i + 8);
    const end = i + 12 + len;
    if (end > b.length) return null;
    if (!PNG_DROP.has(type)) parts.push(b.subarray(i, end));
    i = end;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  return ended ? Buffer.concat(parts) : null;
}

/** WebP: drop the EXIF and XMP chunks and clear their flags in VP8X; fix the RIFF size. */
function stripWebp(b: Buffer): Buffer | null {
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const parts: Buffer[] = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const type = b.toString('latin1', i, i + 4);
    const len = b.readUInt32LE(i + 4);
    const end = i + 8 + len + (len % 2);
    if (i + 8 + len > b.length) return null;
    const chunk = Buffer.from(b.subarray(i, Math.min(end, b.length)));
    if (type === 'VP8X') chunk[8] = chunk[8]! & ~0x0c; // EXIF (0x08) and XMP (0x04) flags
    if (type !== 'EXIF' && type !== 'XMP ') parts.push(chunk);
    i = end;
  }
  const body = Buffer.concat(parts);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  return Buffer.concat([header, body]);
}
