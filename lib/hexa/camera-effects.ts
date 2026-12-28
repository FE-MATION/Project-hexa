import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type EffectValues = {
  brightness: number; contrast: number; saturation: number; sepia: number; grayscale: number
  hue: number; blur: number; vignette: number; grain: number; scanlines: number
  fisheye: number; glitch: number; rgbSplit: number
}
export type CameraPreset = { name: string; values: Partial<EffectValues> }

export const NEUTRAL_EFFECTS: EffectValues = { brightness:100, contrast:100, saturation:100, sepia:0, grayscale:0, hue:0, blur:0, vignette:0, grain:0, scanlines:0, fisheye:0, glitch:0, rgbSplit:0 }

export const cameraPresets: CameraPreset[] = [
  { name:'Original', values:{} },
  { name:'Cinematic', values:{ contrast:118, saturation:82, brightness:96, vignette:30 } },
  { name:'Vintage', values:{ sepia:32, contrast:108, saturation:78, grain:24, vignette:28 } },
  { name:'Warm', values:{ hue:-8, saturation:112, brightness:103 } },
  { name:'Cool', values:{ hue:18, saturation:92, contrast:106 } },
  { name:'Dreamy', values:{ brightness:110, contrast:88, saturation:108, blur:1 } },
  { name:'Horror', values:{ contrast:132, saturation:58, brightness:88, vignette:62, grain:18 } },
  { name:'Black & White', values:{ grayscale:100, contrast:115, vignette:18 } },
  { name:'Anime', values:{ saturation:145, contrast:122, brightness:104 } },
  { name:'VHS', values:{ saturation:125, contrast:108, hue:8, scanlines:35, glitch:12, grain:18, rgbSplit:3 } },
]

export function hasEffects(values: EffectValues | undefined): values is EffectValues {
  return !!values && (Object.keys(NEUTRAL_EFFECTS) as (keyof EffectValues)[]).some((k) => values[k] !== NEUTRAL_EFFECTS[k])
}

/** Filters saved by the previous version of the panel. */
function legacyFilters(): CameraPreset[] {
  try {
    return JSON.parse(localStorage.getItem('hexa-camera-filters') ?? '[]')
  } catch {
    return []
  }
}

/** "My Filters": shared across projects. The effects in use are stored on each camera. */
export const useSavedFilters = create<{ saved: CameraPreset[]; save: (name: string, values: EffectValues) => void; remove: (name: string) => void }>()(
  persist(
    (set) => ({
      saved: legacyFilters(),
      save: (name, values) => {
        const clean = name.trim().slice(0, 32)
        if (clean) set((s) => ({ saved: [...s.saved.filter((p) => p.name !== clean), { name: clean, values: { ...values } }] }))
      },
      remove: (name) => set((s) => ({ saved: s.saved.filter((p) => p.name !== name) })),
    }),
    { name: 'hexa:filters' },
  ),
)
