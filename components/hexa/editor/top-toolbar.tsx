'use client'

import { ChevronLeft, Download, Layers, Redo2, Save, Settings2, SlidersHorizontal, Undo2 } from 'lucide-react'
import { saveCurrentProject } from '@/lib/hexa/actions'
import { useEditor } from '@/lib/hexa/store'
import { cn } from '@/lib/utils'
import { toast } from '../toaster'
import { HexaMark, IconButton } from '../ui'

export function TopToolbar({ onSettings }: { onSettings: () => void }) {
  const mode = useEditor((s) => s.mode)
  const name = useEditor((s) => s.projectName)
  const saveState = useEditor((s) => s.saveState)
  const canUndo = useEditor((s) => s.past.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const outliner = useEditor((s) => s.outlinerOpen)
  const inspector = useEditor((s) => s.inspectorOpen)
  const s = useEditor.getState

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center gap-1 border-b bg-panel px-1.5">
      <IconButton
        label="Save and return home"
        onClick={async () => {
          await saveCurrentProject()
          s().closeProject()
        }}
      >
        <ChevronLeft className="size-5" />
      </IconButton>
      <HexaMark className="hidden size-6 shrink-0 sm:block" />
      <input
        key={name}
        aria-label="Project name"
        defaultValue={name}
        maxLength={60}
        onBlur={(e) => {
          const v = e.target.value.trim()
          if (v && v !== name) s().setProjectName(v)
          else e.target.value = name
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="hidden h-8 w-32 min-w-0 rounded bg-transparent px-1.5 text-sm font-medium outline-none hover:bg-muted focus:bg-muted lg:block lg:w-44"
      />
      <IconButton label="Undo" disabled={!canUndo} onClick={() => s().undo()}>
        <Undo2 className="size-4" />
      </IconButton>
      <IconButton label="Redo" disabled={!canRedo} onClick={() => s().redo()}>
        <Redo2 className="size-4" />
      </IconButton>

      <div className="absolute left-1/2 flex -translate-x-1/2 rounded-md bg-muted p-0.5" role="tablist" aria-label="Editor mode">
        {(['modeling', 'animation'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => s().setMode(m)}
            className={cn(
              'h-8 rounded px-2.5 text-[11px] font-bold tracking-widest text-muted-foreground transition-colors sm:px-4',
              mode === m && 'bg-primary text-primary-foreground',
            )}
          >
            {m.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="ml-auto flex items-center gap-0.5">
        <IconButton
          label={saveState === 'saved' ? 'Saved' : 'Save project'}
          onClick={async () => {
            if (await saveCurrentProject()) toast('Project saved')
          }}
          className="relative"
        >
          <Save className="size-4" />
          {saveState !== 'saved' && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
        </IconButton>
        <IconButton label="Export" onClick={() => s().setPanel({ exportOpen: true })} className="hidden sm:inline-flex">
          <Download className="size-4" />
        </IconButton>
        <IconButton label="Settings" onClick={onSettings} className="hidden sm:inline-flex">
          <Settings2 className="size-4" />
        </IconButton>
        <IconButton label="Toggle object manager" active={outliner} onClick={() => s().setPanel({ outlinerOpen: !outliner, inspectorOpen: window.innerWidth < 768 ? false : inspector })}>
          <Layers className="size-4" />
        </IconButton>
        <IconButton label="Toggle inspector" active={inspector} onClick={() => s().setPanel({ inspectorOpen: !inspector, outlinerOpen: window.innerWidth < 768 ? false : outliner })}>
          <SlidersHorizontal className="size-4" />
        </IconButton>
      </div>
    </header>
  )
}
