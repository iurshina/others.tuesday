// Cuts the drawings and yellow strokes out of artwork/sketch.jpg, without its lettering.
import sharp from 'sharp';

const src = 'artwork/sketch.jpg';

/** Removes dark lettering from a yellow stroke and fills the holes from neighbouring paint. */
async function stroke(region, out, grow = 11) {
  const { data, info } = await sharp(src).extract(region).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (data[i * 3 + 1] < 220 || data[i * 3] < 225) mask[i] = 1;
  for (let pass = 0; pass < grow; pass++) {
    const grown = mask.slice();
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (mask[i - 1] || mask[i + 1] || mask[i - w] || mask[i + w]) grown[i] = 1;
      }
    mask = grown;
  }
  const holes = [];
  for (let i = 0; i < w * h; i++) if (mask[i]) { holes.push(i); data.fill(255, i * 3, i * 3 + 3); }
  const px = Float32Array.from(data); // rounding to bytes would stall the diffusion
  for (let n = 0; n < 2500; n++)
    for (const i of holes) {
      const around = [i % w ? i - 1 : i, i % w < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < w * (h - 1) ? i + w : i];
      for (let c = 0; c < 3; c++) px[i * 3 + c] = around.reduce((s, j) => s + px[j * 3 + c], 0) / 4;
    }
  for (const i of holes) for (let c = 0; c < 3; c++) data[i * 3 + c] = Math.round(px[i * 3 + c]);
  await transparent(data, w, h, out);
}

/** Turns white paper into transparency so the pieces can overlap any layout. */
async function transparent(rgb, w, h, out) {
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    let a = (255 - Math.min(r, g, b)) / 255;
    if (a < 0.03) a = 0;
    const un = (c) => (a ? Math.max(0, Math.min(255, Math.round((c - 255 * (1 - a)) / a))) : 255);
    rgba.set([un(r), un(g), un(b), Math.round(a * 255)], i * 4);
  }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 90 }).toFile(out);
}

async function drawing(region, out) {
  const data = await sharp(src).extract(region).removeAlpha().raw().toBuffer();
  await transparent(data, region.width, region.height, out);
}

await drawing({ left: 285, top: 1950, width: 185, height: 410 }, 'public/art/toothbrush.webp');
await drawing({ left: 1000, top: 1660, width: 640, height: 700 }, 'public/art/cup.webp');
await stroke({ left: 185, top: 220, width: 680, height: 200 }, 'public/art/stroke-title.webp');
await stroke({ left: 805, top: 2170, width: 180, height: 60 }, 'public/art/stroke-small.webp', 2);
