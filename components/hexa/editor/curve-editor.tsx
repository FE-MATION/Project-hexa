'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CURVE_LABELS, evaluateCurve, presetCurve } from '@/lib/hexa/easing'
import { formatTime } from '@/lib/hexa/animation'
import { runtime } from '@/lib/hexa/runtime'
import { useEditor, useSelectedObject } from '@/lib/hexa/store'
import type { Curve, CurveType } from '@/lib/hexa/types'
import { cn } from '@/lib/utils'
import { Btn, Modal, NumberField, SliderRow } from '../ui'

const W = 320
const H = 320
const M = 60 // margin allowing handles to overshoot outside 0..1
const Y_MIN = -0.75
const Y_MAX = 1.75
const PRESETS: Exclude<CurveType, 'bezier'>[] = ['linear', 'easeIn', 'easeOut', 'easeInOut']

const toX = (x: number) => M + x * W
const toY = (y: number) => M + (1 - y) * H
const fromX = (px: number) => Math.min(1, Math.max(0, (px - M) / W))
const fromY = (py: number) => Math.min(Y_MAX, Math.max(Y_MIN, 1 - (py - M) / H))
const r3 = (v: number) => Math.round(v * 1000) / 1000

function CurveGraph({ curve, onChange }: { curve: Curve; onChange: (c: Curve, final?: boolean) => void }) {
  const svg = useRef<SVGSVGElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const curveRef = useRef(curve)
  curveRef.current = curve

  // Live preview dot that loops along the eased curve.
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = ((now - start) / 1400) % 1.25
      const x = Math.min(1, p)
      const y = evaluateCurve(curveRef.current, x)
      dot.current?.setAttribute('cx', String(toX(x)))
      dot.current?.setAttribute('cy', String(toY(y)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const path = useMemo(() => {
    if (curve.type === 'linear') return `M${toX(0)} ${toY(0)} L${toX(1)} ${toY(1)}`
    return `M${toX(0)} ${toY(0)} C${toX(curve.x1)} ${toY(curve.y1)} ${toX(curve.x2)} ${toY(curve.y2)} ${toX(1)} ${toY(1)}`
  }, [curve])

  const startDrag = (handle: 1 | 2) => (e: React.PointerEvent<SVGCircleElement>) => {
    e.preventDefault()
    const el = svg.current
    if (!el) return
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    let raf = 0
    let pending: Curve | null = null
    const move = (ev: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      const sx = ((ev.clientX - rect.left) / rect.width) * (W + M * 2)
      const sy = ((ev.clientY - rect.top) / rect.height) * (H + M * 2)
      const c = curveRef.current
      pending =
        handle === 1
          ? { ...c, type: 'bezier', x1: r3(fromX(sx)), y1: r3(fromY(sy)) }
          : { ...c, type: 'bezier', x2: r3(fromX(sx)), y2: r3(fromY(sy)) }
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0
          if (pending) onChange(pending)
        })
    }
    const up = () => {
      cancelAnimationFrame(raf)
      if (pending) onChange(pending, true)
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }

  const handle = (n: 1 | 2) => {
    const hx = n === 1 ? curve.x1 : curve.x2
    const hy = n === 1 ? curve.y1 : curve.y2
    const ax = n === 1 ? 0 : 1
    const ay = n === 1 ? 0 : 1
    return (
      <g>
        <line x1={toX(ax)} y1={toY(ay)} x2={toX(hx)} y2={toY(hy)} stroke="var(--muted-foreground)" strokeWidth={1.5} />
        <circle cx={toX(hx)} cy={toY(hy)} r={22} fill="transparent" className="cursor-grab touch-none" onPointerDown={startDrag(n)} aria-label={`Curve handle ${n}`} />
        <circle cx={toX(hx)} cy={toY(hy)} r={8} fill="var(--background)" stroke="var(--primary)" strokeWidth={2.5} pointerEvents="none" />
      </g>
    )
  }

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${W + M * 2} ${H + M * 2}`}
      className="aspect-square w-full max-w-[440px] land:max-w-[58dvh] touch-none select-none rounded-lg bg-card"
      role="img"
      aria-label="Interpolation curve graph. Drag the two handles to shape the curve."
    >
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i} stroke="var(--border)" strokeWidth={1}>
          <line x1={toX(i / 10)} y1={toY(Y_MIN)} x2={toX(i / 10)} y2={toY(Y_MAX)} opacity={i % 5 ? 0.5 : 1} />
        </g>
      ))}
      {Array.from({ length: 11 }, (_, i) => {
        const y = Y_MIN + i * 0.25
        return <line key={i} x1={M - 40} y1={toY(y)} x2={M + W + 40} y2={toY(y)} stroke="var(--border)" opacity={y === 0 || y === 1 ? 1 : 0.5} />
      })}
      <rect x={toX(0)} y={toY(1)} width={W} height={H} fill="none" stroke="var(--accent)" strokeWidth={1.5} />
      <text x={toX(0) + 4} y={toY(1) - 6} fontSize={12} fill="var(--muted-foreground)">value 1</text>
      <text x={toX(0) + 4} y={toY(0) + 16} fontSize={12} fill="var(--muted-foreground)">0</text>
      <text x={toX(1) - 30} y={toY(0) + 16} fontSize={12} fill="var(--muted-foreground)">time</text>
      <path d={path} fill="none" stroke="var(--primary)" strokeWidth={3.5} strokeLinecap="round" />
      {curve.type !== 'linear' && (
        <>
          {handle(1)}
          {handle(2)}
        </>
      )}
      <circle cx={toX(0)} cy={toY(0)} r={5} fill="var(--foreground)" />
      <circle cx={toX(1)} cy={toY(1)} r={5} fill="var(--foreground)" />
      <circle ref={dot} r={6} fill="var(--foreground)" opacity={0.85} pointerEvents="none" />
    </svg>
  )
}

export function CurveEditor() {
  const open = useEditor((s) => s.curveEditorOpen)
  const obj = useSelectedObject()
  const fps = useEditor((s) => s.scene.fps)
  const [segIndex, setSegIndex] = useState(0)
  const close = () => useEditor.getState().setPanel({ curveEditorOpen: false })

  const keys = obj?.keyframes ?? []
  const segments = keys.length - 1
  const available = Boolean(obj) && segments >= 1

  useEffect(() => {
    if (open && !available) close()
  }, [open, available])

  const idx = Math.min(segIndex, Math.max(0, segments - 1))
  const key = keys[idx]
  const next = keys[idx + 1]

  if (!open || !available || !obj || !key || !next) return null

  const curve = key.curve
  const setCurve = (c: Curve, _final?: boolean) => useEditor.getState().setCurve(obj.id, key.id, c, `curve-${key.id}`)

  const overshoot = Math.max(0, curve.y2 - 1)
  const anticipation = Math.max(0, -curve.y1)

  return (
    <Modal open onClose={close} title={`Curve editor — ${obj.name}`} className="sm:max-w-4xl">
      <div className="flex flex-col gap-4 p-4 md:flex-row land:flex-row">
        <div className="flex min-w-0 flex-1 flex-col items-center gap-3">
          <div role="tablist" aria-label="Keyframe segments" className="flex w-full gap-1 overflow-x-auto pb-1 scrollbar-thin">
            {keys.slice(0, -1).map((k, i) => (
              <button
                key={k.id}
                type="button"
                role="tab"
                aria-selected={i === idx}
                onClick={() => {
                  setSegIndex(i)
                  runtime.setTime(k.time)
                }}
                className={cn(
                  'flex h-12 shrink-0 flex-col items-start justify-center rounded-md px-3 text-left text-xs transition-colors',
                  i === idx ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="font-semibold">
                  Key {i + 1} {'→'} {i + 2}
                </span>
                <span className="font-mono text-[10px] opacity-80">
                  {CURVE_LABELS[k.curve.type]} · {formatTime(k.time, fps)}
                </span>
              </button>
            ))}
          </div>
          <CurveGraph curve={curve} onChange={setCurve} />
        </div>

        <div className="flex w-full flex-col gap-1 md:w-72 land:w-64 land:shrink-0">
          <p className="pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Preset</p>
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={curve.type === p}
                onClick={() => setCurve(presetCurve(p))}
                className={cn(
                  'h-9 rounded-md bg-muted text-xs font-medium text-muted-foreground hover:text-foreground',
                  curve.type === p && 'bg-primary text-primary-foreground hover:text-primary-foreground',
                )}
              >
                {CURVE_LABELS[p]}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={curve.type === 'bezier'}
              onClick={() => setCurve({ ...curve, type: 'bezier' })}
              className={cn(
                'col-span-2 h-9 rounded-md bg-muted text-xs font-medium text-muted-foreground hover:text-foreground',
                curve.type === 'bezier' && 'bg-primary text-primary-foreground hover:text-primary-foreground',
              )}
            >
              Custom Bezier
            </button>
          </div>

          <p className="pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Handles</p>
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField label="X1" value={curve.x1} min={0} max={1} step={0.01} precision={3} onChange={(v) => setCurve({ ...curve, type: 'bezier', x1: v })} />
            <NumberField label="Y1" value={curve.y1} min={Y_MIN} max={Y_MAX} step={0.01} precision={3} onChange={(v) => setCurve({ ...curve, type: 'bezier', y1: v })} />
            <NumberField label="X2" value={curve.x2} min={0} max={1} step={0.01} precision={3} onChange={(v) => setCurve({ ...curve, type: 'bezier', x2: v })} />
            <NumberField label="Y2" value={curve.y2} min={Y_MIN} max={Y_MAX} step={0.01} precision={3} onChange={(v) => setCurve({ ...curve, type: 'bezier', y2: v })} />
          </div>

          <div className="-mx-3 pt-2">
            <SliderRow
              label="Overshoot"
              min={0}
              max={0.75}
              value={overshoot}
              onChange={(v) => setCurve({ ...curve, type: 'bezier', x2: curve.type === 'linear' ? 0.6 : curve.x2, y2: r3(1 + v) })}
            />
            <SliderRow
              label="Anticipation"
              min={0}
              max={0.75}
              value={anticipation}
              onChange={(v) => setCurve({ ...curve, type: 'bezier', x1: curve.type === 'linear' ? 0.4 : curve.x1, y1: r3(-v) })}
            />
          </div>

          <div className="flex flex-col gap-1.5 pt-3">
            <Btn onClick={() => useEditor.getState().setAllCurves(obj.id, curve)}>Apply to all segments</Btn>
            <Btn variant="ghost" onClick={() => { runtime.setTime(key.time); useEditor.getState().setPlaying(true) }}>
              Play from this segment
            </Btn>
          </div>
          <p className="pt-2 text-[11px] leading-relaxed text-muted-foreground">
            Each segment has its own curve. Pull handles above 1 or below 0 for overshoot and anticipation. Changes apply to playback immediately.
          </p>
        </div>
      </div>
    </Modal>
  )
}
