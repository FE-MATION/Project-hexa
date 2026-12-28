'use client'

import { Box, Camera, Lightbulb, Mountain, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { addCameraFromView, addLight, addPrimitive } from '@/lib/hexa/actions'
import { LIGHTS, PRIMITIVES } from '@/lib/hexa/defaults'
import { useEditor } from '@/lib/hexa/store'
import type { SkyType } from '@/lib/hexa/types'
import { cn } from '@/lib/utils'
import { ColorField, IconButton, Row, SliderRow, Toggle } from '../ui'
import { PrimitiveIcon, LightIcon } from './icons'
import { SHEET, SHEET_RIGHT } from './sheet'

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

export function CreateMenu({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('object')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const tabs: { id: Tab; label: string; icon: typeof Box }[] = [
    { id: 'object', label: 'Object', icon: Box },
    { id: 'light', label: 'Light', icon: Lightbulb },
    { id: 'skybox', label: 'Skybox', icon: Mountain },
  ]
  const add = (fn: () => void) => {
    fn()
    onClose()
  }

  return (
    <div role="dialog" aria-label="Add to scene" className={cn(SHEET, SHEET_RIGHT, 'h-auto max-h-[62%] land:max-h-none land:w-72 dock:inset-x-auto dock:bottom-3 dock:left-1/2 dock:w-96 dock:-translate-x-1/2 dock:rounded-2xl dock:border')}>
      <div className="flex shrink-0 items-center gap-1 border-b p-1">
        <div role="tablist" className="flex flex-1 gap-0.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn('flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md text-xs font-medium text-muted-foreground', tab === t.id && 'bg-accent text-foreground')}
            >
              <t.icon className="size-3.5" />
              {t.label}
            </button>
          ))}
        </div>
        <IconButton label="Close" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {tab === 'object' && (
          <div className="grid grid-cols-4 gap-1.5 p-2 land:grid-cols-3">
            {PRIMITIVES.map((p) => (
              <MenuTile key={p.type} label={p.label} onClick={() => add(() => addPrimitive(p.type))}>
                <PrimitiveIcon type={p.type} />
              </MenuTile>
            ))}
            <MenuTile label="Camera" onClick={() => add(addCameraFromView)}>
              <Camera className="size-5" />
            </MenuTile>
          </div>
        )}
        {tab === 'light' && (
          <div className="grid grid-cols-2 gap-1.5 p-2">
            {LIGHTS.map((l) => (
              <MenuTile key={l.type} label={`${l.label} Light`} onClick={() => add(() => addLight(l.type))}>
                <LightIcon type={l.type} />
              </MenuTile>
            ))}
          </div>
        )}
        {tab === 'skybox' && <SkyboxControls />}
      </div>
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
