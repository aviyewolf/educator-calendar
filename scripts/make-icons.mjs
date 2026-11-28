// Draws the app icon (a turquoise-to-green tile with a calendar page) and writes
// resources/icon.png, resources/icon.ico and resources/tray.png / tray@2x.png.
// Pure Node: shapes are rasterised with 4x4 supersampling and encoded as PNG.
// Run with: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = join(import.meta.dirname, '..', 'resources')

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** Signed distance to a rounded rectangle (negative inside). Coordinates are 0..1. */
function roundRect(x, y, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const hw = (x1 - x0) / 2 - r
  const hh = (y1 - y0) / 2 - r
  const dx = Math.max(Math.abs(x - cx) - hw, 0)
  const dy = Math.max(Math.abs(y - cy) - hh, 0)
  const outside = Math.hypot(dx, dy)
  const inside = Math.min(Math.max(Math.abs(x - cx) - hw, Math.abs(y - cy) - hh), 0)
  return outside + inside - r
}

const TEAL = hex('#1fa595')
const GREEN = hex('#2e9a53')
const DARK = hex('#0f655a')
const WHITE = [255, 255, 255]
const SOFT = hex('#a6e6d7')
const ACCENT = hex('#39b6a2')

/** Colour (RGBA 0..255) of the icon at a point, before anti-aliasing. */
function sample(x, y, simple) {
  if (roundRect(x, y, 0.02, 0.02, 0.98, 0.98, 0.22) > 0) return [0, 0, 0, 0]
  let c = mix(TEAL, GREEN, Math.min(1, Math.max(0, (x * 0.4 + y * 0.6 - 0.1) / 0.9)))

  const page = roundRect(x, y, 0.19, 0.24, 0.81, 0.83, 0.08)
  if (page <= 0) {
    c = WHITE
    if (y < 0.4) c = DARK
    const cells = simple
      ? [[0.29, 0.5], [0.53, 0.5], [0.29, 0.67], [0.53, 0.67]]
      : [[0.27, 0.49], [0.44, 0.49], [0.61, 0.49], [0.27, 0.65], [0.44, 0.65], [0.61, 0.65]]
    const size = simple ? 0.18 : 0.12
    cells.forEach(([cx, cy], i) => {
      if (roundRect(x, y, cx, cy, cx + size, cy + size, 0.025) <= 0) c = i === cells.length - 1 ? GREEN : i === 0 ? ACCENT : SOFT
    })
  }
  // Binder rings
  for (const rx of [0.33, 0.61]) {
    if (roundRect(x, y, rx, 0.15, rx + 0.07, 0.33, 0.035) <= 0) c = WHITE
  }
  return [...c, 255]
}

function render(size, simple = false) {
  const px = Buffer.alloc(size * size * 4)
  const ss = 4
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const [cr, cg, cb, ca] = sample((i + (sx + 0.5) / ss) / size, (j + (sy + 0.5) / ss) / size, simple)
          r += cr * ca; g += cg * ca; b += cb * ca; a += ca
        }
      }
      const o = (j * size + i) * 4
      px[o] = a ? Math.round(r / a) : 0
      px[o + 1] = a ? Math.round(g / a) : 0
      px[o + 2] = a ? Math.round(b / a) : 0
      px[o + 3] = Math.round(a / (ss * ss))
    }
  }
  return encodePng(size, px)
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function encodePng(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

/** ICO file that embeds PNG images (supported since Windows Vista). */
function encodeIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  const dir = Buffer.alloc(16 * images.length)
  let offset = 6 + dir.length
  images.forEach(({ size, png }, i) => {
    const o = i * 16
    dir[o] = size >= 256 ? 0 : size
    dir[o + 1] = size >= 256 ? 0 : size
    dir.writeUInt16LE(1, o + 4) // colour planes
    dir.writeUInt16LE(32, o + 6) // bits per pixel
    dir.writeUInt32LE(png.length, o + 8)
    dir.writeUInt32LE(offset, o + 12)
    offset += png.length
  })
  return Buffer.concat([header, dir, ...images.map((i) => i.png)])
}

mkdirSync(OUT, { recursive: true })
writeFileSync(join(OUT, 'icon.png'), render(512))
writeFileSync(
  join(OUT, 'icon.ico'),
  encodeIco([256, 64, 48, 32, 24, 16].map((size) => ({ size, png: render(size, size <= 32) })))
)
writeFileSync(join(OUT, 'tray.png'), render(16, true))
writeFileSync(join(OUT, 'tray@2x.png'), render(32, true))
console.log('icons written to', OUT)
