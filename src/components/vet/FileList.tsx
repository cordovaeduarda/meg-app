import { useEffect, useRef, useState } from 'react'
import { FileText, Image, Paperclip, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { documentUrls, formatSize, uploadDocument, type UploadedFile } from '@/lib/documents'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'

type FileListProps = {
  files: UploadedFile[]
  onChange?: (files: UploadedFile[]) => void // left out = read-only list
}

// Attached files with a link to open each one; in edit mode also "Attach" and ×.
// Files upload as soon as they're picked; the form saves the list with the event.
function FileList({ files, onChange }: FileListProps) {
  const pet = usePet()
  const input = useRef<HTMLInputElement>(null)
  const [urls, setUrls] = useState<Map<string, string>>(new Map())
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const missing = files.map((f) => f.path).filter((p) => !urls.has(p))
    if (missing.length === 0) return
    documentUrls(missing)
      .then((found) => setUrls((current) => new Map([...current, ...found])))
      .catch((err) => setError(errorMessage(err, 'Could not load the files')))
  }, [files, urls])

  async function handleFiles(picked: FileList | null) {
    if (!picked?.length || !onChange) return
    setError(null)
    setUploading(true)
    const added: UploadedFile[] = []
    try {
      for (const file of picked) added.push(await uploadDocument(pet.id, file))
    } catch (err) {
      setError(errorMessage(err, 'Could not upload the file'))
    } finally {
      setUploading(false)
      if (added.length) onChange([...files, ...added])
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {files.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {files.map((file) => {
            const Icon = file.content_type === 'application/pdf' ? FileText : Image
            return (
              <li key={file.path} className="flex items-center gap-2 px-3 py-2 text-sm">
                <Icon className="size-4 shrink-0 text-muted-foreground" />
                <a
                  href={urls.get(file.path)}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1 truncate font-medium underline-offset-2 hover:underline"
                >
                  {file.name}
                </a>
                <span className="shrink-0 text-xs text-muted-foreground">{formatSize(file.size_bytes)}</span>
                {onChange && (
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => onChange(files.filter((f) => f.path !== file.path))}
                    className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {onChange && (
        <>
          <Button type="button" variant="outline" className="self-start" disabled={uploading} onClick={() => input.current?.click()}>
            <Paperclip /> {uploading ? 'Uploading…' : 'Attach file'}
          </Button>
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

export default FileList
