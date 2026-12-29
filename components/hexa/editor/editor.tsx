'use client'

import { useEffect, useState } from 'react'
import { keyCurrentPose, saveCurrentProject } from '@/lib/hexa/actions'
import type { PanelName } from '@/lib/hexa/panels'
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
import { SceneDock } from './scene-dock'
import { ViewportCanvas } from './scene/viewport-canvas'
import { SHEET, SHEET_LEFT, SHEET_RIGHT } from './sheet'
import { Timeline } from './timeline'
import { TopToolbar } from './top-toolbar'
import { ViewGizmo } from './view-gizmo'
import { focusSelected, ToolBar } from './viewport-tools'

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
  const createOpen = useEditor((s) => s.createOpen)
  const effectsOpen = useEditor((s) => s.effectsOpen)
  const cameraView = useEditor((s) => s.cameraView)
  const curves = useEditor((s) => s.curveEditorOpen && s.mode === 'animation')
  const [settings, setSettings] = useState(false)
  useShortcuts()
  useAutosave()

  const close = (panel: PanelName) => useEditor.getState().setPanel({ [panel]: false })

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground land:flex-row">
      <TopToolbar onSettings={() => setSettings(true)} />
      <div className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col', curves && 'land:flex-row')}>
        <div className="flex min-h-0 min-w-0 flex-1">
          {outliner && (
            <div className={cn(SHEET, SHEET_LEFT, 'dock:static dock:h-auto dock:w-64 dock:shrink-0 dock:animate-none dock:rounded-none dock:border-t-0 dock:border-r dock:shadow-none')}>
              <Outliner onClose={() => close('outlinerOpen')} />
            </div>
          )}
          <main className="relative min-w-0 flex-1" aria-label="3D viewport">
            <ViewportCanvas />
            <div className="pointer-events-none absolute inset-0">
              <div className="pointer-events-auto absolute top-2 right-2 z-20 flex rounded-full border bg-panel/90 p-0.5 shadow-lg backdrop-blur" role="tablist" aria-label="Editor mode">
                {(['modeling', 'animation'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => useEditor.getState().setMode(m)}
                    className={cn('h-8 rounded-full px-3.5 text-xs font-semibold text-muted-foreground transition-colors', mode === m && 'bg-primary text-primary-foreground')}
                  >
                    {m === 'modeling' ? 'Model' : 'Animate'}
                  </button>
                ))}
              </div>
              {!cameraView && (
                <>
                  <ViewGizmo />
                  <ToolBar />
                </>
              )}
            </div>
          </main>
          {inspector && (
            <div className={cn(SHEET, SHEET_RIGHT, 'dock:static dock:h-auto dock:w-72 dock:shrink-0 dock:animate-none dock:rounded-none dock:border-t-0 dock:border-l dock:shadow-none')}>
              <Inspector onClose={() => close('inspectorOpen')} />
            </div>
          )}
        </div>
        {mode === 'animation' && (
          <div
            className={cn(
              'shrink-0 border-t',
              // Sideways the curve graph needs the full height, so it sits beside the 3D view.
              curves ? 'h-[48dvh] max-h-[26rem] min-h-72 land:h-auto land:max-h-none land:min-h-0 land:w-1/2 land:border-t-0 land:border-l' : 'h-[42dvh] max-h-96 min-h-60 land:h-[52dvh] land:min-h-36',
            )}
          >
            {curves ? <CurveEditor /> : <Timeline />}
          </div>
        )}
        {createOpen && <CreateMenu onClose={() => close('createOpen')} />}
        <CameraEffectsPanel open={effectsOpen} onClose={() => close('effectsOpen')} />
      </div>
      <SceneDock />
      <ExportDialog />
      <SettingsDialog open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}
