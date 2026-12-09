import type * as THREE from 'three'
import { baseValue, createPose, evaluatePose } from './animation'
import { runtime } from './runtime'
import { useEditor } from './store'
import type { EditorMode, SceneObject } from './types'

const pose = createPose()

/**
 * Writes the current pose of every object straight onto its Object3D.
 * Runs inside the render loop so animation playback never touches React state.
 */
export function applyAnimation(time: number, mode: EditorMode, objects: SceneObject[], skipId: string | null) {
  for (let i = 0; i < objects.length; i++) {
    const obj = objects[i]
    if (obj.id === skipId) continue
    const entry = runtime.objects.get(obj.id)
    if (!entry) continue
    const root = entry.root
    if (mode === 'animation' && obj.keyframes.length > 0) {
      evaluatePose(obj, time, pose)
      root.position.set(pose.position[0], pose.position[1], pose.position[2])
      root.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2])
      root.scale.set(pose.scale[0], pose.scale[1], pose.scale[2])
      entry.applyValue?.(pose.value)
    } else {
      root.position.set(obj.position[0], obj.position[1], obj.position[2])
      root.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2])
      root.scale.set(obj.scale[0], obj.scale[1], obj.scale[2])
      entry.applyValue?.(baseValue(obj))
    }
  }
}

export function getActiveCameraId(): string | null {
  const s = useEditor.getState()
  if (s.scene.activeCameraId && s.objects.some((o) => o.id === s.scene.activeCameraId)) return s.scene.activeCameraId
  return s.objects.find((o) => o.kind === 'camera')?.id ?? null
}

export function getSceneCamera(id: string | null): THREE.PerspectiveCamera | null {
  if (!id) return null
  return runtime.objects.get(id)?.camera ?? null
}
