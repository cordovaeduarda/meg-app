import { useEffect, useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import PhotoPicker from '@/components/PhotoPicker'
import { deletePhotos } from '@/lib/photos'
import { todayISO } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import {
  createExpense,
  deleteExpense,
  loadCategories,
  parseAmount,
  updateExpense,
  type Category,
  type Expense,
} from '@/lib/expenses'
import { usePet } from '@/lib/pet-context'

type ExpenseFormProps = {
  onSaved: () => void
  onCancel: () => void
  expense?: Expense // given → edit mode, missing → add mode
}

function ExpenseForm({ onSaved, onCancel, expense }: ExpenseFormProps) {
  const pet = usePet()
  // Shown with a comma, the way it's typed on a Brazilian keyboard
  const [amount, setAmount] = useState(expense ? expense.amount.toFixed(2).replace('.', ',') : '')
  const [spentOn, setSpentOn] = useState(expense?.spent_on ?? todayISO())
  const [categoryId, setCategoryId] = useState<string | null>(expense?.category_id ?? null)
  const [description, setDescription] = useState(expense?.description ?? '')
  const [place, setPlace] = useState(expense?.place ?? '')
  const [receipt, setReceipt] = useState<string[]>(expense?.receipt_path ? [expense.receipt_path] : [])
  const [categories, setCategories] = useState<Category[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  // Delete needs two taps: the first only asks "Sure?"
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  useEffect(() => {
    loadCategories()
      .then(setCategories)
      .catch((err) => setError(errorMessage(err, 'Could not load categories')))
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const value = parseAmount(amount)
    if (value === null) {
      setError('Enter an amount greater than zero, like 45,50')
      return
    }

    setError(null)
    setLoading(true)
    const fields = {
      amount: value,
      spent_on: spentOn,
      category_id: categoryId,
      description: description.trim() || null,
      place: place.trim() || null,
      receipt_path: receipt[0] ?? null,
    }

    try {
      if (expense) await updateExpense(expense.id, fields)
      else await createExpense({ ...fields, pet_id: pet.id })
      // A replaced or removed receipt photo isn't needed anymore
      if (expense?.receipt_path && expense.receipt_path !== fields.receipt_path) {
        void deletePhotos([expense.receipt_path])
      }
      onSaved()
    } catch (err) {
      setError(errorMessage(err, 'Could not save the expense'))
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete() {
    if (!expense) return
    if (!confirmingDelete) {
      setConfirmingDelete(true)
      return
    }
    setError(null)
    setLoading(true)
    try {
      await deleteExpense(expense.id)
      if (expense.receipt_path) void deletePhotos([expense.receipt_path])
      onSaved()
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the expense'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="amount">Amount (R$)</Label>
          <Input
            id="amount"
            required
            inputMode="decimal"
            placeholder="45,50"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="spent-on">Date</Label>
          <Input
            id="spent-on"
            type="date"
            required
            max={todayISO()}
            value={spentOn}
            onChange={(e) => setSpentOn(e.target.value)}
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Category</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => {
            const on = category.id === categoryId
            return (
              <Button
                key={category.id}
                type="button"
                size="sm"
                variant={on ? 'default' : 'outline'}
                aria-pressed={on}
                className="rounded-full"
                // Tapping the selected one again clears it (category is optional)
                onClick={() => setCategoryId(on ? null : category.id)}
              >
                {on && <Check />}
                {category.name}
              </Button>
            )
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="description">Description (optional)</Label>
        <Input
          id="description"
          placeholder="Pimobendan 30 tablets"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="place">Place (optional)</Label>
        <Input
          id="place"
          placeholder="Vet clinic, pet shop…"
          value={place}
          onChange={(e) => setPlace(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label>Receipt (optional)</Label>
        <PhotoPicker folder="receipts" max={1} addLabel="Add receipt photo" paths={receipt} onChange={setReceipt} />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {expense && (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            disabled={loading}
            onClick={() => void handleDelete()}
          >
            {confirmingDelete ? 'Tap again to delete' : 'Delete'}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Saving…' : 'Save expense'}
        </Button>
      </div>
    </form>
  )
}

export default ExpenseForm
