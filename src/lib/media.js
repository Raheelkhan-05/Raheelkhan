import { SUPABASE_URL } from './config.js'

export const PUBLIC_BUCKET = 'portfolio-public'
export const PRIVATE_BUCKET = 'portfolio-private'

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/')

/** Public URL for a file in the public bucket. Pass `download` to force a save-as. */
export function publicUrl(path, { download } = {}) {
  if (!path) return ''
  const base = `${SUPABASE_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/${encodePath(path)}`
  return download ? `${base}?download=${encodeURIComponent(download)}` : base
}

export function formatBytes(n) {
  if (!n) return '0 KB'
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function slugify(name) {
  return (
    name
      .toLowerCase()
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'file'
  )
}

/**
 * Shrinks a photo in the browser before upload: scales the longest side down
 * to `max` px and re-encodes as WebP. A 3.7 MB PNG typically becomes ~150 KB.
 * Returns the original file untouched if the browser can't do it (or for GIFs).
 */
export async function optimizeImage(file, { max = 1600, quality = 0.85 } = {}) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
    if (!blob || blob.type !== 'image/webp') return file
    // Keep the original if re-encoding somehow made it bigger.
    return blob.size < file.size ? blob : file
  } catch {
    return file
  }
}

