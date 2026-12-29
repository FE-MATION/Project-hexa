/**
 * Estimates what this device can handle from what the browser reveals.
 * It is a guess, not a benchmark: the FPS meter and a test export have the last word.
 */
export type DeviceTier = 'unsupported' | 'light' | 'medium' | 'strong'

export interface DeviceReport {
  tier: DeviceTier
  /** GB, rounded down by the browser. Only Chromium reports it. */
  memory?: number
  cores?: number
  gpu?: string
  webgl2: boolean
  mp4: boolean
}

export const TIER_PRESETS = {
  light: { label: 'Light', maxDpr: 1, antialias: false, shadows: false, resolution: '854x480', fps: 24 },
  medium: { label: 'Medium', maxDpr: 1.5, antialias: true, shadows: true, resolution: '1280x720', fps: 30 },
  strong: { label: 'Strong', maxDpr: 2, antialias: true, shadows: true, resolution: '1920x1080', fps: 30 },
} as const

export const presetFor = (tier: DeviceTier) => TIER_PRESETS[tier === 'unsupported' ? 'light' : tier]

function classify({ memory, cores, gpu, webgl2 }: Omit<DeviceReport, 'tier' | 'mp4'>): DeviceTier {
  if (!webgl2) return 'unsupported'
  // Software rendering means no usable graphics chip.
  if (gpu && /swiftshader|llvmpipe|software/i.test(gpu)) return 'light'
  if (memory !== undefined && memory <= 3) return 'light'
  if ((memory !== undefined && memory <= 6) || (cores !== undefined && cores <= 4)) return 'medium'
  // Without a memory figure (Safari, Firefox) stay in the middle.
  return memory === undefined ? 'medium' : 'strong'
}

let cached: DeviceReport | null = null

export function checkDevice(): DeviceReport {
  if (cached) return cached
  const nav = navigator as Navigator & { deviceMemory?: number }
  const gl = document.createElement('canvas').getContext('webgl2')
  let gpu: string | undefined
  if (gl) {
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    // Free the probe context right away; phones allow only a few.
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  const facts = { memory: nav.deviceMemory, cores: nav.hardwareConcurrency || undefined, gpu, webgl2: Boolean(gl) }
  cached = { ...facts, mp4: 'VideoEncoder' in window, tier: classify(facts) }
  return cached
}
