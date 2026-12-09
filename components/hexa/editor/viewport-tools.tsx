'use client'

import { Copy, Download, Focus, MousePointer2, Move, RotateCw, Scale3d, Settings2, Trash2 } from 'lucide-react'
import * as THREE from 'three'
import { addPrimitive } from '@/lib/hexa/actions'
import { PRIMITIVES } from '@/lib/hexa/defaults'
import { runtime } from '@/lib/hexa/runtime'
import { useEditor } from '@/lib/hexa/store'
import type { TransformTool } from '@/lib/hexa/types'
import { IconButton } from '../ui'
import { PrimitiveIcon } from './icons'

const TOOLS: { id: TransformTool; label: string; icon: typeof Move; key: string }[] = [
  { id: 'select', label: 'Select', icon: MousePointer2, key: 'Q' },
  { id: 'translate', label: 'Move', icon: Move, key: 'W' },
  { id: 'rotate', label: 'Rotate', icon: RotateCw, key: 'E' },
  { id: 'scale', label: 'Scale', icon: Scale3d, key: 'R' },
]

const box = new THREE.Box3()
const center = new THREE.Vector3()
const size = new THREE.Vector3()

export function focusSelected() {
  const id = useEditor.getState().selectedId
  const root = id ? runtime.objects.get(id)?.root : null
  const cam = runtime.editorCamera
  const controls = runtime.controls
  if (!root || !cam || !controls) return
  box.setFromObject(root)
  if (box.isEmpty()) root.getWorldPosition(center)
  else box.getCenter(center)
  const radius = box.isEmpty() ? 1 : Math.max(0.5, box.getSize(size).length() / 2)
  const dir = cam.position.clone().sub(controls.target).normalize()
  controls.target.copy(center)
  cam.position.copy(center).addScaledVector(dir, radius * 3)
  controls.update()
  runtime.invalidate()
}

export function ToolRail() {
  const tool = useEditor((s) => s.tool)
  const hasSel = useEditor((s) => Boolean(s.selectedId))
  return (
    <div className="pointer-events-auto absolute top-1/2 right-2 z-10 flex -translate-y-1/2 flex-col gap-1 rounded-lg border bg-panel/90 p-1 shadow-lg backdrop-blur" role="toolbar" aria-label="Transform tools" aria-orientation="vertical">
      {TOOLS.map((t) => (
        <IconButton key={t.id} label={`${t.label} (${t.key})`} active={tool === t.id} onClick={() => useEditor.getState().setTool(t.id)}>
          <t.icon className="size-4" />
        </IconButton>
      ))}
      <div className="mx-1.5 h-px bg-border" />
      <IconButton label="Focus selected (F)" disabled={!hasSel} onClick={focusSelected}>
        <Focus className="size-4" />
      </IconButton>
    </div>
  )
}

export function ModelingBar({ onSettings }: { onSettings: () => void }) {
  const selectedId = useEditor((s) => s.selectedId)
  return (
    <div className="flex h-14 shrink-0 items-center gap-1 overflow-x-auto border-t bg-panel px-2 scrollbar-thin" role="toolbar" aria-label="Modeling tools">
      <span className="mr-1 hidden shrink-0 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:block">Add</span>
      {PRIMITIVES.slice(0, 7).map((p) => (
        <IconButton key={p.type} label={`Add ${p.label}`} onClick={() => addPrimitive(p.type)} className="shrink-0">
          <PrimitiveIcon type={p.type} className="size-4" />
        </IconButton>
      ))}
      <div className="mx-1 h-6 w-px shrink-0 bg-border" />
      <IconButton label="Duplicate selected (Ctrl+D)" disabled={!selectedId} onClick={() => selectedId && useEditor.getState().duplicateObject(selectedId)} className="shrink-0">
        <Copy className="size-4" />
      </IconButton>
      <IconButton label="Delete selected (Del)" disabled={!selectedId} onClick={() => selectedId && useEditor.getState().removeObject(selectedId)} className="shrink-0">
        <Trash2 className="size-4" />
      </IconButton>
      <div className="ml-auto flex shrink-0 gap-1 sm:hidden">
        <IconButton label="Export" onClick={() => useEditor.getState().setPanel({ exportOpen: true })}>
          <Download className="size-4" />
        </IconButton>
        <IconButton label="Settings" onClick={onSettings}>
          <Settings2 className="size-4" />
        </IconButton>
      </div>
    </div>
  )
}
