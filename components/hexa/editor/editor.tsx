'use client'

import { useEffect, useState } from 'react'
import { Camera, Video } from 'lucide-react'
import { keyCurrentPose, saveCurrentProject } from '@/lib/hexa/actions'
import { useSettings } from '@/lib/hexa/settings'
import { useEditor } from '@/lib/hexa/store'
import { cn } from '@/lib/utils'
import { SettingsDialog } from '../settings-dialog'
import { toast } from '../toaster'
import { CreateMenu } from './create-menu'
import { CurveEditor } from './curve-editor'
import { CameraEffectsPanel } from './camera-effects-panel'
import { ExportDialog } from './export-dialog'
import { Inspector } from './inspector'
import { Outliner } from './outliner'
import { ViewportCanvas } from './scene/viewport-canvas'
import { Timeline } from './timeline'
import { TopToolbar } from './top-toolbar'
import { ViewGizmo } from './view-gizmo'
import { focusSelected, ModelingBar, ToolRail } from './viewport-tools'

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return
      const s = useEditor.getState()
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo()
        else s.undo()
      } else if (mod && k === 'y') {
        e.preventDefault()
        s.redo()
      } else if (mod && k === 's') {
        e.preventDefault()
        saveCurrentProject().then((ok) => ok && toast('Project saved'))
      } else if (mod && k === 'd') {
        e.preventDefault()
        if (s.selectedId) s.duplicateObject(s.selectedId)
      } else if (mod) {
        return
      } else if (k === 'delete' || k === 'backspace') {
        if (s.mode === 'animation' && s.selectedId && s.selectedKeyId) s.removeKeyframe(s.selectedId, s.selectedKeyId)
        else if (s.selectedId) s.removeObject(s.selectedId)
      } else if (k === 'q') s.setTool('select')
      else if (k === 'w' || k === 'g') s.setTool('translate')
      else if (k === 'e') s.setTool('rotate')
      else if (k === 'r') s.setTool('scale')
      else if (k === 'f') focusSelected()
      else if (k === 'escape') s.select(null)
      else if (k === ' ' && s.mode === 'animation') {
        e.preventDefault()
        s.setPlaying(!s.playing)
      } else if (k === 'k' && s.selectedId) keyCurrentPose(s.selectedId)
      else if (k === 'tab') {
        e.preventDefault()
        s.setMode(s.mode === 'modeling' ? 'animation' : 'modeling')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function useAutosave() {
  const autosave = useSettings((s) => s.autosave)
  const saveState = useEditor((s) => s.saveState)
  useEffect(() => {
    if (!autosave || saveState !== 'dirty') return
    const t = setTimeout(() => {
      if (!useEditor.getState().playing) saveCurrentProject()
    }, 4000)
    return () => clearTimeout(t)
  }, [autosave, saveState])
  useEffect(() => {
    const flush = () => {
      if (useEditor.getState().saveState === 'dirty') saveCurrentProject(false)
    }
    const onVis = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
}

export function Editor() {
  const mode = useEditor((s) => s.mode)
  const outliner = useEditor((s) => s.outlinerOpen)
  const inspector = useEditor((s) => s.inspectorOpen)
  const [settings, setSettings] = useState(false)
  const [cameraEffectsOpen, setCameraEffectsOpen] = useState(false)
  const cameraView = useEditor((s) => s.cameraView)
  const toggleEffects = () => {
    // Effects belong to the camera, so show its view while editing them.
    if (!cameraEffectsOpen) useEditor.getState().setPanel({ cameraView: true })
    setCameraEffectsOpen(!cameraEffectsOpen)
  }
  useShortcuts()
  useAutosave()

  const close = (panel: 'outlinerOpen' | 'inspectorOpen') => useEditor.getState().setPanel({ [panel]: false })

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <TopToolbar onSettings={() => setSettings(true)} />
      <div className="relative flex min-h-0 flex-1">
        <div
          className={cn(
            'absolute inset-y-0 left-0 z-20 w-[min(18rem,85vw)] border-r shadow-2xl transition-transform md:static md:w-64 md:shadow-none',
            outliner ? 'translate-x-0' : '-translate-x-full md:hidden',
          )}
        >
          <Outliner onClose={() => close('outlinerOpen')} />
        </div>
        <main className="relative min-w-0 flex-1" aria-label="3D viewport">
          <ViewportCanvas />
          <div className="absolute right-2 top-2 z-30 flex gap-2">
            <button type="button" aria-pressed={cameraView} onClick={() => useEditor.getState().setPanel({ cameraView: !cameraView })} className={cn('flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-medium shadow-lg backdrop-blur', cameraView ? 'bg-primary text-primary-foreground' : 'bg-panel/90 hover:bg-muted')}><Video className="size-4"/>Camera view</button>
            <button type="button" onClick={toggleEffects} className="flex h-10 items-center gap-2 rounded-lg border bg-panel/90 px-3 text-xs font-medium shadow-lg backdrop-blur hover:bg-muted" aria-label="Camera effects"><Camera className="size-4"/>Effects</button>
          </div>
          <CameraEffectsPanel open={cameraEffectsOpen} onClose={() => setCameraEffectsOpen(false)} />
          <div className="pointer-events-none absolute inset-0">
            {!cameraView && (
              <>
                <ViewGizmo />
                <CreateMenu />
                <ToolRail />
              </>
            )}
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-panel/70 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur">
              {cameraView ? 'CAMERA VIEW' : `${mode === 'modeling' ? 'MODELING' : 'ANIMATION'} · 1 finger orbit · 2 fingers pan/zoom`}
            </div>
          </div>
        </main>
        <div
          className={cn(
            'absolute inset-y-0 right-0 z-20 w-[min(20rem,88vw)] border-l shadow-2xl transition-transform md:static md:w-72 md:shadow-none',
            inspector ? 'translate-x-0' : 'translate-x-full md:hidden',
          )}
        >
          <Inspector onClose={() => close('inspectorOpen')} />
        </div>
      </div>
      {mode === 'modeling' ? (
        <ModelingBar onSettings={() => setSettings(true)} />
      ) : (
        <div className="h-[38dvh] max-h-80 min-h-52 shrink-0 border-t">
          <Timeline />
        </div>
      )}
      <CurveEditor />
      <ExportDialog />
      <SettingsDialog open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}
