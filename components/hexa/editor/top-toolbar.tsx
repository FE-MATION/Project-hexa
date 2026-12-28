'use client'

import { ChevronLeft, Download, Redo2, Save, Settings2, Undo2 } from 'lucide-react'
import { saveCurrentProject } from '@/lib/hexa/actions'
import { useEditor } from '@/lib/hexa/store'
import { RotateButton } from '../rotate-button'
import { toast } from '../toaster'
import { IconButton } from '../ui'

/** Project actions: a top bar when upright, a left rail when sideways. */
export function TopToolbar({ onSettings }: { onSettings: () => void }) {
  const name = useEditor((s) => s.projectName)
  const saveState = useEditor((s) => s.saveState)
  const canUndo = useEditor((s) => s.past.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const s = useEditor.getState

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center gap-0.5 border-b bg-panel px-1.5 land:h-auto land:w-12 land:flex-col land:overflow-y-auto land:border-r land:border-b-0 land:px-0 land:py-1.5 land:pl-[env(safe-area-inset-left)] land:box-content">
      <IconButton
        label="Save and return home"
        onClick={async () => {
          await saveCurrentProject()
          s().closeProject()
        }}
      >
        <ChevronLeft className="size-5" />
      </IconButton>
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
        className="h-8 min-w-0 flex-1 truncate rounded-md bg-transparent px-1.5 text-sm font-semibold outline-none focus:bg-muted land:hidden"
      />
      <IconButton label="Undo" disabled={!canUndo} onClick={() => s().undo()}>
        <Undo2 className="size-4" />
      </IconButton>
      <IconButton label="Redo" disabled={!canRedo} onClick={() => s().redo()}>
        <Redo2 className="size-4" />
      </IconButton>
      <IconButton
        label={saveState === 'saved' ? 'Saved' : 'Save project'}
        onClick={async () => {
          if (await saveCurrentProject()) toast('Project saved')
        }}
        className="relative land:mt-auto"
      >
        <Save className="size-4" />
        {saveState !== 'saved' && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
      </IconButton>
      <IconButton label="Export" onClick={() => s().setPanel({ exportOpen: true })}>
        <Download className="size-4" />
      </IconButton>
      <RotateButton />
      <IconButton label="Settings" onClick={onSettings}>
        <Settings2 className="size-4" />
      </IconButton>
    </header>
  )
}
