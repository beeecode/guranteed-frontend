/**
 * Turns a picture the administrator chose into a passport photo for the report sheet:
 * centre-cropped to 4:5, scaled to 300 × 375 pixels and saved as a JPEG data URL small
 * enough for the API (at most 150 KB; we aim well below). Browser only.
 */

const WIDTH = 300
const HEIGHT = 375
const MAX_INPUT_BYTES = 15 * 1024 * 1024
const MAX_OUTPUT_CHARS = 180_000 // base64 of ~135 KB

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => { URL.revokeObjectURL(url); resolve(image) }
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file could not be opened as a picture. Use a JPEG or PNG photo.")) }
    image.src = url
  })
}

export async function preparePassportPhoto(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPEG, PNG or WebP picture.")
  if (file.size > MAX_INPUT_BYTES) throw new Error("This picture is larger than 15 MB. Choose a smaller one.")
  const image = await loadImage(file)
  if (image.naturalWidth < 60 || image.naturalHeight < 60) throw new Error("This picture is too small for a passport photo.")

  // Centre crop to the passport shape.
  const target = WIDTH / HEIGHT
  let sw = image.naturalWidth
  let sh = image.naturalHeight
  if (sw / sh > target) sw = Math.round(sh * target)
  else sh = Math.round(sw / target)
  const sx = Math.round((image.naturalWidth - sw) / 2)
  const sy = Math.round((image.naturalHeight - sh) / 2)

  const canvas = document.createElement("canvas")
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Your browser could not prepare the picture.")
  context.fillStyle = "#ffffff" // transparent PNG areas become white, not black
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.imageSmoothingQuality = "high"
  context.drawImage(image, sx, sy, sw, sh, 0, 0, WIDTH, HEIGHT)

  for (const quality of [0.86, 0.75, 0.62, 0.5]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality)
    if (dataUrl.length <= MAX_OUTPUT_CHARS) return dataUrl
  }
  throw new Error("This picture could not be made small enough. Try a different photo.")
}
