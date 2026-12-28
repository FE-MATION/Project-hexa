'use client'

import { Layers, Plus, SlidersHorizontal, Sparkles, Video, type LucideIcon } from 'lucide-react'
import { togglePanel } from '@/lib/hexa/panels'
import { useEditor } from '@/lib/hexa/store'
import { cn } from '@/lib/utils'

function DockButton({ label, icon: Icon, active, onClick }: { label: string; icon: LucideIcon; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex h-12 w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2',
        active && 'bg-primary/15 text-primary hover:text-primary',
      )}
    >
      <Icon className="size-5" />
      {label}
    </button>
  )
}

/** Scene actions within thumb reach: a bottom bar when upright, a right rail when sideways. */
export function SceneDock() {
  const outliner = useEditor((s) => s.outlinerOpen)
  const inspector = useEditor((s) => s.inspectorOpen)
  const create = useEditor((s) => s.createOpen)
  const effects = useEditor((s) => s.effectsOpen)
  const cameraView = useEditor((s) => s.cameraView)

  return (
    <nav
      aria-label="Scene tools"
      className="relative z-30 flex h-16 shrink-0 items-center justify-around border-t bg-panel pb-[env(safe-area-inset-bottom)] box-content land:h-auto land:w-16 land:flex-col land:justify-center land:gap-0.5 land:overflow-y-auto land:border-t-0 land:border-l land:pb-0 land:pr-[env(safe-area-inset-right)]"
    >
      <DockButton label="Scene" icon={Layers} active={outliner} onClick={() => togglePanel('outlinerOpen')} />
      <DockButton label="Camera" icon={Video} active={cameraView} onClick={() => useEditor.getState().setPanel({ cameraView: !cameraView })} />
      <button
        type="button"
        aria-label="Add object"
        aria-expanded={create}
        onClick={() => togglePanel('createOpen')}
        className="group flex size-13 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 land:size-12"
      >
        {/* The Hexa mark as the create button. */}
        <span className="flex size-full items-center justify-center bg-primary text-primary-foreground transition-transform [clip-path:polygon(50%_0,93%_25%,93%_75%,50%_100%,7%_75%,7%_25%)] group-active:scale-95">
          <Plus className={cn('size-6 transition-transform', create && 'rotate-45')} strokeWidth={2.5} />
        </span>
      </button>
      <DockButton label="Effects" icon={Sparkles} active={effects} onClick={() => togglePanel('effectsOpen')} />
      <DockButton label="Edit" icon={SlidersHorizontal} active={inspector} onClick={() => togglePanel('inspectorOpen')} />
    </nav>
  )
}
