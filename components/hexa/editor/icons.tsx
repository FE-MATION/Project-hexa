import {
  Box,
  Camera,
  Circle,
  Cone,
  Cylinder,
  Diamond,
  Hexagon,
  Lightbulb,
  Package,
  Pill,
  Square,
  Sun,
  SunDim,
  Torus,
  Flashlight,
  Infinity as InfinityIcon,
} from 'lucide-react'
import type { LightType, PrimitiveType, SceneObject } from '@/lib/hexa/types'

const P: Record<PrimitiveType, typeof Box> = {
  box: Box,
  sphere: Circle,
  cylinder: Cylinder,
  cone: Cone,
  plane: Square,
  torus: Torus,
  torusKnot: InfinityIcon,
  capsule: Pill,
  icosahedron: Diamond,
  dodecahedron: Hexagon,
}

const L: Record<LightType, typeof Box> = {
  directional: Sun,
  point: Lightbulb,
  spot: Flashlight,
  ambient: SunDim,
}

export function PrimitiveIcon({ type, className = 'size-5' }: { type: PrimitiveType; className?: string }) {
  const I = P[type] ?? Box
  return <I className={className} aria-hidden="true" />
}

export function LightIcon({ type, className = 'size-5' }: { type: LightType; className?: string }) {
  const I = L[type] ?? Lightbulb
  return <I className={className} aria-hidden="true" />
}

export function ObjectIcon({ obj, className = 'size-4' }: { obj: SceneObject; className?: string }) {
  if (obj.kind === 'mesh' && obj.mesh) return <PrimitiveIcon type={obj.mesh.primitive} className={className} />
  if (obj.kind === 'light' && obj.light) return <LightIcon type={obj.light.type} className={className} />
  if (obj.kind === 'camera') return <Camera className={className} aria-hidden="true" />
  return <Package className={className} aria-hidden="true" />
}
