'use client'

import {
  Diamond,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  Spline,
  StepBack,
  StepForward,
  Trash2,
  ZoomIn,
  ZoomOut,
  CircleDot,
} from 'lucide-react'
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { formatTime, snapToFrame } from '@/lib/hexa/animation'
import { keyCurrentPose } from '@/lib/hexa/actions'
import { runtime } from '@/lib/hexa/runtime'
import { useEditor } from '@/lib/hexa/store'
import { cn } from '@/lib/utils'
import { IconButton, NumberField, Select } from '../ui'
import { ObjectIcon } from './icons'

const ROW_H = 34
const RULER_H = 30
const PAD = 14
const FPS_OPTIONS = [12, 24, 25, 30, 48, 50, 60].map((v) => ({ value: v, label: `${v} fps` }))

function drawRuler(canvas: HTMLCanvasElement, scrollLeft: number, width: number, pxPerSec: number, fps: number, duration: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(RULER_H * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(RULER_H * dpr)
    canvas.style.width = `${width}px`
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, RULER_H)
  const styles = getComputedStyle(canvas)
  const tick = styles.getPropertyValue('--muted-foreground').trim() || '#8695a7'
  const strong = styles.getPropertyValue('--foreground').trim() || '#e4e8ec'

  const startT = Math.max(0, (scrollLeft - PAD) / pxPerSec)
  const endT = Math.min(duration, (scrollLeft + width - PAD) / pxPerSec)
  const f0 = Math.floor(startT * fps)
  const f1 = Math.ceil(endT * fps)
  const frameSpacing = pxPerSec / fps
  const halfFrame = fps / 2
  const hasExactHalf = Number.isInteger(halfFrame)

  ctx.lineWidth = 1
  for (let f = f0; f <= f1; f++) {
    const x = Math.round(PAD + (f / fps) * pxPerSec - scrollLeft) + 0.5
    const isSecond = f % fps === 0
    const isHalf = !isSecond && hasExactHalf && f % fps === halfFrame
    if (!isSecond && !isHalf && frameSpacing < 1.5) continue
    const h = isSecond ? 16 : isHalf ? 10 : 5
    ctx.strokeStyle = isSecond ? strong : tick
    ctx.globalAlpha = isSecond ? 0.9 : isHalf ? 0.75 : 0.45
    ctx.beginPath()
    ctx.moveTo(x, RULER_H)
    ctx.lineTo(x, RULER_H - h)
    ctx.stroke()
  }
  if (!hasExactHalf) {
    // Odd FPS: half-second falls between frames; still mark it.
    ctx.strokeStyle = tick
    ctx.globalAlpha = 0.75
    for (let s = Math.floor(startT); s <= endT; s++) {
      const t = s + 0.5
      if (t > duration) break
      const x = Math.round(PAD + t * pxPerSec - scrollLeft) + 0.5
      ctx.beginPath()
      ctx.moveTo(x, RULER_H)
      ctx.lineTo(x, RULER_H - 10)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = strong
  ctx.font = '10px "Geist Mono", ui-monospace, monospace'
  const labelEvery = pxPerSec < 45 ? 2 : 1
  for (let s = Math.floor(startT); s <= Math.floor(endT); s++) {
    if (s % labelEvery) continue
    const x = PAD + s * pxPerSec - scrollLeft
    ctx.fillText(`${s}s`, x + 3, 10)
  }
}

const KeyDiamond = memo(function KeyDiamond({
  objId,
  keyId,
  time,
  selected,
  pxPerSec,
}: {
  objId: string
  keyId: string
  time: number
  selected: boolean
  pxPerSec: number
}) {
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    const s = useEditor.getState()
    s.selectKey(objId, keyId)
    const startX = e.clientX
    const startT = time
    let moved = false
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      if (!moved && Math.abs(dx) < 4) return
      moved = true
      const st = useEditor.getState()
      const t = Math.min(st.scene.duration, snapToFrame(startT + dx / st.pxPerSec, st.scene.fps))
      st.updateKeyframe(objId, keyId, { time: t }, `move-${keyId}`)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      if (!moved) runtime.setTime(time)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  return (
    <button
      type="button"
      aria-label={`Keyframe at ${time.toFixed(2)} seconds`}
      aria-pressed={selected}
      onPointerDown={onPointerDown}
      onKeyDown={(e) => {
        if (e.key === 'Delete' || e.key === 'Backspace') useEditor.getState().removeKeyframe(objId, keyId)
      }}
      className="absolute top-1/2 flex size-6 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
      style={{ left: PAD + time * pxPerSec }}
    >
      <span
        className={cn(
          'size-3 rotate-45 rounded-[2px] border transition-transform',
          selected ? 'scale-125 border-foreground bg-primary' : 'border-primary/70 bg-primary/70',
        )}
      />
    </button>
  )
})

const TrackRow = memo(function TrackRow({ id, pxPerSec, width }: { id: string; pxPerSec: number; width: number }) {
  const keys = useEditor(useShallow((s) => s.objects.find((o) => o.id === id)?.keyframes.map((k) => `${k.id}:${k.time}:${k.curve.type}`) ?? []))
  const selected = useEditor((s) => s.selectedId === id)
  const selectedKeyId = useEditor((s) => s.selectedKeyId)
  const parsed = keys.map((k) => {
    const [kid, t, curve] = k.split(':')
    return { id: kid, time: Number(t), curve }
  })
  return (
    <div
      className={cn('relative border-b border-border/60', selected && 'bg-primary/[0.06]')}
      style={{ height: ROW_H, width }}
      onPointerDown={() => useEditor.getState().select(id)}
    >
      {parsed.slice(0, -1).map((k, i) => (
        <div
          key={k.id}
          className={cn('absolute top-1/2 h-0.5 -translate-y-1/2', k.curve === 'linear' ? 'bg-muted-foreground/50' : 'bg-primary/40')}
          style={{ left: PAD + k.time * pxPerSec, width: (parsed[i + 1].time - k.time) * pxPerSec }}
        />
      ))}
      {parsed.map((k) => (
        <KeyDiamond key={k.id} objId={id} keyId={k.id} time={k.time} pxPerSec={pxPerSec} selected={selectedKeyId === k.id} />
      ))}
    </div>
  )
})

function TimeReadout() {
  const ref = useRef<HTMLSpanElement>(null)
  const fps = useEditor((s) => s.scene.fps)
  useEffect(
    () =>
      runtime.onTime((t) => {
        if (ref.current) ref.current.textContent = `${formatTime(t, fps)}  f${Math.round(t * fps)}`
      }),
    [fps],
  )
  return <span ref={ref} className="min-w-28 font-mono text-xs tabular-nums text-foreground" aria-live="off" />
}

function Transport() {
  const playing = useEditor((s) => s.playing)
  const loop = useEditor((s) => s.loop)
  const autoKey = useEditor((s) => s.autoKey)
  const fps = useEditor((s) => s.scene.fps)
  const duration = useEditor((s) => s.scene.duration)
  const selectedId = useEditor((s) => s.selectedId)
  const selectedKeyId = useEditor((s) => s.selectedKeyId)
  const canCurve = useEditor((s) => (s.objects.find((o) => o.id === s.selectedId)?.keyframes.length ?? 0) >= 2)
  const s = useEditor.getState
  const step = (frames: number) => {
    s().setPlaying(false)
    runtime.setTime(Math.min(duration, Math.max(0, snapToFrame(runtime.time + frames / fps, fps))))
  }

  return (
    <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-2 py-1 scrollbar-thin">
      <IconButton label="Go to start" onClick={() => { s().setPlaying(false); runtime.setTime(0) }}>
        <SkipBack className="size-4" />
      </IconButton>
      <IconButton label="Previous frame" onClick={() => step(-1)}>
        <StepBack className="size-4" />
      </IconButton>
      <IconButton label={playing ? 'Pause' : 'Play'} active={playing} onClick={() => s().setPlaying(!playing)} className="size-10">
        {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
      </IconButton>
      <IconButton label="Next frame" onClick={() => step(1)}>
        <StepForward className="size-4" />
      </IconButton>
      <IconButton label="Go to end" onClick={() => { s().setPlaying(false); runtime.setTime(duration) }}>
        <SkipForward className="size-4" />
      </IconButton>
      <IconButton label="Loop playback" active={loop} onClick={() => s().toggleLoop()}>
        <Repeat className="size-4" />
      </IconButton>
      <div className="mx-1 h-6 w-px shrink-0 bg-border" />
      <TimeReadout />
      <div className="mx-1 h-6 w-px shrink-0 bg-border" />
      <button
        type="button"
        disabled={!selectedId}
        onClick={() => selectedId && keyCurrentPose(selectedId)}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-35"
        aria-label="Add keyframe at playhead"
      >
        <Plus className="size-4" />
        <Diamond className="size-3" />
      </button>
      <IconButton
        label="Delete selected keyframe"
        disabled={!selectedKeyId}
        onClick={() => selectedId && selectedKeyId && s().removeKeyframe(selectedId, selectedKeyId)}
      >
        <Trash2 className="size-4" />
      </IconButton>
      <IconButton label="Auto keyframe when transforming" active={autoKey} onClick={() => s().toggleAutoKey()}>
        <CircleDot className="size-4" />
      </IconButton>
      <IconButton
        label={canCurve ? 'Open curve editor' : 'Curve editor (select an object with 2+ keyframes)'}
        disabled={!canCurve}
        onClick={() => s().setPanel({ curveEditorOpen: true })}
      >
        <Spline className="size-4" />
      </IconButton>
      <div className="mx-1 h-6 w-px shrink-0 bg-border" />
      <Select label="Frames per second" value={fps} onChange={(v) => s().updateScene({ fps: v })} options={FPS_OPTIONS} className="shrink-0" />
      <div className="w-24 shrink-0">
        <NumberField label="Len" value={duration} min={1} max={120} step={0.5} precision={1} onChange={(v) => s().updateScene({ duration: v }, 'duration')} />
      </div>
      <IconButton label="Zoom timeline out" onClick={() => s().setPxPerSec(s().pxPerSec / 1.3)}>
        <ZoomOut className="size-4" />
      </IconButton>
      <IconButton label="Zoom timeline in" onClick={() => s().setPxPerSec(s().pxPerSec * 1.3)}>
        <ZoomIn className="size-4" />
      </IconButton>
    </div>
  )
}

export function Timeline() {
  const ids = useEditor(useShallow((s) => s.objects.map((o) => o.id)))
  const names = useEditor(useShallow((s) => s.objects.map((o) => o.name)))
  const selectedId = useEditor((s) => s.selectedId)
  const pxPerSec = useEditor((s) => s.pxPerSec)
  const fps = useEditor((s) => s.scene.fps)
  const duration = useEditor((s) => s.scene.duration)
  const scroller = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLCanvasElement>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const layerCol = useRef<HTMLDivElement>(null)
  const [viewW, setViewW] = useState(300)
  const contentW = PAD * 2 + duration * pxPerSec

  const redraw = useCallback(() => {
    const el = scroller.current
    if (el && ruler.current) drawRuler(ruler.current, el.scrollLeft, el.clientWidth, pxPerSec, fps, duration)
  }, [pxPerSec, fps, duration])

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setViewW(el.clientWidth)
      redraw()
    })
    ro.observe(el)
    redraw()
    return () => ro.disconnect()
  }, [redraw])

  useEffect(
    () =>
      runtime.onTime((t) => {
        const x = PAD + t * pxPerSec
        if (playhead.current) playhead.current.style.transform = `translateX(${x}px)`
        const el = scroller.current
        if (el && runtime.playing && (x > el.scrollLeft + el.clientWidth - 24 || x < el.scrollLeft)) {
          el.scrollLeft = Math.max(0, x - 40)
        }
      }),
    [pxPerSec],
  )

  const scrubFrom = (e: React.PointerEvent<HTMLElement>) => {
    const el = scroller.current
    if (!el) return
    useEditor.getState().setPlaying(false)
    const toTime = (clientX: number) => {
      const rect = el.getBoundingClientRect()
      const x = clientX - rect.left + el.scrollLeft - PAD
      return Math.min(duration, snapToFrame(x / pxPerSec, fps))
    }
    runtime.setTime(toTime(e.clientX))
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => runtime.setTime(toTime(ev.clientX))
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      const s = useEditor.getState()
      s.setPxPerSec(s.pxPerSec * (e.deltaY < 0 ? 1.15 : 1 / 1.15))
    }
  }

  return (
    <section aria-label="Animation timeline" className="flex h-full flex-col bg-panel">
      <Transport />
      <div className="flex min-h-0 flex-1">
        <div className="flex w-28 shrink-0 flex-col border-r sm:w-40">
          <div className="flex shrink-0 items-center border-b px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground" style={{ height: RULER_H }}>
            Layers
          </div>
          <div ref={layerCol} className="min-h-0 flex-1 overflow-hidden">
            {ids.map((id, i) => {
              const obj = useEditor.getState().objects.find((o) => o.id === id)
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => useEditor.getState().select(id)}
                  className={cn(
                    'flex w-full items-center gap-1.5 border-b border-border/60 px-2 text-left text-xs',
                    selectedId === id ? 'bg-primary/15 text-foreground' : 'text-muted-foreground hover:bg-muted',
                  )}
                  style={{ height: ROW_H }}
                >
                  {obj && <ObjectIcon obj={obj} className="size-3.5 shrink-0" />}
                  <span className="truncate">{names[i]}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div
          ref={scroller}
          className="relative min-w-0 flex-1 overflow-auto overscroll-contain scrollbar-thin"
          onScroll={(e) => {
            redraw()
            if (layerCol.current) layerCol.current.scrollTop = e.currentTarget.scrollTop
          }}
          onWheel={onWheel}
        >
          <div className="relative" style={{ width: Math.max(contentW, viewW) }}>
            <div
              className="sticky top-0 z-10 cursor-pointer touch-none border-b bg-card"
              style={{ height: RULER_H }}
              onPointerDown={scrubFrom}
              role="slider"
              aria-label="Time ruler"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={0}
              tabIndex={0}
              onKeyDown={(e) => {
                const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
                if (dir) runtime.setTime(Math.min(duration, Math.max(0, snapToFrame(runtime.time + dir / fps, fps))))
              }}
            >
              <canvas ref={ruler} className="sticky left-0 block" style={{ height: RULER_H }} aria-hidden="true" />
              <div className="pointer-events-none absolute top-0 bottom-0 bg-muted-foreground/10" style={{ left: PAD + duration * pxPerSec, right: 0 }} />
            </div>
            {ids.map((id) => (
              <TrackRow key={id} id={id} pxPerSec={pxPerSec} width={Math.max(contentW, viewW)} />
            ))}
            <div style={{ height: ROW_H * 2 }} onPointerDown={scrubFrom} className="touch-none" />
            <div ref={playhead} className="pointer-events-none absolute top-0 bottom-0 left-0 z-20 w-0">
              <div className="absolute top-0 bottom-0 -left-px w-0.5 bg-primary" />
              <div className="absolute top-0 -left-1.5 h-3 w-3 rounded-b-sm bg-primary" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
