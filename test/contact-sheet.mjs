// Usage: node test/contact-sheet.mjs test/out/x.html out.png
// Tiles every figure crop in a rendered page, labelled with its caption start.
import fs from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
const [src, dest] = process.argv.slice(2);
const html = fs.readFileSync(src, 'utf8');
const items = [];
const re = /<div class="(thumb[^"]*)"><div class="thumbinner"><img src="(data:[^"]+)"[^>]*>(?:<div class="thumbcaption">([\s\S]*?)<\/div>)?/g;
for (let m; (m = re.exec(html));) items.push({ cls: m[1], src: m[2], cap: (m[3] || '').replace(/<[^>]+>/g, '').slice(0, 48) });
const W = 300, H = 230, cols = 5;
const rows = Math.ceil(items.length / cols) || 1;
const c = createCanvas(W * cols, H * rows);
const ctx = c.getContext('2d');
ctx.fillStyle = '#ddd'; ctx.fillRect(0, 0, c.width, c.height);
for (let i = 0; i < items.length; i++) {
  const it = items[i];
  const img = await loadImage(Buffer.from(it.src.split(',')[1], 'base64'));
  const x = (i % cols) * W, y = Math.floor(i / cols) * H;
  const s = Math.min((W - 8) / img.width, (H - 30) / img.height);
  ctx.fillStyle = '#fff'; ctx.fillRect(x + 2, y + 2, W - 4, H - 4);
  ctx.drawImage(img, x + 4, y + 4, img.width * s, img.height * s);
  ctx.fillStyle = it.cap ? '#036' : '#a00'; ctx.font = '12px sans-serif';
  ctx.fillText(`${i + 1}${it.cls.includes('wide') ? 'W' : ''} ${it.cap || '(no caption)'}`, x + 4, y + H - 10);
}
fs.writeFileSync(dest, c.toBuffer('image/png'));
console.log(items.length, 'figures');
