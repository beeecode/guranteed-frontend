/**
 * Turns a phone photo of a signature (or of the school stamp) on white paper into a small PNG
 * for the report sheet (migration 021): the paper becomes transparent, the ink is kept (darker
 * for signatures), the picture is cropped to the ink and shrunk below the API's 100 KB limit.
 * `cleanPaper` is pure (tested); `prepareSignatureImage` needs a browser.
 */

export type SignatureKind = "signature" | "stamp"
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
export interface Box { x: number; y: number; width: number; height: number }

const MAX_INPUT_BYTES = 15 * 1024 * 1024
const MAX_WORK_SIDE = 1600
const MAX_OUTPUT_CHARS = 130_000 // base64 of ~97 KB, under the API's 100 KB
const OUTPUT = { signature: { width: 600, height: 200 }, stamp: { width: 360, height: 360 } } as const
export const NO_INK_MESSAGE = "No clear ink was found in this picture. Sign with a dark pen on plain white paper and take the photo in good light."

const percentile = (histogram: Uint32Array, total: number, fraction: number) => {
  const target = total * fraction
  let seen = 0
  for (let value = 0; value < histogram.length; value += 1) {
    seen += histogram[value]!
    if (seen >= target) return value
  }
  return histogram.length - 1
}

/**
 * Makes the paper transparent. Each pixel's "ink score" is how much darker or more colourful
 * it is than the paper (the median brightness: paper covers most of the picture); scores
 * below a threshold relative to the strongest ink become transparent, with a soft edge.
 * Returns the cleaned pixels and the box around the ink (null when there is no clear ink).
 */
export function cleanPaper(source: Pixels, kind: SignatureKind): { pixels: Pixels; box: Box | null } {
  const { data, width, height } = source
  const count = width * height
  const lums = new Uint8Array(count)
  const lumHistogram = new Uint32Array(256)
  let opaque = 0
  for (let i = 0; i < count; i += 1) {
    const o = i * 4
    if (data[o + 3]! < 10) { lums[i] = 255; continue }
    const lum = Math.round(0.299 * data[o]! + 0.587 * data[o + 1]! + 0.114 * data[o + 2]!)
    lums[i] = lum
    lumHistogram[lum]! += 1
    opaque += 1
  }
  const out = new Uint8ClampedArray(count * 4)
  if (!opaque) return { pixels: { data: out, width, height }, box: null }
  const paper = percentile(lumHistogram, opaque, 0.5)

  const scores = new Uint16Array(count)
  const scoreHistogram = new Uint32Array(512)
  for (let i = 0; i < count; i += 1) {
    const o = i * 4
    if (data[o + 3]! < 10) continue
    const chroma = Math.max(data[o]!, data[o + 1]!, data[o + 2]!) - Math.min(data[o]!, data[o + 1]!, data[o + 2]!)
    const score = Math.min(511, Math.round(Math.max(paper - lums[i]!, 0.8 * chroma)))
    scores[i] = score
    scoreHistogram[score]! += 1
  }
  const peak = percentile(scoreHistogram, opaque, 0.995)
  if (peak < 40) return { pixels: { data: out, width, height }, box: null }
  const low = Math.max(20, peak * 0.22)
  const high = Math.max(low + 10, peak * 0.55)

  let minX = width, minY = height, maxX = -1, maxY = -1
  for (let i = 0; i < count; i += 1) {
    const alpha = Math.max(0, Math.min(1, (scores[i]! - low) / (high - low)))
    if (alpha <= 0) continue
    const o = i * 4
    const darken = kind === "signature" ? 0.55 : 0.9
    out[o] = data[o]! * darken
    out[o + 1] = data[o + 1]! * darken
    out[o + 2] = data[o + 2]! * darken
    out[o + 3] = Math.round(alpha * 255)
    if (alpha > 0.25) {
      const x = i % width
      const y = (i - x) / width
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  const box = maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
  // A few specks are not a signature.
  if (box && box.width * box.height < 40) return { pixels: { data: out, width, height }, box: null }
  return { pixels: { data: out, width, height }, box }
}

/** The ink box with a small margin, kept inside the picture. */
export function padBox(box: Box, width: number, height: number, fraction = 0.04): Box {
  const pad = Math.round(Math.max(box.width, box.height) * fraction) + 2
  const x = Math.max(0, box.x - pad)
  const y = Math.max(0, box.y - pad)
  return { x, y, width: Math.min(width, box.x + box.width + pad) - x, height: Math.min(height, box.y + box.height + pad) - y }
}

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => { URL.revokeObjectURL(url); resolve(image) }
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file could not be opened as a picture. Use a JPEG or PNG photo.")) }
    image.src = url
  })
}

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Your browser could not prepare the picture.")
  return { canvas, context }
}

/** A PNG data URL ready to upload, or an Error with a message for the user. */
export async function prepareSignatureImage(file: File, kind: SignatureKind): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPEG, PNG or WebP picture.")
  if (file.size > MAX_INPUT_BYTES) throw new Error("This picture is larger than 15 MB. Choose a smaller one.")
  const image = await loadImage(file)
  if (image.naturalWidth < 40 || image.naturalHeight < 20) throw new Error("This picture is too small.")

  const scale = Math.min(1, MAX_WORK_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const work = canvasOf(width, height)
  work.context.imageSmoothingQuality = "high"
  work.context.drawImage(image, 0, 0, width, height)
  const { pixels, box } = cleanPaper({ data: work.context.getImageData(0, 0, width, height).data, width, height }, kind)
  if (!box) throw new Error(NO_INK_MESSAGE)
  work.context.putImageData(new ImageData(pixels.data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)

  const crop = padBox(box, width, height)
  const limit = OUTPUT[kind]
  let fit = Math.min(1, limit.width / crop.width, limit.height / crop.height)
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const out = canvasOf(Math.max(1, Math.round(crop.width * fit)), Math.max(1, Math.round(crop.height * fit)))
    out.context.imageSmoothingQuality = "high"
    out.context.drawImage(work.canvas, crop.x, crop.y, crop.width, crop.height, 0, 0, out.canvas.width, out.canvas.height)
    const dataUrl = out.canvas.toDataURL("image/png")
    if (dataUrl.length <= MAX_OUTPUT_CHARS) return dataUrl
    fit *= 0.8
  }
  throw new Error("This picture could not be made small enough. Try a closer photo of just the signature.")
}
