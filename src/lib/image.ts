// Redimensiona e comprime no aparelho antes de subir (fotos de celular têm 4–12MB).
export async function compressImage(file: File, maxSide = 1440, quality = 0.84): Promise<Blob> {
  const bitmap = await loadBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, w, h)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('compress'))), 'image/jpeg', quality),
  )
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    } catch {
      /* fallback abaixo */
    }
  }
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}

export function squareCrop(file: File, size = 480): Promise<Blob> {
  return loadBitmap(file).then((bmp) => {
    const s = Math.min(bmp.width, bmp.height)
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    canvas.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size)
    return new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej()), 'image/jpeg', 0.86))
  })
}

// ── Selfie sem inverter ──
// A câmera frontal mostra a prévia espelhada, mas salva a foto "desvirada".
// Detectamos a câmera frontal pelo EXIF (LensModel "... front camera ...") e espelhamos de volta.
export async function isFrontCamera(file: File): Promise<boolean> {
  try {
    const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer())
    if (buf.getUint16(0) !== 0xffd8) return false
    let off = 2
    while (off + 4 < buf.byteLength) {
      const marker = buf.getUint16(off)
      const len = buf.getUint16(off + 2)
      if (marker === 0xffe1 && buf.getUint32(off + 4) === 0x45786966) {
        const t = off + 10
        const le = buf.getUint16(t) === 0x4949
        const u16 = (o: number) => buf.getUint16(t + o, le)
        const u32 = (o: number) => buf.getUint32(t + o, le)
        const readStr = (o: number, n: number) => {
          let s = ''
          for (let i = 0; i < n && t + o + i < buf.byteLength; i++) { const c = buf.getUint8(t + o + i); if (!c) break; s += String.fromCharCode(c) }
          return s
        }
        const tags = (ifd: number) => {
          const out: Record<number, string | number> = {}
          const n = u16(ifd)
          for (let i = 0; i < n; i++) {
            const e = ifd + 2 + i * 12
            const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4)
            if (type === 2) out[tag] = readStr(cnt > 4 ? u32(e + 8) : e + 8, cnt)
            else if (type === 4) out[tag] = u32(e + 8)
          }
          return out
        }
        const ifd0 = tags(u32(4))
        const exifPtr = ifd0[0x8769]
        if (typeof exifPtr !== 'number') return false
        const lens = String(tags(exifPtr)[0xa434] ?? '')
        return /front|frontal|selfie/i.test(lens)
      }
      if ((marker & 0xff00) !== 0xff00) return false
      off += 2 + len
    }
  } catch { /* sem EXIF */ }
  return false
}

// Espelha a foto na horizontal (já com a rotação certa aplicada)
export async function mirrorImage(file: File): Promise<File> {
  const bmp = await loadBitmap(file)
  const scale = Math.min(1, 2048 / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.translate(w, 0); ctx.scale(-1, 1)
  ctx.drawImage(bmp, 0, 0, w, h)
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej()), 'image/jpeg', 0.92))
  return new File([blob], 'foto.jpg', { type: 'image/jpeg', lastModified: file.lastModified })
}

// Foto tirada na hora: se for selfie, deixa igual ao que apareceu na câmera
export async function fixSelfie(file: File): Promise<File> {
  try { return (await isFrontCamera(file)) ? await mirrorImage(file) : file } catch { return file }
}
