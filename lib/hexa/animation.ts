import { evaluateCurve } from './easing'
import type { Keyframe, Pose, SceneObject, Vec3 } from './types'

export function baseValue(obj: SceneObject): number {
  if (obj.mesh) return obj.mesh.opacity
  if (obj.light) return obj.light.intensity
  if (obj.camera) return obj.camera.fov
  return 1
}

export function valueLabel(obj: SceneObject): string | null {
  if (obj.mesh) return 'Opacity'
  if (obj.light) return 'Intensity'
  if (obj.camera) return 'Field of view'
  return null
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function lerp3(a: Vec3, b: Vec3, t: number, out: Vec3): Vec3 {
  out[0] = lerp(a[0], b[0], t)
  out[1] = lerp(a[1], b[1], t)
  out[2] = lerp(a[2], b[2], t)
  return out
}

function poseFromKey(k: Keyframe, out: Pose): Pose {
  out.position[0] = k.position[0]
  out.position[1] = k.position[1]
  out.position[2] = k.position[2]
  out.rotation[0] = k.rotation[0]
  out.rotation[1] = k.rotation[1]
  out.rotation[2] = k.rotation[2]
  out.scale[0] = k.scale[0]
  out.scale[1] = k.scale[1]
  out.scale[2] = k.scale[2]
  out.value = k.value
  return out
}

export function createPose(): Pose {
  return { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], value: 1 }
}

export function basePose(obj: SceneObject, out: Pose = createPose()): Pose {
  out.position = [...obj.position]
  out.rotation = [...obj.rotation]
  out.scale = [...obj.scale]
  out.value = baseValue(obj)
  return out
}

/** Keyframes are kept sorted by time in the store. Writes into `out` to avoid allocations per frame. */
export function evaluatePose(obj: SceneObject, time: number, out: Pose): Pose {
  const keys = obj.keyframes
  if (keys.length === 0) return basePose(obj, out)
  if (time <= keys[0].time) return poseFromKey(keys[0], out)
  const last = keys[keys.length - 1]
  if (time >= last.time) return poseFromKey(last, out)
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time
      if (span <= 1e-6) return poseFromKey(b, out)
      const e = evaluateCurve(a.curve, (time - a.time) / span)
      lerp3(a.position, b.position, e, out.position)
      lerp3(a.rotation, b.rotation, e, out.rotation)
      lerp3(a.scale, b.scale, e, out.scale)
      out.value = lerp(a.value, b.value, e)
      return out
    }
  }
  return poseFromKey(last, out)
}

export function snapToFrame(time: number, fps: number) {
  return Math.max(0, Math.round(time * fps) / fps)
}

export function formatTime(time: number, fps: number) {
  const total = Math.max(0, time)
  const sec = Math.floor(total + 1e-6)
  const frame = Math.round((total - sec) * fps) % fps
  const mm = Math.floor(sec / 60)
  const ss = sec % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(frame).padStart(2, '0')}`
}
