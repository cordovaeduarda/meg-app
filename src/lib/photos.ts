import { supabase } from './supabase'

// Photos live in the private "photos" bucket under '<pet_id>/<folder>/<random>.jpg'.
// The storage rules only let people who share that pet read or write its folder.
const BUCKET = 'photos'
const MAX_SIDE = 1600 // px: plenty for a receipt or a skin problem, and ~300 KB instead of 5 MB

export type PhotoFolder = 'logs' | 'receipts'

// Shrinks a phone photo to a JPEG of at most MAX_SIDE px on its longest side
export async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read the photo'))), 'image/jpeg', 0.82),
  )
}

// Uploads a photo and returns its path, to be saved on the log or expense
export async function uploadPhoto(petId: string, folder: PhotoFolder, file: File) {
  const blob = await compress(file)
  const path = `${petId}/${folder}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

// The bucket is private, so photos are shown through links that expire after an hour
export async function photoUrls(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map()
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60)
  if (error) throw error
  return new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])))
}

export async function deletePhotos(paths: string[]) {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) console.error('Could not delete photos', error) // leftover files only waste space
}
