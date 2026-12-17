import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, ReceiptText, Wallet } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import ExpenseDialog from '@/components/expenses/ExpenseDialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { addMonths, currentMonth, formatDay, formatMonth } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import {
  formatMoney,
  loadMonthExpenses,
  sumAmounts,
  type Expense,
} from '@/lib/expenses'
import { usePet } from '@/lib/pet-context'

// Totals per category, biggest first
function byCategory(expenses: Expense[]) {
  const groups = new Map<string, Expense[]>()
  for (const expense of expenses) {
    const name = expense.expense_categories?.name ?? 'No category'
    groups.set(name, [...(groups.get(name) ?? []), expense])
  }
  return [...groups]
    .map(([name, items]) => ({ name, total: sumAmounts(items) }))
    .sort((a, b) => b.total - a.total)
}

// Expenses grouped by day, keeping the newest-first order
function byDay(expenses: Expense[]) {
  const days: { date: string; items: Expense[] }[] = []
  for (const expense of expenses) {
    const last = days.at(-1)
    if (last?.date === expense.spent_on) last.items.push(expense)
    else days.push({ date: expense.spent_on, items: [expense] })
  }
  return days
}

function ExpensesPage() {
  const pet = usePet()
  const [month, setMonth] = useState(currentMonth())
  // null = still loading
  const [expenses, setExpenses] = useState<Expense[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)

  const loadExpenses = useCallback(async () => {
    try {
      setError(null)
      setExpenses(await loadMonthExpenses(pet.id, month))
    } catch (err) {
      setError(errorMessage(err, 'Could not load expenses'))
    }
  }, [pet.id, month])

  useEffect(() => {
    void loadExpenses()
  }, [loadExpenses])

  function changeMonth(months: number) {
    setExpenses(null) // show "Loading…" instead of the previous month's list
    setMonth((m) => addMonths(m, months))
  }

  const total = expenses ? sumAmounts(expenses) : 0
  const categories = expenses ? byCategory(expenses) : []
  const isCurrentMonth = month === currentMonth()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Finances"
        title="Expenses"
        action={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Add
          </Button>
        }
      />

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => changeMonth(-1)}>
          <ChevronLeft />
        </Button>
        <p className="font-medium">{formatMonth(month)}</p>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next month"
          disabled={isCurrentMonth}
          onClick={() => changeMonth(1)}
        >
          <ChevronRight />
        </Button>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : expenses === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div>
                <p className="text-xs tracking-wide text-muted-foreground uppercase">
                  Spent in {formatMonth(month, true)}
                </p>
                <p className="text-3xl font-semibold tracking-tight">{formatMoney(total)}</p>
              </div>

              {categories.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {categories.map(({ name, total: categoryTotal }) => (
                    <li key={name} className="flex flex-col gap-1">
                      <div className="flex justify-between text-sm">
                        <span>{name}</span>
                        <span className="text-muted-foreground">{formatMoney(categoryTotal)}</span>
                      </div>
                      {/* Bar width = this category's share of the month */}
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${(categoryTotal / total) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="size-4" /> All expenses
              </CardTitle>
              <CardDescription>Tap one to edit or delete it.</CardDescription>
            </CardHeader>
            <CardContent>
              {expenses.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing spent on {pet.name} in {formatMonth(month)}.
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  {byDay(expenses).map(({ date, items }) => (
                    <section key={date} className="flex flex-col gap-1">
                      <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
                        {formatDay(date)}
                      </h3>
                      <ul className="flex flex-col divide-y">
                        {items.map((expense) => (
                          <li key={expense.id}>
                            <button
                              type="button"
                              onClick={() => setEditing(expense)}
                              className="flex w-full cursor-pointer items-start gap-3 py-2 text-left"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium">
                                  {expense.description ?? expense.expense_categories?.name ?? 'Expense'}
                                </p>
                                <p className="truncate text-sm text-muted-foreground">
                                  {[expense.expense_categories?.name, expense.place]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </div>
                              {expense.receipt_path && (
                                <ReceiptText className="mt-1 size-4 shrink-0 text-muted-foreground" aria-label="Has a receipt photo" />
                              )}
                              <span className="font-medium whitespace-nowrap">
                                {formatMoney(expense.amount)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <ExpenseDialog
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={() => void loadExpenses()}
      />
    </div>
  )
}

export default ExpensesPage
