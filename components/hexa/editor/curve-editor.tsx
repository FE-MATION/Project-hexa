'use client'

import { Check, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { evaluateCurve, presetCurve } from '@/lib/hexa/easing'
import { runtime } from '@/lib/hexa/runtime'
import { useEditor, useSelectedObject } from '@/lib/hexa/store'
import type { Curve, Keyframe } from '@/lib/hexa/types'
import { cn } from '@/lib/utils'
import { toast } from '../toaster'
import { IconButton } from '../ui'

const Y_MIN = -0.5
const Y_MAX = 1.5
const PAD = 14

const bezier = (x1: number, y1: number, x2: number, y2: number): Curve => ({ type: 'bezier', x1, y1, x2, y2 })

const PRESETS: { label: string; curve: Curve }[] = [
  { label: 'Linear', curve: presetCurve('linear') },
  { label: 'Smooth', curve: presetCurve('easeInOut') },
  { label: 'Ease In', curve: presetCurve('easeIn') },
  { label: 'Ease Out', curve: presetCurve('easeOut') },
  { label: 'Overshoot', curve: bezier(0.34, 1.45, 0.64, 1) },
  { label: 'Anticipate', curve: bezier(0.36, 0, 0.66, -0.45) },
  { label: 'Bounce back', curve: bezier(0.68, -0.45, 0.32, 1.45) },
]

const same = (a: Curve, b: Curve) =>
  a.type === 'linear' || b.type === 'linear'
    ? a.type === b.type
    : Math.abs(a.x1 - b.x1) + Math.abs(a.y1 - b.y1) + Math.abs(a.x2 - b.x2) + Math.abs(a.y2 - b.y2) < 0.005

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const r3 = (v: number) => Math.round(v * 1000) / 1000

/** A linear segment still shows two handles, a third of the way along, so it can be bent by dragging. */
const handles = (c: Curve): Curve => (c.type === 'linear' ? { ...c, x1: 1 / 3, y1: 1 / 3, x2: 2 / 3, y2: 2 / 3 } : c)

/**
 * The graph is drawn in screen pixels. Dragging anywhere moves the nearest handle by the
 * same distance as the finger, so the finger never has to cover the handle. The project is
 * only updated on release, which keeps dragging light on slow phones.
 */
function CurveGraph({ curve, start, end, onCommit }: { curve: Curve; start: number; end: number; onCommit: (c: Curve) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const line = useRef<SVGLineElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [draft, setDraft] = useState<Curve | null>(null)
  const shown = draft ?? curve

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return () => ro.disconnect()
  }, [])

  const w = Math.max(1, size.w - PAD * 2)
  const h = Math.max(1, size.h - PAD * 2)
  const X = (x: number) => PAD + x * w
  const Y = (y: number) => PAD + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * h

  // Playhead on the graph. Written straight to the DOM so playback renders nothing in React.
  useLayoutEffect(
    () =>
      runtime.onTime((t) => {
        const inside = t >= start - 1e-3 && t <= end + 1e-3
        const x = clamp((t - start) / (end - start || 1), 0, 1)
        const px = String(X(x))
        line.current?.setAttribute('x1', px)
        line.current?.setAttribute('x2', px)
        line.current?.setAttribute('visibility', inside ? 'visible' : 'hidden')
        dot.current?.setAttribute('cx', px)
        dot.current?.setAttribute('cy', String(Y(evaluateCurve(shown, x))))
        dot.current?.setAttribute('visibility', inside ? 'visible' : 'hidden')
      }),
    [start, end, shown, size],
  )

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const el = e.currentTarget
    const rect = el.getBoundingClientRect()
    const base = handles(curve)
    const at = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    const d1 = Math.hypot(X(base.x1) - at.x, Y(base.y1) - at.y)
    const d2 = Math.hypot(X(base.x2) - at.x, Y(base.y2) - at.y)
    const first = d1 === d2 ? at.x < size.w / 2 : d1 < d2
    const origin = { x: e.clientX, y: e.clientY }
    let next: Curve | null = null
    let raf = 0
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - origin.x
      const dy = ev.clientY - origin.y
      if (!next && Math.hypot(dx, dy) < 4) return
      const x = r3(clamp((first ? base.x1 : base.x2) + dx / w, 0, 1))
      const y = r3(clamp((first ? base.y1 : base.y2) - (dy / h) * (Y_MAX - Y_MIN), Y_MIN, Y_MAX))
      next = first ? { ...base, type: 'bezier', x1: x, y1: y } : { ...base, type: 'bezier', x2: x, y2: y }
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0
          setDraft(next)
        })
    }
    const up = () => {
      cancelAnimationFrame(raf)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      setDraft(null)
      if (next) onCommit(next)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  const c = handles(shown)
  const path = `M${X(0)} ${Y(0)} C${X(c.x1)} ${Y(c.y1)} ${X(c.x2)} ${Y(c.y2)} ${X(1)} ${Y(1)}`

  return (
    <div
      ref={box}
      role="img"
      aria-label="Speed curve. Drag to bend it."
      onPointerDown={onPointerDown}
      className="relative mx-auto min-h-0 w-full max-w-xl flex-1 cursor-grab touch-none select-none overflow-hidden rounded-lg bg-card"
    >
      {size.w > 0 && (
        <svg width={size.w} height={size.h} className="absolute inset-0">
          {[0.25, 0.5, 0.75].map((v) => (
            <g key={v} stroke="var(--border)" opacity={0.6}>
              <line x1={X(v)} y1={Y(1)} x2={X(v)} y2={Y(0)} />
              <line x1={X(0)} y1={Y(v)} x2={X(1)} y2={Y(v)} />
            </g>
          ))}
          <rect x={X(0)} y={Y(1)} width={w} height={Y(0) - Y(1)} fill="none" stroke="var(--accent)" />
          <text x={X(0) + 4} y={Y(1) - 5} fontSize={11} fill="var(--muted-foreground)">end</text>
          <text x={X(0) + 4} y={Y(0) + 14} fontSize={11} fill="var(--muted-foreground)">start</text>
          <line ref={line} y1={0} y2={size.h} stroke="var(--foreground)" strokeWidth={1.5} opacity={0.7} />
          <path d={path} fill="none" stroke="var(--primary)" strokeWidth={3} strokeLinecap="round" />
          {([[0, c.x1, c.y1], [1, c.x2, c.y2]] as const).map(([anchor, x, y]) => (
            <g key={anchor}>
              <line x1={X(anchor)} y1={Y(anchor)} x2={X(x)} y2={Y(y)} stroke="var(--muted-foreground)" strokeWidth={1.5} />
              <circle cx={X(x)} cy={Y(y)} r={10} fill="var(--background)" stroke="var(--primary)" strokeWidth={3} />
            </g>
          ))}
          <circle ref={dot} r={6} fill="var(--foreground)" />
        </svg>
      )}
    </div>
  )
}

const PresetIcon = memo(function PresetIcon({ curve }: { curve: Curve }) {
  const c = handles(curve)
  const y = (v: number) => 17 - v * 12
  return (
    <svg viewBox="0 0 28 22" className="h-5 w-7" aria-hidden="true">
      <path d={`M2 ${y(0)} C${2 + c.x1 * 24} ${y(c.y1)} ${2 + c.x2 * 24} ${y(c.y2)} 26 ${y(1)}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
    </svg>
  )
})

/** Index of the keyframe segment that contains a time. */
function segmentAt(keys: Keyframe[], t: number) {
  let i = 0
  while (i < keys.length - 2 && t >= keys[i + 1].time - 1e-3) i++
  return i
}

/** Takes the timeline's place, so the 3D view stays visible while shaping and playing a curve. */
export function CurveEditor() {
  const obj = useSelectedObject()
  const playing = useEditor((s) => s.playing)
  const keys = obj?.keyframes ?? []
  const available = keys.length >= 2
  const [wholeAnimation, setWholeAnimation] = useState(false)
  const [segIndex, setSegIndex] = useState(() => segmentAt(keys, runtime.time))
  const idx = clamp(segIndex, 0, Math.max(0, keys.length - 2))
  const key = keys[idx]
  const next = keys[idx + 1]
  const close = () => useEditor.getState().setPanel({ curveEditorOpen: false })

  useEffect(() => {
    if (!available) close()
  }, [available])

  // Play repeats just this segment, unless the whole animation was asked for.
  useEffect(() => {
    if (wholeAnimation || !key || !next) return
    runtime.range = { start: key.time, end: next.time }
    return () => {
      runtime.range = null
    }
  }, [wholeAnimation, key?.time, next?.time])

  // While the whole animation plays, the graph follows the playhead from segment to segment.
  useEffect(() => {
    if (!wholeAnimation) return
    return runtime.onTime((t) => {
      if (runtime.playing) setSegIndex(segmentAt(keys, t))
    })
  }, [wholeAnimation, obj])

  useEffect(() => () => useEditor.getState().setPlaying(false), [])

  if (!obj || !key || !next) return null

  const go = (i: number) => {
    setSegIndex(i)
    runtime.setTime(keys[i].time)
  }
  const toggleScope = () => setWholeAnimation((v) => !v)
  const commit = (curve: Curve) => useEditor.getState().setCurve(obj.id, key.id, curve)

  return (
    <section aria-label="Speed curve editor" className="flex h-full min-h-0 flex-col gap-1.5 bg-panel p-1.5">
      <div className="flex shrink-0 items-center gap-1">
        <IconButton label="Done" onClick={close}>
          <Check className="size-5" />
        </IconButton>
        <IconButton label="Previous segment" disabled={idx === 0} onClick={() => go(idx - 1)}>
          <ChevronLeft className="size-4" />
        </IconButton>
        <div className="min-w-0 flex-1 text-center leading-tight">
          <p className="truncate text-xs font-semibold">{obj.name}</p>
          <p className="text-[10px] text-muted-foreground">
            Key {idx + 1} to {idx + 2}
          </p>
        </div>
        <IconButton label="Next segment" disabled={idx >= keys.length - 2} onClick={() => go(idx + 1)}>
          <ChevronRight className="size-4" />
        </IconButton>
        <button type="button" onClick={toggleScope} aria-label="Playback range" className="h-8 shrink-0 rounded-md bg-muted px-2 text-[10px] font-medium text-muted-foreground">
          {wholeAnimation ? 'All' : 'This part'}
        </button>
        <IconButton label={playing ? 'Pause' : 'Play'} onClick={() => useEditor.getState().setPlaying(!playing)} className="size-10 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground">
          {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        </IconButton>
      </div>

      <CurveGraph key={key.id} curve={key.curve} start={key.time} end={next.time} onCommit={commit} />

      <div className="flex shrink-0 gap-1">
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={same(key.curve, p.curve)}
              onClick={() => commit({ ...p.curve })}
              className={cn('flex h-11 shrink-0 flex-col items-center justify-center rounded-md px-2 text-[10px] font-medium', same(key.curve, p.curve) ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}
            >
              <PresetIcon curve={p.curve} />
              {p.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            useEditor.getState().setAllCurves(obj.id, key.curve)
            toast('Curve applied to all segments')
          }}
          className="h-11 shrink-0 rounded-md border px-2 text-[10px] font-medium"
        >
          Apply to all
        </button>
      </div>
    </section>
  )
}
