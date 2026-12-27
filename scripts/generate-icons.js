import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function createCRC32Table() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c;
  }
  return table;
}

const crcTable = createCRC32Table();
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const toCrc = Buffer.concat([typeBuf, data]);
  const crcVal = crc32(toCrc);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crcVal, 0);

  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function generateIconPNG(size, isMaskable = false) {
  const width = size;
  const height = size;
  const rawBytes = Buffer.alloc(height * (1 + width * 4));

  let offset = 0;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = width * (isMaskable ? 0.38 : 0.44);

  for (let y = 0; y < height; y++) {
    rawBytes[offset++] = 0; // Filter type 0 (None)
    for (let x = 0; x < width; x++) {
      const dx = x - centerX;
      const dy = y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Deep cyberpunk dark gradient background
      const gradRatio = (x + y) / (width + height);
      let r = Math.floor(10 + gradRatio * 25);
      let g = Math.floor(12 + gradRatio * 15);
      let b = Math.floor(25 + gradRatio * 35);
      let a = 255;

      // Draw stylized racing car silhouette and neon accents
      if (dist < radius) {
        // Road grid lines
        if (Math.abs(dx) < 6 || Math.abs(dy - 40) < 4 || (Math.abs(dx * 1.5 + dy) < 4 && dy > 0)) {
          r = 0; g = 243; b = 255; // Cyan line
        }
        // Car body
        const carX = Math.abs(dx);
        const carY = dy;
        if (carY > -radius * 0.6 && carY < radius * 0.6) {
          if (carX < width * 0.12 && carY > -radius * 0.5 && carY < radius * 0.5) {
            r = 255; g = 0; b = 127; // Neon Pink center body
          }
          // Windshield
          if (carX < width * 0.08 && carY > -radius * 0.25 && carY < 0) {
            r = 0; g = 243; b = 255;
          }
          // Spoiler
          if (carX < width * 0.22 && carY > radius * 0.45 && carY < radius * 0.55) {
            r = 255; g = 80; b = 0;
          }
          // Wheels
          if ((carX > width * 0.14 && carX < width * 0.22) &&
              ((carY > -radius * 0.4 && carY < -radius * 0.15) || (carY > radius * 0.2 && carY < radius * 0.45))) {
            r = 40; g = 45; b = 60;
          }
        }
      }

      rawBytes[offset++] = r;
      rawBytes[offset++] = g;
      rawBytes[offset++] = b;
      rawBytes[offset++] = a;
    }
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = createChunk('IHDR', ihdr);
  const compressed = zlib.deflateSync(rawBytes);
  const idatChunk = createChunk('IDAT', compressed);
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), generateIconPNG(192));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), generateIconPNG(512));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), generateIconPNG(512, true));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), generateIconPNG(180));
console.log('Successfully generated PWA and Apple Touch icons.');
