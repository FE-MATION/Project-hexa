'use client'

import {
  ChevronFirst, ClipboardPaste, Copy, CopyPlus, Diamond, Pause, Play, Repeat, SkipBack, SkipForward, SlidersHorizontal, Spline, ZoomIn, ZoomOut,
  type LucideIcon,
} from 'lucide-react'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { formatTime, snapToFrame } from '@/lib/hexa/animation'
import { keyCurrentPose } from '@/lib/hexa/actions'
import { copyKeys, pasteKeys, useKeyClipboard } from '@/lib/hexa/clipboard'
import { runtime } from '@/lib/hexa/runtime'
import { useEditor, useSelectedObject } from '@/lib/hexa/store'
import { cn } from '@/lib/utils'
import { toast } from '../toaster'
import { IconButton, NumberField, Select } from '../ui'
import { ObjectIcon } from './icons'

const ROW_H = 40
const RULER_H = 24
const FPS_OPTIONS = [12, 24, 25, 30, 48, 50, 60].map((v) => ({ value: v, label: `${v} fps` }))

const KeyDiamond = memo(function KeyDiamond({ objId, keyId, time, selected, left }: { objId: string; keyId: string; time: number; selected: boolean; left: number }) {
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    useEditor.getState().selectKey(objId, keyId)
    const startX = e.clientX
    let moved = false
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      if (!moved && Math.abs(dx) < 6) return
      moved = true
      const st = useEditor.getState()
      const t = Math.min(st.scene.duration, snapToFrame(time + dx / st.pxPerSec, st.scene.fps))
      st.updateKeyframe(objId, keyId, { time: t }, `move-${keyId}`)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      if (!moved) {
        useEditor.getState().setPlaying(false)
        runtime.setTime(time)
      }
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  return (
    <button
      type="button"
      data-key
      aria-label={`Keyframe at ${time.toFixed(2)} seconds`}
      aria-pressed={selected}
      onPointerDown={onPointerDown}
      onKeyDown={(e) => {
        if (e.key === 'Delete' || e.key === 'Backspace') useEditor.getState().removeKeyframe(objId, keyId)
      }}
      className="absolute top-1/2 z-10 flex size-8 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
      style={{ left }}
    >
      <span className={cn('size-3 rotate-45 rounded-[2px] border-2', selected ? 'scale-125 border-foreground bg-primary' : 'border-background bg-primary')} />
    </button>
  )
})

/** One object = one layer bar with its keyframes on it. */
const Layer = memo(function Layer({ id, pad, pxPerSec, duration }: { id: string; pad: number; pxPerSec: number; duration: number }) {
  const obj = useEditor((s) => s.objects.find((o) => o.id === id))
  const selected = useEditor((s) => s.selectedId === id)
  const selectedKeyId = useEditor((s) => s.selectedKeyId)
  if (!obj) return null
  return (
    <div className="relative" style={{ height: ROW_H }}>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => useEditor.getState().select(id)}
        className={cn('absolute inset-y-1 rounded-md border text-left text-xs', selected ? 'border-primary bg-primary/20 text-foreground' : 'border-transparent bg-secondary text-muted-foreground')}
        style={{ left: pad, width: duration * pxPerSec }}
      >
        {/* Stays in view while the bar scrolls underneath. */}
        <span className="sticky left-2 ml-2 inline-flex max-w-40 items-center gap-1.5 align-middle">
          <ObjectIcon obj={obj} className="size-3.5 shrink-0" />
          <span className="truncate">{obj.name}</span>
        </span>
      </button>
      {obj.keyframes.map((k) => (
        <KeyDiamond key={k.id} objId={id} keyId={k.id} time={k.time} left={pad + k.time * pxPerSec} selected={selectedKeyId === k.id} />
      ))}
    </div>
  )
})

/** The playhead stays in the middle; scrolling the layers is how you move through time. */
function Tracks() {
  const ids = useEditor(useShallow((s) => s.objects.map((o) => o.id)))
  const pxPerSec = useEditor((s) => s.pxPerSec)
  const fps = useEditor((s) => s.scene.fps)
  const duration = useEditor((s) => s.scene.duration)
  const scroller = useRef<HTMLDivElement>(null)
  /** Scroll position we set ourselves, so its scroll event is not read as the user scrubbing. */
  const expected = useRef(0)
  const scrubbing = useRef(false)
  const [width, setWidth] = useState(300)
  const pad = width / 2

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(
    () =>
      runtime.onTime((t) => {
        const el = scroller.current
        if (!el || scrubbing.current) return
        el.scrollLeft = t * pxPerSec
        expected.current = el.scrollLeft
      }),
    [pxPerSec, width, duration],
  )

  // Pinch to zoom the time scale.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let last = 0
    const spread = (e: TouchEvent) => Math.abs(e.touches[0].clientX - e.touches[1].clientX)
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2) return
      const d = spread(e)
      if (last > 20 && d > 20) {
        const s = useEditor.getState()
        s.setPxPerSec(s.pxPerSec * (d / last))
      }
      last = d
    }
    const reset = () => (last = 0)
    el.addEventListener('touchmove', move, { passive: true })
    el.addEventListener('touchend', reset)
    el.addEventListener('touchcancel', reset)
    return () => {
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', reset)
      el.removeEventListener('touchcancel', reset)
    }
  }, [])

  const onScroll = () => {
    const el = scroller.current
    if (!el || Math.abs(el.scrollLeft - expected.current) < 1.5) return
    expected.current = el.scrollLeft
    if (runtime.playing) useEditor.getState().setPlaying(false)
    scrubbing.current = true
    runtime.setTime(Math.min(duration, snapToFrame(el.scrollLeft / pxPerSec, fps)))
    scrubbing.current = false
  }

  // Touch scrolls natively; a mouse needs drag-to-scrub.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (runtime.playing) useEditor.getState().setPlaying(false)
    const el = scroller.current
    if (!el || e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('[data-key]')) return
    const startX = e.clientX
    const start = el.scrollLeft
    const move = (ev: PointerEvent) => {
      el.scrollLeft = start - (ev.clientX - startX)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const step = pxPerSec < 45 ? 5 : 1
  const seconds = Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step)

  return (
    <div className="relative min-h-0 min-w-0 select-none">
      <div
        ref={scroller}
        aria-label="Timeline layers"
        className="h-full cursor-grab touch-pan-x touch-pan-y overflow-auto overscroll-contain [scrollbar-width:none]"
        onScroll={onScroll}
        onPointerDown={onPointerDown}
        onWheel={(e) => {
          if (!e.ctrlKey && !e.metaKey) return
          const s = useEditor.getState()
          s.setPxPerSec(s.pxPerSec * (e.deltaY < 0 ? 1.15 : 1 / 1.15))
        }}
      >
        <div className="relative pb-2" style={{ width: width + duration * pxPerSec }}>
          <div className="sticky top-0 z-20 border-b bg-panel font-mono text-[10px] text-muted-foreground" style={{ height: RULER_H }}>
            {seconds.map((t) => (
              <span key={t} className="absolute bottom-0 border-l border-muted-foreground/60 pl-1 leading-4" style={{ left: pad + t * pxPerSec }}>
                {t}s
              </span>
            ))}
          </div>
          {ids.map((id) => (
            <Layer key={id} id={id} pad={pad} pxPerSec={pxPerSec} duration={duration} />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 z-30 w-0">
        <div className="absolute inset-y-0 -left-px w-0.5 bg-foreground" />
        <div className="absolute top-0 -left-[5px] size-0 border-x-[5px] border-t-8 border-x-transparent border-t-foreground" />
      </div>
    </div>
  )
}

function TimeReadout() {
  const ref = useRef<HTMLSpanElement>(null)
  const fps = useEditor((s) => s.scene.fps)
  const duration = useEditor((s) => s.scene.duration)
  useEffect(
    () =>
      runtime.onTime((t) => {
        if (ref.current) ref.current.textContent = formatTime(t, fps)
      }),
    [fps],
  )
  return (
    <div className="flex min-w-0 flex-col font-mono leading-tight tabular-nums">
      <span ref={ref} className="text-xs text-foreground" />
      <span className="text-[10px] text-muted-foreground">{formatTime(duration, fps)}</span>
    </div>
  )
}

/** Jumps to the previous or next keyframe of the selected layer (or of any layer). */
function jump(direction: -1 | 1) {
  const s = useEditor.getState()
  s.setPlaying(false)
  const selected = s.objects.find((o) => o.id === s.selectedId)
  const source = selected?.keyframes.length ? [selected] : s.objects
  const times = source.flatMap((o) => o.keyframes.map((k) => k.time)).sort((a, b) => a - b)
  const half = 0.5 / s.scene.fps
  const next = direction > 0 ? times.find((t) => t > runtime.time + half) : times.findLast((t) => t < runtime.time - half)
  runtime.setTime(next ?? (direction > 0 ? s.scene.duration : 0))
}

function Transport({ options, onOptions }: { options: boolean; onOptions: () => void }) {
  const playing = useEditor((s) => s.playing)
  const loop = useEditor((s) => s.loop)
  const s = useEditor.getState
  return (
    <div className="grid h-12 grid-cols-[1fr_auto_1fr] items-center gap-1 px-2 land:h-11 land:gap-2">
      <TimeReadout />
      <div className="flex items-center gap-0.5">
        <IconButton label="Go to start" onClick={() => { s().setPlaying(false); runtime.setTime(0) }}>
          <ChevronFirst className="size-4" />
        </IconButton>
        <IconButton label="Previous keyframe" onClick={() => jump(-1)}>
          <SkipBack className="size-4" />
        </IconButton>
        <IconButton label={playing ? 'Pause' : 'Play'} onClick={() => s().setPlaying(!playing)} className="size-10 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground">
          {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        </IconButton>
        <IconButton label="Next keyframe" onClick={() => jump(1)}>
          <SkipForward className="size-4" />
        </IconButton>
        <IconButton label="Loop playback" aria-pressed={loop} onClick={() => s().toggleLoop()} className={cn(loop && 'text-primary')}>
          <Repeat className="size-4" />
        </IconButton>
      </div>
      <div className="flex justify-end">
        <IconButton label="Timeline options" active={options} onClick={onOptions}>
          <SlidersHorizontal className="size-4" />
        </IconButton>
      </div>
    </div>
  )
}

function Options() {
  const fps = useEditor((s) => s.scene.fps)
  const duration = useEditor((s) => s.scene.duration)
  const autoKey = useEditor((s) => s.autoKey)
  const s = useEditor.getState
  return (
    <div className="absolute inset-x-0 top-0 z-40 flex flex-wrap items-center gap-2 border-b bg-card px-2 py-2 shadow-lg">
      <div className="w-32">
        <NumberField label="Seconds" value={duration} min={1} max={120} step={0.5} precision={1} onChange={(v) => s().updateScene({ duration: v }, 'duration')} />
      </div>
      <Select label="Frames per second" value={fps} onChange={(v) => s().updateScene({ fps: v })} options={FPS_OPTIONS} />
      <button type="button" aria-pressed={autoKey} onClick={() => s().toggleAutoKey()} className={cn('h-8 rounded-md px-2.5 text-xs font-medium', autoKey ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
        Auto keyframe
      </button>
      <IconButton label="Zoom timeline out" onClick={() => s().setPxPerSec(s().pxPerSec / 1.3)}>
        <ZoomOut className="size-4" />
      </IconButton>
      <IconButton label="Zoom timeline in" onClick={() => s().setPxPerSec(s().pxPerSec * 1.3)}>
        <ZoomIn className="size-4" />
      </IconButton>
    </div>
  )
}

function Action({ label, icon: Icon, disabled, active, onClick }: { label: string; icon: LucideIcon; disabled?: boolean; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn('flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg whitespace-nowrap text-[10px] font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-30 land:h-11 land:w-14 land:flex-none', active && 'text-primary')}
    >
      <Icon className={cn('size-5', active && 'fill-primary/30')} />
      {label}
    </button>
  )
}

/** The keyframe under the playhead for the selected object, if any. */
function useKeyAtPlayhead() {
  const obj = useSelectedObject()
  const fps = useEditor((s) => s.scene.fps)
  const [keyId, setKeyId] = useState<string | null>(null)
  useEffect(
    () => runtime.onTime((t) => setKeyId(obj?.keyframes.find((k) => Math.abs(k.time - t) < 0.5 / fps)?.id ?? null)),
    [obj, fps],
  )
  return { obj, key: obj?.keyframes.find((k) => k.id === keyId) }
}

function Actions() {
  const { obj, key } = useKeyAtPlayhead()
  const hasClip = useKeyClipboard((s) => Boolean(s.clip))
  const s = useEditor.getState

  const toggle = () => {
    if (!obj) return
    s().setPlaying(false)
    if (key) s().removeKeyframe(obj.id, key.id)
    else keyCurrentPose(obj.id)
  }
  const paste = () => {
    if (!obj) return
    s().setPlaying(false)
    const { pasted, skipped } = pasteKeys(obj, snapToFrame(runtime.time, s().scene.fps))
    if (skipped) toast(`${pasted} pasted, ${skipped} did not fit before the end`, 'error')
    else toast(`${pasted} keyframe${pasted === 1 ? '' : 's'} pasted`)
  }

  return (
    <div role="toolbar" aria-label="Keyframe actions" className="flex items-center gap-0.5 border-t px-1 py-1 land:border-t-0 land:py-0">
      <Action label={key ? 'Remove key' : 'Add key'} icon={Diamond} active={Boolean(key)} disabled={!obj} onClick={toggle} />
      <Action label="Copy key" icon={Copy} disabled={!key} onClick={() => { copyKeys(obj!, [key!]); toast('Keyframe copied') }} />
      <Action label="Copy all" icon={CopyPlus} disabled={!obj?.keyframes.length} onClick={() => { copyKeys(obj!, obj!.keyframes); toast(`${obj!.keyframes.length} keyframes copied`) }} />
      <Action label="Paste" icon={ClipboardPaste} disabled={!obj || !hasClip} onClick={paste} />
      <Action label="Easing" icon={Spline} disabled={(obj?.keyframes.length ?? 0) < 2} onClick={() => s().setPanel({ curveEditorOpen: true })} />
    </div>
  )
}

export function Timeline() {
  const [options, setOptions] = useState(false)
  const hasSelection = useEditor((s) => Boolean(s.selectedId))
  return (
    // Upright: controls, layers, actions. Sideways: actions move up beside the controls.
    <section aria-label="Animation timeline" className="grid h-full grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] bg-panel land:grid-cols-[minmax(0,1fr)_auto] land:grid-rows-[auto_minmax(0,1fr)]">
      <Transport options={options} onOptions={() => setOptions((v) => !v)} />
      <div className="relative grid min-h-0 min-w-0 grid-cols-1 grid-rows-1 border-t land:col-span-2 land:row-start-2">
        <Tracks />
        {options && <Options />}
        {!hasSelection && (
          <p className="pointer-events-none absolute inset-x-0 bottom-1 z-30 mx-auto w-fit rounded-full bg-card px-3 py-1 text-[11px] text-muted-foreground shadow">
            Tap a layer to animate it
          </p>
        )}
      </div>
      <div className="min-w-0 land:col-start-2 land:row-start-1 land:self-center">
        <Actions />
      </div>
    </section>
  )
}
