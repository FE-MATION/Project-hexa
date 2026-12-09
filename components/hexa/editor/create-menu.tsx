'use client'

import { Box, Camera, Lightbulb, Mountain } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { addCameraFromView, addLight, addPrimitive } from '@/lib/hexa/actions'
import { LIGHTS, PRIMITIVES } from '@/lib/hexa/defaults'
import { useEditor } from '@/lib/hexa/store'
import type { SkyType } from '@/lib/hexa/types'
import { cn } from '@/lib/utils'
import { ColorField, Row, SliderRow, Toggle } from '../ui'
import { PrimitiveIcon, LightIcon } from './icons'

type Tab = 'object' | 'light' | 'skybox'

const SKIES: { value: SkyType; label: string }[] = [
  { value: 'color', label: 'Solid' },
  { value: 'gradient', label: 'Gradient' },
  { value: 'sky', label: 'Daylight' },
  { value: 'stars', label: 'Night' },
]

export function SkyboxControls() {
  const scene = useEditor((s) => s.scene)
  const update = useEditor((s) => s.updateScene)
  return (
    <div className="flex flex-col pb-2">
      <div className="grid grid-cols-4 gap-1.5 px-3 pt-1 pb-2">
        {SKIES.map((sky) => (
          <button
            key={sky.value}
            type="button"
            aria-pressed={scene.skyType === sky.value}
            onClick={() => update({ skyType: sky.value })}
            className={cn(
              'h-9 rounded-md bg-muted text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
              scene.skyType === sky.value && 'bg-primary text-primary-foreground hover:text-primary-foreground',
            )}
          >
            {sky.label}
          </button>
        ))}
      </div>
      {scene.skyType === 'color' && (
        <Row label="Background">
          <ColorField label="Background color" value={scene.bgColor} onChange={(v) => update({ bgColor: v }, 'bg')} />
        </Row>
      )}
      {scene.skyType === 'gradient' && (
        <>
          <Row label="Top">
            <ColorField label="Gradient top" value={scene.gradientTop} onChange={(v) => update({ gradientTop: v }, 'gt')} />
          </Row>
          <Row label="Bottom">
            <ColorField label="Gradient bottom" value={scene.gradientBottom} onChange={(v) => update({ gradientBottom: v }, 'gb')} />
          </Row>
        </>
      )}
      {scene.skyType === 'sky' && (
        <>
          <SliderRow label="Sun elevation" min={-5} max={90} step={1} value={scene.sunElevation} format={(v) => `${v}°`} onChange={(v) => update({ sunElevation: v }, 'se')} />
          <SliderRow label="Sun azimuth" min={0} max={360} step={1} value={scene.sunAzimuth} format={(v) => `${v}°`} onChange={(v) => update({ sunAzimuth: v }, 'sa')} />
        </>
      )}
      <Row label="Environment lighting">
        <Toggle label="Environment lighting" checked={scene.envLighting} onChange={(v) => update({ envLighting: v })} />
      </Row>
      {scene.envLighting && (
        <SliderRow label="Environment intensity" min={0} max={2} value={scene.envIntensity} onChange={(v) => update({ envIntensity: v }, 'ei')} />
      )}
    </div>
  )
}

export function CreateMenu() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('object')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const tabs: { id: Tab; label: string; icon: typeof Box }[] = [
    { id: 'object', label: 'Object', icon: Box },
    { id: 'light', label: 'Light', icon: Lightbulb },
    { id: 'skybox', label: 'Skybox', icon: Mountain },
  ]

  return (
    <div ref={ref} className="pointer-events-auto absolute top-30 left-2 z-20">
      <button
        type="button"
        aria-label="Create"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex size-11 items-center justify-center rounded-md border bg-panel/90 text-primary shadow-lg backdrop-blur transition-colors hover:bg-accent',
          open && 'bg-primary text-primary-foreground hover:bg-primary',
        )}
      >
        <CubeGlyph />
      </button>
      {open && (
        <div role="dialog" aria-label="Create menu" className="absolute top-13 left-0 w-72 overflow-hidden rounded-lg border bg-panel shadow-2xl">
          <div role="tablist" className="flex border-b">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'flex h-10 flex-1 items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground',
                  tab === t.id && 'border-b-2 border-primary text-foreground',
                )}
              >
                <t.icon className="size-3.5" />
                {t.label}
              </button>
            ))}
          </div>
          <div className="max-h-[55dvh] overflow-y-auto scrollbar-thin">
            {tab === 'object' && (
              <div className="grid grid-cols-3 gap-1.5 p-2">
                {PRIMITIVES.map((p) => (
                  <MenuTile key={p.type} label={p.label} onClick={() => { addPrimitive(p.type); setOpen(false) }}>
                    <PrimitiveIcon type={p.type} />
                  </MenuTile>
                ))}
                <MenuTile label="Camera" onClick={() => { addCameraFromView(); setOpen(false) }}>
                  <Camera className="size-5" />
                </MenuTile>
              </div>
            )}
            {tab === 'light' && (
              <div className="grid grid-cols-2 gap-1.5 p-2">
                {LIGHTS.map((l) => (
                  <MenuTile key={l.type} label={`${l.label} Light`} onClick={() => { addLight(l.type); setOpen(false) }}>
                    <LightIcon type={l.type} />
                  </MenuTile>
                ))}
              </div>
            )}
            {tab === 'skybox' && <SkyboxControls />}
          </div>
        </div>
      )}
    </div>
  )
}

function MenuTile({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-16 flex-col items-center justify-center gap-1 rounded-md bg-muted text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <span className="text-foreground">{children}</span>
      {label}
    </button>
  )
}

function CubeGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
      <path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z" fill="currentColor" opacity="0.25" />
      <path d="M12 2.5 21 7.5 12 12.5 3 7.5z" fill="currentColor" opacity="0.6" />
      <path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9zM3 7.5l9 5 9-5M12 12.5v9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}
