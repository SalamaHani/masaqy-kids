#!/usr/bin/env node
/**
 * A local stand-in for OpenAI's image API, for development and the browser tests only (like the
 * Moyasar stub). It answers the two calls the coloring book maker uses, /v1/images/generations and
 * /v1/images/edits, with a simple black-and-white line-art page (a frame, a sun, a house, a tree
 * and a few shapes that change from page to page). It never calls the real service and costs
 * nothing. Listens on 127.0.0.1 only.
 *
 *   pnpm image-ai:stub   (port 4098)
 *
 * Point the activities service at it in services/activities/.env:
 *   OPENAI_API_KEY=local-stub
 *   OPENAI_BASE_URL=http://localhost:4098/v1
 * With a real key, remove OPENAI_BASE_URL (it defaults to https://api.openai.com/v1).
 */
import { createServer } from 'node:http';
import { deflateSync } from 'node:zlib';

const PORT = Number(process.env.IMAGE_AI_STUB_PORT ?? 4098);
const W = 1024;
const H = 1536;
/** milliseconds to wait before answering, to feel like a real drawing service */
const DELAY = Number(process.env.IMAGE_AI_STUB_DELAY_MS ?? 1500);

// ---------- a tiny PNG encoder (greyscale, 8 bit) ----------

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // greyscale
  const raw = Buffer.alloc((W + 1) * H);
  for (let y = 0; y < H; y++) pixels.copy(raw, y * (W + 1) + 1, y * W, (y + 1) * W);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- drawing with thick black lines ----------

function canvas() {
  const px = Buffer.alloc(W * H, 255);
  const dot = (cx, cy, r) => {
    for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) px[y * W + x] = 0;
  };
  const line = (x0, y0, x1, y1, t = 6) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
    for (let i = 0; i <= n; i++)
      dot(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t);
  };
  const ring = (cx, cy, r, t = 6) => {
    const n = Math.ceil(r * 1.2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      const b = ((i + 1) / n) * 2 * Math.PI;
      line(
        cx + r * Math.cos(a),
        cy + r * Math.sin(a),
        cx + r * Math.cos(b),
        cy + r * Math.sin(b),
        t,
      );
    }
  };
  const poly = (pts, t = 6) =>
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length];
      line(x, y, nx, ny, t);
    });
  return { px, line, ring, poly };
}

let page = 0;
function drawPage() {
  const k = page++ % 7;
  const { px, line, ring, poly } = canvas();
  poly(
    [
      [40, 40],
      [W - 40, 40],
      [W - 40, H - 40],
      [40, H - 40],
    ],
    7,
  );
  // sun with rays
  ring(220, 240, 90);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 2 * Math.PI;
    line(
      220 + 115 * Math.cos(a),
      240 + 115 * Math.sin(a),
      220 + 165 * Math.cos(a),
      240 + 165 * Math.sin(a),
      5,
    );
  }
  // ground
  line(40, 1180, W - 40, 1180, 6);
  // a house
  poly([
    [540, 820],
    [900, 820],
    [900, 1180],
    [540, 1180],
  ]);
  poly([
    [510, 830],
    [720, 600],
    [930, 830],
  ]);
  poly([
    [670, 1000],
    [770, 1000],
    [770, 1180],
    [670, 1180],
  ]);
  poly([
    [580, 880],
    [650, 880],
    [650, 950],
    [580, 950],
  ]);
  // a tree
  line(250, 1180, 250, 900, 8);
  line(330, 1180, 330, 900, 8);
  ring(290, 800, 150);
  // shapes that change with the page: clouds, a star, a ball, a kite
  for (let i = 0; i <= k; i++) ring(560 + i * 60, 260 + (i % 2) * 50, 45, 5);
  const sx = 200 + k * 90;
  poly(
    Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 40 : 95;
      const a = (i / 10) * 2 * Math.PI - Math.PI / 2;
      return [sx + r * Math.cos(a), 1360 + r * Math.sin(a)];
    }),
    5,
  );
  ring(860, 1380, 70);
  line(790, 1380, 930, 1380, 5);
  poly(
    [
      [780, 420],
      [860, 520],
      [780, 620],
      [700, 520],
    ],
    5,
  );
  line(780, 620, 700, 760, 4);
  return png(px);
}

// ---------- the API ----------

const server = createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });
  if (
    req.method !== 'POST' ||
    !['/v1/images/generations', '/v1/images/edits'].includes(req.url?.split('?')[0] ?? '')
  )
    return send(404, { error: { message: 'not found', type: 'invalid_request_error' } });
  if (!req.headers.authorization?.startsWith('Bearer '))
    return send(401, { error: { message: 'missing key', type: 'invalid_request_error' } });
  // read and drop the body (prompt, reference pictures)
  req.on('data', () => undefined);
  req.on('end', () => {
    setTimeout(() => {
      const image = drawPage();
      send(200, {
        created: Math.floor(Date.now() / 1000),
        data: [{ b64_json: image.toString('base64') }],
      });
    }, DELAY);
  });
});

server.listen(PORT, '127.0.0.1', () =>
  console.log(
    `Image AI test stub on http://localhost:${PORT}/v1 (line-art test pages, no real AI)`,
  ),
);
