import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'
import { photoUrls, uploadPhoto, type PhotoFolder } from '@/lib/photos'

type PhotoPickerProps = {
  paths: string[]
  onChange: (paths: string[]) => void
  folder: PhotoFolder
  max?: number
  addLabel?: string
}

// Thumbnails of the photos, a button to add more (camera or gallery), and an × to remove one.
// Photos upload as soon as they're picked; the form saves their paths with everything else.
function PhotoPicker({ paths, onChange, folder, max = 6, addLabel = 'Add photo' }: PhotoPickerProps) {
  const pet = usePet()
  const input = useRef<HTMLInputElement>(null)
  const [urls, setUrls] = useState<Map<string, string>>(new Map())
  const [uploading, setUploading] = useState(0)
  const [error, setError] = useState<string | null>(null)

  // Fetch links only for photos we don't have a link for yet
  useEffect(() => {
    const missing = paths.filter((p) => !urls.has(p))
    if (missing.length === 0) return
    photoUrls(missing)
      .then((found) => setUrls((current) => new Map([...current, ...found])))
      .catch((err) => setError(errorMessage(err, 'Could not show the photos')))
  }, [paths, urls])

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    const picked = [...files].slice(0, max - paths.length)
    setUploading(picked.length)
    const added: string[] = []
    try {
      for (const file of picked) {
        added.push(await uploadPhoto(pet.id, folder, file))
        setUploading((n) => n - 1)
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not upload the photo'))
    } finally {
      setUploading(0)
      if (added.length) onChange([...paths, ...added])
      if (input.current) input.current.value = '' // lets the same photo be picked again
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {paths.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {paths.map((path) => (
            <div key={path} className="relative size-20 overflow-hidden rounded-lg bg-muted">
              {urls.get(path) && (
                <a href={urls.get(path)} target="_blank" rel="noreferrer" aria-label="Open photo">
                  <img src={urls.get(path)} alt="" className="size-full object-cover" />
                </a>
              )}
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => onChange(paths.filter((p) => p !== path))}
                className="absolute top-1 right-1 flex size-6 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      {paths.length < max && (
        <Button type="button" variant="outline" className="self-start" disabled={uploading > 0} onClick={() => input.current?.click()}>
          <ImagePlus /> {uploading > 0 ? 'Uploading…' : addLabel}
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={max - paths.length > 1}
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

export default PhotoPicker
