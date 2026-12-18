// Files attached to vet visits and exams: prescriptions, exam results…
// They live in the private "documents" bucket at '<pet_id>/events/<random>.<ext>',
// with a care_event_files row that keeps the original name.
import type { EventFile } from './careEvents'
import { compress } from './photos'
import { supabase } from './supabase'

const BUCKET = 'documents'
const MAX_MB = 20

// A file uploaded to storage, not yet (or already) linked to an event
export type UploadedFile = Pick<EventFile, 'path' | 'name' | 'content_type' | 'size_bytes'>

export async function uploadDocument(petId: string, file: File): Promise<UploadedFile> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  // A photo of a paper result gets shrunk like any other photo; PDFs go up as they are
  const body: Blob = isPdf ? file : await compress(file)
  if (body.size > MAX_MB * 1024 * 1024) throw new Error(`Files can be up to ${MAX_MB} MB`)
  const contentType = isPdf ? 'application/pdf' : 'image/jpeg'
  const path = `${petId}/events/${crypto.randomUUID()}.${isPdf ? 'pdf' : 'jpg'}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType })
  if (error) throw error
  const name = isPdf ? file.name : file.name.replace(/\.[^.]+$/, '') + '.jpg'
  return { path, name, content_type: contentType, size_bytes: body.size }
}

// Links to open the files; they expire after an hour
export async function documentUrls(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map()
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60)
  if (error) throw error
  return new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])))
}

export async function deleteDocuments(paths: string[]) {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) console.error('Could not delete files', error) // leftover files only waste space
}

// Makes the event's file rows match `files`: adds the new ones, removes the rest
// (and deletes those from storage)
export async function syncEventFiles(petId: string, eventId: string, saved: UploadedFile[], files: UploadedFile[]) {
  const added = files.filter((f) => !saved.some((s) => s.path === f.path))
  const removed = saved.filter((s) => !files.some((f) => f.path === s.path)).map((f) => f.path)
  if (added.length) {
    const { error } = await supabase
      .from('care_event_files')
      .insert(added.map((f) => ({ ...f, event_id: eventId, pet_id: petId })))
    if (error) throw error
  }
  if (removed.length) {
    const { error } = await supabase.from('care_event_files').delete().in('path', removed)
    if (error) throw error
    void deleteDocuments(removed)
  }
}

export function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
