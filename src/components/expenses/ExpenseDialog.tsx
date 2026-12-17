import ResponsiveDialog from '@/components/ResponsiveDialog'
import ExpenseForm from '@/components/expenses/ExpenseForm'
import type { Expense } from '@/lib/expenses'

type ExpenseDialogProps = {
  // null = closed, 'new' = adding, an Expense = editing it
  editing: Expense | 'new' | null
  onClose: () => void
  onSaved: () => void
}

// The add/edit expense dialog, shared by the Expenses page and the Today page
function ExpenseDialog({ editing, onClose, onSaved }: ExpenseDialogProps) {
  return (
    <ResponsiveDialog
      open={editing !== null}
      onOpenChange={(open) => { if (!open) onClose() }}
      title={editing === 'new' ? 'Add an expense' : 'Edit expense'}
      description={editing === 'new' ? 'What was it, and how much?' : 'Change it, or delete it.'}
    >
      {editing !== null && (
        <ExpenseForm
          // a new key per expense, so the form's starting values are read again
          key={editing === 'new' ? 'new' : editing.id}
          expense={editing === 'new' ? undefined : editing}
          onSaved={() => {
            onClose()
            onSaved()
          }}
          onCancel={onClose}
        />
      )}
    </ResponsiveDialog>
  )
}

export default ExpenseDialog
