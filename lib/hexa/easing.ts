import type { Curve, CurveType } from './types'

export const CURVE_PRESETS: Record<Exclude<CurveType, 'bezier'>, Omit<Curve, 'type'>> = {
  linear: { x1: 0, y1: 0, x2: 1, y2: 1 },
  easeIn: { x1: 0.42, y1: 0, x2: 1, y2: 1 },
  easeOut: { x1: 0, y1: 0, x2: 0.58, y2: 1 },
  easeInOut: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
}

export const CURVE_LABELS: Record<CurveType, string> = {
  linear: 'Linear',
  easeIn: 'Ease In',
  easeOut: 'Ease Out',
  easeInOut: 'Ease In Out',
  bezier: 'Bezier',
}

export function presetCurve(type: Exclude<CurveType, 'bezier'>): Curve {
  return { type, ...CURVE_PRESETS[type] }
}

export const DEFAULT_CURVE: Curve = presetCurve('easeInOut')

function sampleBezier(a1: number, a2: number, t: number) {
  const u = 1 - t
  return 3 * u * u * t * a1 + 3 * u * t * t * a2 + t * t * t
}

function sampleBezierDerivative(a1: number, a2: number, t: number) {
  const u = 1 - t
  return 3 * u * u * a1 + 6 * u * t * (a2 - a1) + 3 * t * t * (1 - a2)
}

/** Solves a CSS-style cubic bezier for progress x in [0,1]. y may overshoot outside [0,1]. */
export function evaluateCurve(curve: Curve, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  if (curve.type === 'linear') return x
  const { x1, y1, x2, y2 } = curve
  let t = x
  for (let i = 0; i < 6; i++) {
    const err = sampleBezier(x1, x2, t) - x
    if (Math.abs(err) < 1e-5) return sampleBezier(y1, y2, t)
    const d = sampleBezierDerivative(x1, x2, t)
    if (Math.abs(d) < 1e-6) break
    t -= err / d
  }
  let lo = 0
  let hi = 1
  t = x
  for (let i = 0; i < 24; i++) {
    const v = sampleBezier(x1, x2, t)
    if (Math.abs(v - x) < 1e-5) break
    if (v < x) lo = t
    else hi = t
    t = (lo + hi) / 2
  }
  return sampleBezier(y1, y2, t)
}
