import type { Tables, TablesInsert, TablesUpdate } from './database.types'
import { monthBounds } from './dates'
import { supabase } from './supabase'

export type Category = Tables<'expense_categories'>

// One expense, with its category's name attached (null when it has no category)
export type Expense = Tables<'expenses'> & {
  expense_categories: { name: string } | null
}

// Money is shown as Brazilian reais: 45.5 → 'R$ 45,50'
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatMoney(amount: number) {
  return money.format(amount)
}

// Adds amounts in whole cents, so 0.1 + 0.2 doesn't turn into 0.30000000000000004
export function sumAmounts(expenses: Pick<Tables<'expenses'>, 'amount'>[]) {
  const cents = expenses.reduce((total, e) => total + Math.round(e.amount * 100), 0)
  return cents / 100
}

// Turns what was typed in the amount box into a number.
// Accepts both '45,50' (Brazilian keyboards) and '45.50'; returns null if it isn't a positive amount
export function parseAmount(text: string) {
  const amount = Number(text.trim().replace(',', '.'))
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null
}

export async function loadCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from('expense_categories').select('*').order('name')
  if (error) throw error
  return data
}

// A month's expenses ('YYYY-MM'), newest first
export async function loadMonthExpenses(petId: string, month: string): Promise<Expense[]> {
  const { from, to } = monthBounds(month)
  return loadExpensesBetween(petId, from, to)
}

// Expenses between two dates ('YYYY-MM-DD'), newest first
export async function loadExpensesBetween(petId: string, from: string, to: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select('*, expense_categories(name)')
    .eq('pet_id', petId)
    .gte('spent_on', from)
    .lte('spent_on', to)
    .order('spent_on', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return data
}

// Only the month's total (for the Today page), so it fetches just the amounts
export async function loadMonthTotal(petId: string, month: string) {
  const { from, to } = monthBounds(month)
  const { data, error } = await supabase
    .from('expenses')
    .select('amount')
    .eq('pet_id', petId)
    .gte('spent_on', from)
    .lte('spent_on', to)

  if (error) throw error
  return sumAmounts(data)
}

export async function createExpense(expense: TablesInsert<'expenses'>) {
  const { error } = await supabase.from('expenses').insert(expense)
  if (error) throw error
}

export async function updateExpense(id: string, fields: TablesUpdate<'expenses'>) {
  const { error } = await supabase.from('expenses').update(fields).eq('id', id)
  if (error) throw error
}

export async function deleteExpense(id: string) {
  const { error } = await supabase.from('expenses').delete().eq('id', id)
  if (error) throw error
}
