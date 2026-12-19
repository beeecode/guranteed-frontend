import test from "node:test"
import assert from "node:assert/strict"
import { cleanPaper, padBox, type Pixels } from "./signatureImage.ts"

/** A width × height picture of `paper`, with `ink` drawn in the given rectangle. */
const picture = (width: number, height: number, paper: [number, number, number], ink?: { color: [number, number, number]; x: number; y: number; w: number; h: number }): Pixels => {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4
      const inside = ink && x >= ink.x && x < ink.x + ink.w && y >= ink.y && y < ink.y + ink.h
      const noise = (x * 7 + y * 13) % 5 // paper is never perfectly even
      const [r, g, b] = inside ? ink!.color : [paper[0] - noise, paper[1] - noise, paper[2] - noise]
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255
    }
  }
  return { data, width, height }
}
const alphaAt = (pixels: Pixels, x: number, y: number) => pixels.data[(y * pixels.width + x) * 4 + 3]

test("a dark signature on white paper: paper transparent, ink kept and darkened, box around the ink", () => {
  const { pixels, box } = cleanPaper(picture(60, 30, [235, 235, 230], { color: [30, 40, 90], x: 10, y: 12, w: 30, h: 4 }), "signature")
  assert.deepEqual(box, { x: 10, y: 12, width: 30, height: 4 })
  assert.equal(alphaAt(pixels, 2, 2), 0, "paper is transparent")
  assert.equal(alphaAt(pixels, 20, 13), 255, "ink is opaque")
  const o = (13 * 60 + 20) * 4
  assert.ok(pixels.data[o + 2]! < 90, "signature ink is darkened")
})

test("photos in dim light (grey paper) and a coloured stamp still work", () => {
  assert.deepEqual(cleanPaper(picture(60, 30, [170, 165, 160], { color: [20, 20, 20], x: 5, y: 5, w: 20, h: 5 }), "signature").box, { x: 5, y: 5, width: 20, height: 5 })
  const stamp = cleanPaper(picture(50, 50, [240, 240, 240], { color: [40, 70, 200], x: 10, y: 10, w: 25, h: 25 }), "stamp")
  assert.deepEqual(stamp.box, { x: 10, y: 10, width: 25, height: 25 })
  const o = (20 * 50 + 20) * 4
  assert.ok(stamp.pixels.data[o + 2]! > 150, "stamp colour is kept")
})

test("a blank or nearly blank picture has no ink", () => {
  assert.equal(cleanPaper(picture(40, 20, [240, 240, 240]), "signature").box, null)
  assert.equal(cleanPaper(picture(40, 20, [240, 240, 240], { color: [30, 30, 30], x: 3, y: 3, w: 2, h: 2 }), "signature").box, null, "a speck is not a signature")
  assert.equal(cleanPaper({ data: new Uint8ClampedArray(16), width: 2, height: 2 }, "stamp").box, null, "fully transparent")
})

test("the crop keeps a small margin inside the picture", () => {
  assert.deepEqual(padBox({ x: 10, y: 12, width: 30, height: 4 }, 60, 30), { x: 7, y: 9, width: 36, height: 10 })
  assert.deepEqual(padBox({ x: 0, y: 0, width: 60, height: 30 }, 60, 30), { x: 0, y: 0, width: 60, height: 30 })
})
