import { useEffect, useState, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import WeightChart from '@/components/log/WeightChart'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatEventWhen, KIND_LABELS, type EventKind } from '@/lib/careEvents'
import { addDays, todayISO } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { formatMoney } from '@/lib/expenses'
import { usePet } from '@/lib/pet-context'
import { photoUrls } from '@/lib/photos'
import { loadReport, type ReportData } from '@/lib/report'

const PERIODS = [7, 30, 90]

const APPETITE_LABELS: Record<string, string> = {
  none: "Didn't eat",
  low: 'Ate a little',
  normal: 'Normal',
  high: 'Ate a lot',
}

const kg = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

// A vet wants real dates, not "Yesterday": 'Dec 12' (with the year if it's not this year)
function date(iso: string) {
  return new Date(`${iso}T12:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(iso.slice(0, 4) !== todayISO().slice(0, 4) && { year: 'numeric' }),
  })
}

function age(birthDate: string) {
  const months = Math.floor((Date.now() - new Date(`${birthDate}T12:00`).getTime()) / (30.44 * 86_400_000))
  return months < 24 ? `${months} months` : `${Math.floor(months / 12)} years`
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex break-inside-avoid flex-col gap-2 border-t pt-4">
      <h2 className="text-sm font-semibold tracking-wide uppercase">{title}</h2>
      {children}
    </section>
  )
}

const muted = 'text-sm text-muted-foreground'

function ReportPage() {
  const pet = usePet()
  const [to, setTo] = useState(todayISO())
  const [from, setFrom] = useState(addDays(todayISO(), -29))
  const [report, setReport] = useState<ReportData | null>(null)
  const [photos, setPhotos] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true // ignore a slow answer for a period that was already changed
    setReport(null)
    loadReport(pet.id, from, to)
      .then(async (data) => {
        if (!current) return
        setReport(data)
        setPhotos(await photoUrls(data.days.flatMap((d) => d.photo_paths)))
      })
      .catch((err) => setError(errorMessage(err, 'Could not build the report')))
    return () => {
      current = false
    }
  }, [pet.id, from, to])

  function choosePeriod(days: number) {
    setTo(todayISO())
    setFrom(addDays(todayISO(), -(days - 1)))
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Controls: not printed */}
      <div className="flex flex-col gap-3 print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs tracking-wide text-muted-foreground uppercase">For the vet</p>
            <h1 className="text-2xl font-semibold tracking-tight">Report</h1>
          </div>
          <Button onClick={() => window.print()} disabled={!report}>
            <Printer /> Print / save PDF
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((days) => (
            <Button
              key={days}
              size="sm"
              variant={to === todayISO() && from === addDays(todayISO(), -(days - 1)) ? 'default' : 'outline'}
              className="rounded-full"
              onClick={() => choosePeriod(days)}
            >
              Last {days} days
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="from">From</Label>
            <Input id="from" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="to">To</Label>
            <Input id="to" type="date" value={to} min={from} max={todayISO()} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </div>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : report === null ? (
        <p className={muted}>Loading…</p>
      ) : (
        <article className="flex flex-col gap-4 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10 print:p-0 print:ring-0">
          <header>
            <h2 className="text-xl font-semibold">{pet.name}</h2>
            <p className={muted}>
              {[pet.breed, pet.birth_date && `${age(pet.birth_date)} old (born ${date(pet.birth_date)})`]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className={muted}>
              {date(from)} to {date(to)} · made {date(todayISO())}
            </p>
          </header>

          <Section title="Current medications">
            {report.medications.length === 0 ? (
              <p className={muted}>None.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {report.medications.map((m) => (
                  <li key={m.id}>
                    <span className="font-medium">{m.name}</span>
                    {m.dose_amount !== null && ` ${m.dose_amount} ${m.dose_unit ?? ''}`}
                    {m.medication_schedules.length > 0 &&
                      ` at ${m.medication_schedules.map((s) => s.time_of_day.slice(0, 5)).join(', ')}`}
                    {m.instructions && <span className="text-muted-foreground"> · {m.instructions}</span>}
                    {m.start_date && <span className="text-muted-foreground"> · since {date(m.start_date)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Doses">
            <p className="text-sm">
              {report.doses.given} of {report.doses.due} doses given
              {report.doses.due > 0 && ` (${Math.round((report.doses.given / report.doses.due) * 100)}%)`}
              {report.doses.unrecordedDays > 0 &&
                `, not counting ${report.doses.unrecordedDays} ${report.doses.unrecordedDays === 1 ? 'day' : 'days'} with nothing ticked`}
              .
            </p>
            {report.doses.missed.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
                {report.doses.missed.map((d) => (
                  <li key={`${d.date}-${d.scheduleId}`}>
                    Missed: {date(d.date)} {d.time} · {d.name} {d.dose}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Weight">
            {report.weights.length === 0 ? (
              <p className={muted}>Not weighed in this period.</p>
            ) : (
              <>
                <p className="text-sm">
                  {report.weights.length === 1
                    ? `${kg.format(report.weights[0].kg)} kg on ${date(report.weights[0].date)}`
                    : `${kg.format(report.weights[0].kg)} kg (${date(report.weights[0].date)}) → ${kg.format(report.weights.at(-1)!.kg)} kg (${date(report.weights.at(-1)!.date)})`}
                </p>
                <div className="max-w-md">
                  <WeightChart points={report.weights} />
                </div>
              </>
            )}
          </Section>

          <Section title="Symptoms and appetite">
            {report.symptoms.length === 0 ? (
              <p className={muted}>No symptoms logged.</p>
            ) : (
              <ul className="flex flex-col gap-0.5 text-sm">
                {report.symptoms.map(([name, days]) => (
                  <li key={name}>
                    <span className="font-medium">{name}</span>: {days.length} {days.length === 1 ? 'day' : 'days'}{' '}
                    <span className="text-muted-foreground">({days.map(date).join(', ')})</span>
                  </li>
                ))}
              </ul>
            )}
            {report.appetite.size > 0 && (
              <p className="text-sm">
                Appetite:{' '}
                {['none', 'low', 'normal', 'high']
                  .filter((a) => report.appetite.has(a))
                  .map((a) => `${APPETITE_LABELS[a]} ${report.appetite.get(a)}×`)
                  .join(' · ')}
              </p>
            )}
          </Section>

          <Section title="Vet visits, exams and vaccines">
            {report.events.length === 0 ? (
              <p className={muted}>None in this period.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {report.events.map((e) => (
                  <li key={e.id}>
                    <span className="font-medium">{formatEventWhen(e, date)}</span> · {KIND_LABELS[e.kind as EventKind]}: {e.title}
                    {e.notes && <span className="block text-muted-foreground">{e.notes}</span>}
                    {e.care_event_files.length > 0 && (
                      <span className="block text-muted-foreground">
                        Attached: {e.care_event_files.map((f) => f.name).join(', ')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Daily notes">
            {report.days.length === 0 ? (
              <p className={muted}>Nothing written in this period.</p>
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {report.days.map((d) => (
                  <li key={d.log_date} className="break-inside-avoid">
                    <p className="font-medium">{date(d.log_date)}</p>
                    {[
                      d.symptoms.length > 0 && d.symptoms.join(', '),
                      d.appetite && `Appetite: ${APPETITE_LABELS[d.appetite]}`,
                      d.weight_kg !== null && `${kg.format(d.weight_kg)} kg`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    {d.extra_medications && <p>Extra medication: {d.extra_medications}</p>}
                    {d.notes && <p className="whitespace-pre-line text-muted-foreground">{d.notes}</p>}
                    {d.photo_paths.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-2">
                        {d.photo_paths.map((p) =>
                          photos.get(p) ? <img key={p} src={photos.get(p)} alt="" className="size-28 rounded-md object-cover" /> : null,
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Expenses">
            <p className="text-sm">Total: {formatMoney(report.expenses.total)}</p>
            {report.expenses.byCategory.length > 0 && (
              <p className={muted}>
                {report.expenses.byCategory.map((c) => `${c.name} ${formatMoney(c.total)}`).join(' · ')}
              </p>
            )}
          </Section>
        </article>
      )}
    </div>
  )
}

export default ReportPage
