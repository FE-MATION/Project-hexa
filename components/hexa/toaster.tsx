'use client'

import { create } from 'zustand'
import { cn } from '@/lib/utils'

interface Toast {
  id: number
  message: string
  tone: 'info' | 'error'
}

const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }))
let counter = 0

export function toast(message: string, tone: Toast['tone'] = 'info') {
  const id = ++counter
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone }] }))
  setTimeout(() => useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 2800)
}

export function Toaster() {
  const toasts = useToasts((s) => s.toasts)
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'rounded-md border bg-card px-3 py-2 text-xs font-medium shadow-lg',
            t.tone === 'error' && 'border-destructive/50 text-destructive',
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  )
}
