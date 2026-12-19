import { useState, type FormEvent } from 'react'
import { Check, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import PhotoPicker from '@/components/PhotoPicker'
import { deletePhotos } from '@/lib/photos'
import { APPETITE_LABELS, APPETITES, saveDailyLog, type Appetite, type DailyLog } from '@/lib/dailyLogs'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'

// Fixed list so the same symptom is always spelled the same way,
// which makes it possible to count them later ("3 vomits this week")
const SYMPTOMS = ['Vomit', 'Diarrhea', 'Lethargy', 'Coughing', 'Itching', 'Pain']

// '8,45' or '8.45' → 8.45; '' → null; anything else → undefined (invalid)
function parseWeight(text: string) {
  if (!text.trim()) return null
  const kg = Number(text.trim().replace(',', '.'))
  return Number.isFinite(kg) && kg > 0 && kg < 1000 ? Math.round(kg * 100) / 100 : undefined
}

type LogFormProps = {
  log: DailyLog | null // null = nobody has logged this day yet → empty form
  date: string // 'YYYY-MM-DD'
  onSaved?: () => void
}

function LogForm({ log, date, onSaved }: LogFormProps) {
  const pet = usePet()
  // Starting values come from the loaded log, or are empty when there's none.
  // They're only read once: LogPage gives this form key={date}, so a new day = a new form
  const [symptoms, setSymptoms] = useState<string[]>(log?.symptoms ?? [])
  const [extraMedications, setExtraMedications] = useState(log?.extra_medications ?? '')
  const [notes, setNotes] = useState(log?.notes ?? '')
  const [appetite, setAppetite] = useState<Appetite | null>((log?.appetite as Appetite | null) ?? null)
  const [photoPaths, setPhotoPaths] = useState<string[]>(log?.photo_paths ?? [])
  // What's saved in the database, to delete photos only once their removal is saved
  const [savedPhotos, setSavedPhotos] = useState<string[]>(log?.photo_paths ?? [])
  const [weight, setWeight] = useState(log?.weight_kg != null ? String(log.weight_kg).replace('.', ',') : '')
  // The less-used fields start hidden, unless this day already has something in them
  const [showDetails, setShowDetails] = useState(
    !!log && (!!log.appetite || log.weight_kg !== null || !!log.extra_medications || log.photo_paths.length > 0),
  )
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Always build a NEW list: React only redraws when it gets a different array
  function toggleSymptom(name: string) {
    setSaved(false)
    setSymptoms((current) =>
      current.includes(name) ? current.filter((s) => s !== name) : [...current, name],
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const weightKg = parseWeight(weight)
    if (weightKg === undefined) {
      setError('Weight should be a number in kg, like 8,45')
      return
    }
    setSaving(true)
    setSaved(false)
    setError(null)

    try {
      await saveDailyLog(pet.id, date, {
        symptoms,
        // Empty box → null, so "nothing written" is stored one way only
        extra_medications: extraMedications.trim() || null,
        notes: notes.trim() || null,
        appetite,
        weight_kg: weightKg,
        photo_paths: photoPaths,
      })
      // Photos removed in this edit are deleted from storage now that the log no longer points to them
      void deletePhotos(savedPhotos.filter((p) => !photoPaths.includes(p)))
      setSavedPhotos(photoPaths)
      setSaved(true)
      onSaved?.()
    } catch (err) {
      setError(errorMessage(err, 'Could not save the log'))
    } finally {
      setSaving(false) // runs on success AND failure, so the button never gets stuck
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          rows={3}
          placeholder="Mood, walks, anything the vet should know…"
          value={notes}
          onChange={(e) => {
            setSaved(false)
            setNotes(e.target.value)
          }}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Symptoms</legend>
        <div className="flex flex-wrap gap-2">
          {/* Also shows symptoms saved before the list changed, so they can still be removed */}
          {[...SYMPTOMS, ...symptoms.filter((s) => !SYMPTOMS.includes(s))].map((name) => {
            const on = symptoms.includes(name)
            return (
              <Button
                key={name}
                type="button" // without this, tapping a chip would submit the form
                size="sm"
                variant={on ? 'default' : 'outline'}
                aria-pressed={on}
                className="rounded-full"
                onClick={() => toggleSymptom(name)}
              >
                {on && <Check />}
                {name}
              </Button>
            )
          })}
        </div>
      </fieldset>

      {showDetails ? (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Appetite</legend>
            <div className="flex flex-wrap gap-2">
              {APPETITES.map((value) => {
                const on = appetite === value
                return (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={on ? 'default' : 'outline'}
                    aria-pressed={on}
                    className="rounded-full"
                    // Tapping the chosen one again clears it
                    onClick={() => {
                      setSaved(false)
                      setAppetite(on ? null : value)
                    }}
                  >
                    {on && <Check />}
                    {APPETITE_LABELS[value]}
                  </Button>
                )
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <div className="flex flex-col gap-2">
              <Label htmlFor="extra-medications">Extra medication</Label>
              <Input
                id="extra-medications"
                placeholder="Dipyrone 10 drops at 15:00"
                value={extraMedications}
                onChange={(e) => {
                  setSaved(false)
                  setExtraMedications(e.target.value)
                }}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="weight">Weight (kg)</Label>
              <Input
                id="weight"
                inputMode="decimal"
                placeholder="8,45"
                className="max-w-32"
                value={weight}
                onChange={(e) => {
                  setSaved(false)
                  setWeight(e.target.value)
                }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Photos</Label>
            <PhotoPicker
              folder="logs"
              paths={photoPaths}
              onChange={(paths) => {
                setSaved(false)
                setPhotoPaths(paths)
              }}
            />
          </div>
        </>
      ) : (
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setShowDetails(true)}>
          <Plus /> Appetite, weight, photos…
        </Button>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
        {saved && (
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <Check className="size-4" /> Saved
          </span>
        )}
      </div>
    </form>
  )
}

export default LogForm
