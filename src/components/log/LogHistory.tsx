import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { loadLogsSince, type LogSummary } from '@/lib/dailyLogs'
import { addDays, formatDay, todayISO } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'
import WeightChart from './WeightChart'

const DAYS = 30
// The weight chart looks further back: weighings are rarer than daily notes
const WEIGHT_DAYS = 90

const kg = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

// Turns the last 30 days of logs into the numbers shown on the card
function summarize(logs: LogSummary[]) {
  const symptomCounts = new Map<string, number>()
  for (const log of logs) {
    for (const symptom of log.symptoms) {
      symptomCounts.set(symptom, (symptomCounts.get(symptom) ?? 0) + 1)
    }
  }
  const weights = logs.filter((log) => log.weight_kg !== null)
  return {
    // A day whose fields were all cleared still has a row, but doesn't count
    daysLogged: logs.filter(
      (log) => log.symptoms.length > 0 || log.appetite || log.weight_kg !== null || log.notes || log.extra_medications,
    ).length,
    symptoms: [...symptomCounts].sort((a, b) => b[1] - a[1]),
    poorAppetiteDays: logs.filter((log) => log.appetite === 'none' || log.appetite === 'low').length,
    firstWeight: weights.at(0),
    lastWeight: weights.at(-1),
  }
}

type LogHistoryProps = {
  // Changes after every save, so the summary reloads with the new data
  refreshKey: number
}

function LogHistory({ refreshKey }: LogHistoryProps) {
  const pet = usePet()
  const [logs, setLogs] = useState<LogSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadLogsSince(pet.id, addDays(todayISO(), -(WEIGHT_DAYS - 1)))
      .then(setLogs)
      .catch((err) => setError(errorMessage(err, 'Could not load the history')))
  }, [pet.id, refreshKey])

  if (error) return <p className="text-sm text-destructive">{error}</p>
  if (logs === null) return null

  const since = addDays(todayISO(), -(DAYS - 1))
  const s = summarize(logs.filter((log) => log.log_date >= since))
  const weights = logs
    .filter((log) => log.weight_kg !== null)
    .map((log) => ({ date: log.log_date, kg: log.weight_kg! }))
  const weightChange =
    s.firstWeight && s.lastWeight && s.firstWeight !== s.lastWeight
      ? Math.round((s.lastWeight.weight_kg! - s.firstWeight.weight_kg!) * 100) / 100
      : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4" /> Last {DAYS} days
        </CardTitle>
        <CardDescription>
          {s.daysLogged === 0
            ? `Nothing logged for ${pet.name} yet.`
            : `${s.daysLogged} of ${DAYS} days logged.`}
        </CardDescription>
      </CardHeader>
      {s.daysLogged > 0 && (
        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="flex flex-col gap-1">
            <p className="font-medium">Symptoms</p>
            {s.symptoms.length === 0 ? (
              <p className="text-muted-foreground">None 🎉</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {s.symptoms.map(([name, count]) => (
                  <li key={name} className="flex justify-between">
                    <span>{name}</span>
                    <span className="text-muted-foreground">
                      {count} {count === 1 ? 'day' : 'days'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-between">
            <span className="font-medium">Ate little or nothing</span>
            <span className="text-muted-foreground">
              {s.poorAppetiteDays} {s.poorAppetiteDays === 1 ? 'day' : 'days'}
            </span>
          </div>

          {s.lastWeight && (
            <div className="flex justify-between gap-4">
              <span className="font-medium">Weight</span>
              <span className="text-right text-muted-foreground">
                {kg.format(s.lastWeight.weight_kg!)} kg ({formatDay(s.lastWeight.log_date)})
                {weightChange !== null && (
                  <>
                    <br />
                    {weightChange > 0 ? '+' : ''}
                    {kg.format(weightChange)} kg since {formatDay(s.firstWeight!.log_date)}
                  </>
                )}
              </span>
            </div>
          )}
        </CardContent>
      )}
      {weights.length >= 2 && (
        <CardContent className="flex flex-col gap-2">
          <p className="text-sm font-medium">Weight, last {WEIGHT_DAYS} days</p>
          <WeightChart points={weights} />
        </CardContent>
      )}
    </Card>
  )
}

export default LogHistory
