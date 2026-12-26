// Renders assets/icon.svg to the PNG sizes Chrome needs and to the website's favicons. Run with `pnpm icons`.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const svg = readFileSync(new URL('../assets/icon.svg', import.meta.url));
const out = new URL('../public/icon/', import.meta.url);
mkdirSync(out, { recursive: true });
const pngs = new Map();
for (const size of [16, 32, 48, 128]) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(new URL(`${size}.png`, out), png);
  pngs.set(size, png);
}

/** An .ico file: a short header, 16 bytes about each picture, then the PNG files as they are. */
function ico(sizes) {
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let start = header.length;
  sizes.forEach((size, i) => {
    const at = 6 + i * 16;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(pngs.get(size).length, at + 8);
    header.writeUInt32LE(start, at + 12);
    start += pngs.get(size).length;
  });
  return Buffer.concat([header, ...sizes.map((size) => pngs.get(size))]);
}

const site = new URL('../../web/public/', import.meta.url);
writeFileSync(new URL('favicon.ico', site), ico([16, 32, 48]));
writeFileSync(new URL('favicon.svg', site), svg);
console.warn('Icons written to public/icon/ and to the website');
