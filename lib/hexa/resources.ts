import * as THREE from 'three'
import type { LightType, PrimitiveType } from './types'

const geometries = new Map<PrimitiveType, THREE.BufferGeometry>()

/** Shared unit geometries: every mesh of the same primitive reuses one GPU buffer. */
export function getGeometry(type: PrimitiveType): THREE.BufferGeometry {
  let g = geometries.get(type)
  if (g) return g
  switch (type) {
    case 'box':
      g = new THREE.BoxGeometry(1, 1, 1)
      break
    case 'sphere':
      g = new THREE.SphereGeometry(0.5, 40, 24)
      break
    case 'cylinder':
      g = new THREE.CylinderGeometry(0.5, 0.5, 1, 40)
      break
    case 'cone':
      g = new THREE.ConeGeometry(0.5, 1, 40)
      break
    case 'plane':
      g = new THREE.PlaneGeometry(1, 1)
      break
    case 'torus':
      g = new THREE.TorusGeometry(0.4, 0.15, 20, 48)
      break
    case 'torusKnot':
      g = new THREE.TorusKnotGeometry(0.35, 0.12, 120, 16)
      break
    case 'capsule':
      g = new THREE.CapsuleGeometry(0.3, 0.5, 8, 24)
      break
    case 'icosahedron':
      g = new THREE.IcosahedronGeometry(0.5, 1)
      break
    case 'dodecahedron':
      g = new THREE.DodecahedronGeometry(0.5)
      break
  }
  geometries.set(type, g)
  return g
}

export type IconKind = LightType | 'camera'

const icons = new Map<IconKind, THREE.CanvasTexture>()

function drawSun(ctx: CanvasRenderingContext2D, c: number) {
  const glow = ctx.createRadialGradient(c, c, 4, c, c, c)
  glow.addColorStop(0, 'rgba(255,236,140,0.95)')
  glow.addColorStop(0.35, 'rgba(255,214,90,0.45)')
  glow.addColorStop(1, 'rgba(255,200,60,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ffe27a'
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(c + Math.cos(a) * 44, c + Math.sin(a) * 44)
    ctx.lineTo(c + Math.cos(a) * 60, c + Math.sin(a) * 60)
    ctx.stroke()
  }
  ctx.fillStyle = '#fff3b8'
  ctx.beginPath()
  ctx.arc(c, c, 28, 0, Math.PI * 2)
  ctx.fill()
}

function drawBulb(ctx: CanvasRenderingContext2D, c: number) {
  ctx.fillStyle = 'rgba(255,230,150,0.25)'
  ctx.beginPath()
  ctx.arc(c, c - 8, 46, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffe9a8'
  ctx.beginPath()
  ctx.arc(c, c - 10, 30, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#c9d2dc'
  ctx.fillRect(c - 15, c + 18, 30, 22)
  ctx.fillStyle = '#8b97a6'
  ctx.fillRect(c - 15, c + 26, 30, 4)
  ctx.fillRect(c - 15, c + 34, 30, 4)
}

function drawSpot(ctx: CanvasRenderingContext2D, c: number) {
  ctx.fillStyle = 'rgba(255,230,150,0.3)'
  ctx.beginPath()
  ctx.moveTo(c - 14, c - 4)
  ctx.lineTo(c - 50, c + 56)
  ctx.lineTo(c + 50, c + 56)
  ctx.lineTo(c + 14, c - 4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#d6dde6'
  ctx.beginPath()
  ctx.moveTo(c - 24, c - 40)
  ctx.lineTo(c + 24, c - 40)
  ctx.lineTo(c + 16, c)
  ctx.lineTo(c - 16, c)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffe9a8'
  ctx.fillRect(c - 16, c - 4, 32, 8)
}

function drawAmbient(ctx: CanvasRenderingContext2D, c: number) {
  ctx.strokeStyle = '#ffe9a8'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(c, c, 40, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([8, 10])
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(c, c, 56, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = 'rgba(255,233,168,0.6)'
  ctx.beginPath()
  ctx.arc(c, c, 20, 0, Math.PI * 2)
  ctx.fill()
}

function drawCamera(ctx: CanvasRenderingContext2D, c: number) {
  ctx.fillStyle = '#e4e9ef'
  ctx.strokeStyle = '#e4e9ef'
  ctx.lineWidth = 6
  // Two film reels.
  ctx.beginPath()
  ctx.arc(c - 22, c - 30, 18, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(c + 20, c - 30, 18, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(c - 22, c - 30, 5, 0, Math.PI * 2)
  ctx.arc(c + 20, c - 30, 5, 0, Math.PI * 2)
  ctx.fill()
  // Body.
  ctx.beginPath()
  ctx.roundRect(c - 46, c - 8, 64, 42, 6)
  ctx.fill()
  // Lens hood.
  ctx.beginPath()
  ctx.moveTo(c + 20, c + 4)
  ctx.lineTo(c + 50, c - 10)
  ctx.lineTo(c + 50, c + 36)
  ctx.lineTo(c + 20, c + 22)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#b5e23a'
  ctx.beginPath()
  ctx.arc(c - 30, c + 4, 4, 0, Math.PI * 2)
  ctx.fill()
}

export function getIconTexture(kind: IconKind): THREE.CanvasTexture {
  let tex = icons.get(kind)
  if (tex) return tex
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const c = size / 2
  if (kind === 'directional') drawSun(ctx, c)
  else if (kind === 'point') drawBulb(ctx, c)
  else if (kind === 'spot') drawSpot(ctx, c)
  else if (kind === 'ambient') drawAmbient(ctx, c)
  else drawCamera(ctx, c)
  tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  icons.set(kind, tex)
  return tex
}

const gradientCache = new Map<string, THREE.CanvasTexture>()

export function getGradientTexture(top: string, bottom: string) {
  const key = `${top}|${bottom}`
  let tex = gradientCache.get(key)
  if (tex) return tex
  gradientCache.forEach((t) => t.dispose())
  gradientCache.clear()
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 4, 256)
  tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  gradientCache.set(key, tex)
  return tex
}
