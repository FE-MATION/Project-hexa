'use client'

import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function IconButton({
  label,
  active,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active === undefined ? undefined : active}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2',
        active && 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function Btn({
  variant = 'secondary',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2',
        variant === 'primary' && 'bg-primary text-primary-foreground hover:bg-primary/90',
        variant === 'secondary' && 'bg-secondary text-secondary-foreground hover:bg-accent',
        variant === 'ghost' && 'text-muted-foreground hover:bg-accent hover:text-foreground',
        variant === 'danger' && 'bg-destructive/15 text-destructive hover:bg-destructive/25',
        className,
      )}
      {...props}
    />
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-1.5">
      <h3 className="text-xs font-semibold text-foreground">{children}</h3>
      {action}
    </div>
  )
}

/** Numeric field that edits locally and commits valid numbers; supports drag-to-scrub on its label. */
export function NumberField({
  label,
  value,
  onChange,
  step = 0.1,
  min,
  max,
  precision = 2,
  accent,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  precision?: number
  accent?: string
}) {
  const id = useId()
  const [text, setText] = useState(() => value.toFixed(precision))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(Number(value.toFixed(precision)).toString())
  }, [value, precision])

  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v))

  const onScrubStart = (e: React.PointerEvent<HTMLLabelElement>) => {
    if (e.button !== 0) return
    const startX = e.clientX
    const start = value
    let moved = false
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      if (Math.abs(dx) > 3) moved = true
      if (moved) onChange(clamp(Number((start + dx * step * 0.25).toFixed(precision))))
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  return (
    <div className="flex h-8 min-w-0 items-center overflow-hidden rounded-md bg-muted focus-within:ring-1 focus-within:ring-ring">
      <label
        htmlFor={id}
        onPointerDown={onScrubStart}
        className="flex h-full cursor-ew-resize touch-none select-none items-center px-2 text-[11px] font-semibold"
        style={accent ? { color: accent } : undefined}
      >
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={text}
        onFocus={(e) => {
          focused.current = true
          e.currentTarget.select()
        }}
        onBlur={() => {
          focused.current = false
          setText(Number(value.toFixed(precision)).toString())
        }}
        onChange={(e) => {
          setText(e.target.value)
          const v = Number.parseFloat(e.target.value)
          if (Number.isFinite(v)) onChange(clamp(v))
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="h-full w-full min-w-0 bg-transparent pr-2 font-mono text-xs text-foreground outline-none"
      />
    </div>
  )
}

export function Vec3Field({
  label,
  value,
  onChange,
  step,
  precision,
}: {
  label: string
  value: [number, number, number]
  onChange: (v: [number, number, number]) => void
  step?: number
  precision?: number
}) {
  const axes = [
    { k: 'X', c: 'var(--axis-x)' },
    { k: 'Y', c: 'var(--axis-y)' },
    { k: 'Z', c: 'var(--axis-z)' },
  ]
  return (
    <fieldset className="flex flex-col gap-1.5 px-3 py-1">
      <legend className="mb-1.5 text-xs text-muted-foreground">{label}</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {axes.map((a, i) => (
          <NumberField
            key={a.k}
            label={a.k}
            accent={a.c}
            value={value[i]}
            step={step}
            precision={precision}
            onChange={(v) => {
              const next = [...value] as [number, number, number]
              next[i] = v
              onChange(next)
            }}
          />
        ))}
      </div>
    </fieldset>
  )
}

export function Row({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3 px-3 py-1">
      <label htmlFor={htmlFor} className="text-xs text-muted-foreground">
        {label}
      </label>
      <div className="flex min-w-0 items-center justify-end gap-2">{children}</div>
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-2',
        checked ? 'bg-primary' : 'bg-accent',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 left-0 size-4 rounded-full bg-foreground transition-transform',
          checked ? 'translate-x-4.5 bg-primary-foreground' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

export function SliderRow({
  label,
  value,
  onChange,
  min,
  max,
  step = 0.01,
  format = (v) => v.toFixed(2),
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  format?: (v: number) => string
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1 px-3 py-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-xs text-muted-foreground">
          {label}
        </label>
        <span className="font-mono text-[11px] text-foreground">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-5 w-full cursor-pointer"
      />
    </div>
  )
}

export function ColorField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="flex h-8 items-center gap-2 rounded-md bg-muted pr-2 pl-1">
      <input
        type="color"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
      />
      <span className="font-mono text-[11px] uppercase">{value}</span>
    </label>
  )
}

export function Select<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  label: string
  className?: string
}) {
  return (
    <select
      aria-label={label}
      value={String(value)}
      onChange={(e) => {
        const opt = options.find((o) => String(o.value) === e.target.value)
        if (opt) onChange(opt.value)
      }}
      className={cn(
        'h-8 rounded-md bg-muted px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring',
        className,
      )}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  label: string
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex rounded-md bg-muted p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 flex-1 rounded px-2 text-xs font-medium transition-colors',
            value === o.value ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  className?: string
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 backdrop-blur-sm sm:items-center sm:p-4 land:items-center land:p-2">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-panel shadow-2xl outline-none sm:max-w-lg sm:rounded-2xl land:max-h-[96dvh] land:rounded-2xl',
          className,
        )}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b px-4">
          <h2 className="text-sm font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{children}</div>
        {footer && <div className="flex shrink-0 items-center justify-end gap-2 border-t px-4 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono">{Math.round(value * 100)}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(value * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  )
}

export function HexaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="var(--primary)" />
      <path d="M16 2 28 9l-12 7L4 9z" fill="#d6f27a" />
      <path d="M16 16v14L4 23V9z" fill="#7fa21f" />
    </svg>
  )
}
