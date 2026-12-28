import { useEditor } from './store'

/** Screens big enough to keep the object list and inspector docked beside the viewport. Mirrors `dock:` in globals.css. */
export const DOCK_QUERY = '(min-width: 1024px) and (min-height: 561px)'

export type PanelName = 'outlinerOpen' | 'inspectorOpen' | 'createOpen' | 'effectsOpen'

/** Opens or closes a panel. On small screens only one panel is visible at a time. */
export function togglePanel(name: PanelName) {
  const s = useEditor.getState()
  const open = !s[name]
  if (!open) return s.setPanel({ [name]: false })
  const docked = window.matchMedia(DOCK_QUERY).matches
  s.setPanel({
    createOpen: false,
    effectsOpen: false,
    ...(docked ? {} : { outlinerOpen: false, inspectorOpen: false }),
    // Effects belong to the camera, so show what it sees while editing them.
    ...(name === 'effectsOpen' ? { cameraView: true } : {}),
    [name]: true,
  })
}
