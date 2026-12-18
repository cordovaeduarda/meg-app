import { House, NotebookPen, Pill, Settings, Stethoscope, Wallet } from 'lucide-react'

// One list drives both the desktop sidebar and the mobile tab bar
export const navItems = [
  { to: '/', label: 'Today', icon: House },
  { to: '/meds', label: 'Meds', icon: Pill },
  { to: '/log', label: 'Log', icon: NotebookPen },
  { to: '/health', label: 'Health', icon: Stethoscope },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/settings', label: 'Settings', icon: Settings },
]
