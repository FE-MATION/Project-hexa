import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface HexaSettings {
  maxDpr: number
  antialias: boolean
  shadows: boolean
  showGrid: boolean
  showIcons: boolean
  showFps: boolean
  autosave: boolean
  snap: boolean
  gizmoSpace: 'world' | 'local'
  defaultFps: number
  defaultDuration: number
}

interface SettingsState extends HexaSettings {
  update: (patch: Partial<HexaSettings>) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      maxDpr: 1.5,
      antialias: true,
      shadows: true,
      showGrid: true,
      showIcons: true,
      showFps: false,
      autosave: true,
      snap: false,
      gizmoSpace: 'world',
      defaultFps: 30,
      defaultDuration: 5,
      update: (patch) => set(patch),
    }),
    { name: 'hexa:settings' },
  ),
)
