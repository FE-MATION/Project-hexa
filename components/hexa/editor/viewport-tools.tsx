'use client'

import { Copy, Focus, MousePointer2, Move, RotateCw, Scale3d, Trash2 } from 'lucide-react'
import * as THREE from 'three'
import { runtime } from '@/lib/hexa/runtime'
import { useEditor } from '@/lib/hexa/store'
import type { TransformTool } from '@/lib/hexa/types'
import { IconButton } from '../ui'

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

export function ToolBar() {
  const tool = useEditor((s) => s.tool)
  const selectedId = useEditor((s) => s.selectedId)
  return (
    <div className="pointer-events-auto absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-2xl border bg-panel/90 p-1 shadow-lg backdrop-blur" role="toolbar" aria-label="Transform tools">
      {TOOLS.map((t) => (
        <IconButton key={t.id} label={`${t.label} (${t.key})`} active={tool === t.id} onClick={() => useEditor.getState().setTool(t.id)}>
          <t.icon className="size-4" />
        </IconButton>
      ))}
      {selectedId && (
        <>
          <div className="mx-0.5 h-6 w-px bg-border" />
          <IconButton label="Focus selected (F)" onClick={focusSelected}>
            <Focus className="size-4" />
          </IconButton>
          <IconButton label="Duplicate selected (Ctrl+D)" onClick={() => useEditor.getState().duplicateObject(selectedId)}>
            <Copy className="size-4" />
          </IconButton>
          <IconButton label="Delete selected (Del)" onClick={() => useEditor.getState().removeObject(selectedId)}>
            <Trash2 className="size-4" />
          </IconButton>
        </>
      )}
    </div>
  )
}
