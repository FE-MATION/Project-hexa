'use client'

import { Camera, Eye, EyeOff, Loader2, Trash2, Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { useShallow } from 'zustand/react/shallow'
import { addCameraFromView, addLight, addPrimitive, importModel, insertLibraryObject } from '@/lib/hexa/actions'
import { LIGHTS, PRIMITIVES } from '@/lib/hexa/defaults'
import { deleteLibraryItem, listLibrary } from '@/lib/hexa/storage'
import { useEditor } from '@/lib/hexa/store'
import { cn } from '@/lib/utils'
import { toast } from '../toaster'
import { IconButton, SectionTitle } from '../ui'
import { LightIcon, ObjectIcon, PrimitiveIcon } from './icons'

type Tab = 'scene' | 'builtin' | 'saved' | 'import'

export const useLibrary = () => useSWR('hexa:library', listLibrary)

function SceneList() {
  const items = useEditor(
    useShallow((s) => s.objects.map((o) => `${o.id}|${o.name}|${o.visible ? 1 : 0}|${o.keyframes.length}`)),
  )
  const objects = useEditor.getState().objects
  const selectedId = useEditor((s) => s.selectedId)
  const activeCam = useEditor((s) => s.scene.activeCameraId)
  const [editing, setEditing] = useState<string | null>(null)

  if (items.length === 0) {
    return <p className="px-3 py-6 text-center text-xs text-muted-foreground">Scene is empty. Add an object to begin.</p>
  }

  return (
    <ul className="flex flex-col gap-0.5 p-1.5" aria-label="Scene objects">
      {items.map((key) => {
        const id = key.split('|')[0]
        const obj = objects.find((o) => o.id === id)
        if (!obj) return null
        const selected = selectedId === id
        return (
          <li key={id}>
            <div
              className={cn(
                'group flex h-9 items-center gap-2 rounded-md pr-1 pl-2 text-sm transition-colors',
                selected ? 'bg-primary/15 text-foreground' : 'text-secondary-foreground hover:bg-muted',
              )}
            >
              <span className={cn('shrink-0', selected ? 'text-primary' : 'text-muted-foreground')}>
                <ObjectIcon obj={obj} />
              </span>
              {editing === id ? (
                <input
                  autoFocus
                  aria-label="Object name"
                  defaultValue={obj.name}
                  maxLength={48}
                  onBlur={(e) => {
                    const name = e.target.value.trim()
                    if (name) useEditor.getState().updateObject(id, { name })
                    setEditing(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') setEditing(null)
                  }}
                  className="h-7 min-w-0 flex-1 rounded bg-muted px-1.5 text-sm outline-none ring-1 ring-ring"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => useEditor.getState().select(id)}
                  onDoubleClick={() => setEditing(id)}
                  className={cn('min-w-0 flex-1 truncate text-left', !obj.visible && 'opacity-50')}
                  aria-current={selected}
                >
                  {obj.name}
                </button>
              )}
              {obj.keyframes.length > 0 && (
                <span className="font-mono text-[10px] text-primary" aria-label={`${obj.keyframes.length} keyframes`}>
                  {'◆'}
                  {obj.keyframes.length}
                </span>
              )}
              {obj.kind === 'camera' && (
                <IconButton
                  label={activeCam === id ? 'Active render camera' : 'Set as render camera'}
                  active={activeCam === id}
                  className="size-7"
                  onClick={() => useEditor.getState().updateScene({ activeCameraId: id })}
                >
                  <Camera className="size-3.5" />
                </IconButton>
              )}
              <IconButton
                label={obj.visible ? 'Hide' : 'Show'}
                className="size-7"
                onClick={() => useEditor.getState().updateObject(id, { visible: !obj.visible })}
              >
                {obj.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              </IconButton>
            </div>
          </li>
        )
      })}
      <li className="px-2 pt-2 text-[11px] text-muted-foreground">Double-click a name to rename.</li>
    </ul>
  )
}

function Tile({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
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

function BuiltIn() {
  return (
    <div className="flex flex-col">
      <SectionTitle>Meshes</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5 px-2">
        {PRIMITIVES.map((p) => (
          <Tile key={p.type} label={p.label} onClick={() => addPrimitive(p.type)}>
            <PrimitiveIcon type={p.type} />
          </Tile>
        ))}
      </div>
      <SectionTitle>Lights</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5 px-2">
        {LIGHTS.map((l) => (
          <Tile key={l.type} label={l.label} onClick={() => addLight(l.type)}>
            <LightIcon type={l.type} />
          </Tile>
        ))}
      </div>
      <SectionTitle>Camera</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5 px-2 pb-3">
        <Tile label="Camera" onClick={addCameraFromView}>
          <Camera className="size-5" />
        </Tile>
      </div>
    </div>
  )
}

function Saved() {
  const { data, isLoading, mutate } = useLibrary()
  if (isLoading) return <p className="p-4 text-xs text-muted-foreground">Loading…</p>
  if (!data?.length) {
    return (
      <p className="px-4 py-6 text-center text-xs leading-relaxed text-muted-foreground">
        No saved models yet. Select an object and choose <span className="text-foreground">Save to library</span> in the inspector.
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-1 p-2" aria-label="Saved models">
      {data.map((item) => (
        <li key={item.id} className="flex h-11 items-center gap-2 rounded-md bg-muted pr-1 pl-2.5">
          <span className="text-muted-foreground">
            <ObjectIcon obj={item.object} />
          </span>
          <button
            type="button"
            onClick={() => {
              insertLibraryObject(item.object)
              toast(`Added ${item.name}`)
            }}
            className="min-w-0 flex-1 truncate text-left text-sm"
          >
            {item.name}
          </button>
          <IconButton
            label={`Delete ${item.name} from library`}
            className="size-8"
            onClick={async () => {
              await deleteLibraryItem(item.id)
              mutate()
            }}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </li>
      ))}
    </ul>
  )
}

function Import() {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const handle = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    setBusy(true)
    try {
      const obj = await importModel(file)
      toast(`Imported ${obj.name}`)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import failed', 'error')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          handle(e.dataTransfer.files)
        }}
        className={cn(
          'flex h-36 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground',
          dragOver && 'border-primary bg-primary/10 text-foreground',
        )}
      >
        {busy ? <Loader2 className="size-6 animate-spin text-primary" /> : <Upload className="size-6 text-primary" />}
        {busy ? 'Importing…' : 'Import Model'}
        <span className="text-[11px]">GLB, glTF (embedded) or OBJ</span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".glb,.gltf,.obj,model/gltf-binary,model/gltf+json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => handle(e.target.files)}
      />
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Imported files are stored in your browser and saved with the project. glTF files must embed their buffers and textures.
      </p>
    </div>
  )
}

export function Outliner({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('scene')
  const tabs: { id: Tab; label: string }[] = [
    { id: 'scene', label: 'Scene' },
    { id: 'builtin', label: 'Built-in' },
    { id: 'saved', label: 'Saved' },
    { id: 'import', label: 'Import' },
  ]
  return (
    <aside aria-label="Object manager" className="flex h-full w-full flex-col bg-panel">
      <div className="flex h-11 shrink-0 items-center justify-between border-b pr-1 pl-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Objects</h2>
        <IconButton label="Close object manager" onClick={onClose} className="size-8">
          <X className="size-4" />
        </IconButton>
      </div>
      <div role="tablist" aria-label="Object categories" className="flex shrink-0 gap-0.5 border-b p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'h-8 flex-1 rounded text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
              tab === t.id && 'bg-accent text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {tab === 'scene' && <SceneList />}
        {tab === 'builtin' && <BuiltIn />}
        {tab === 'saved' && <Saved />}
        {tab === 'import' && <Import />}
      </div>
    </aside>
  )
}
