import { create } from 'zustand'
import { baseValue } from './animation'
import { uid } from './defaults'
import { useEditor } from './store'
import type { Keyframe, ObjectKind, SceneObject, Vec3 } from './types'

interface Clip {
  sourceId: string
  kind: ObjectKind
  /** Key times are relative to the first copied key. */
  keys: Keyframe[]
}

export const useKeyClipboard = create<{ clip: Clip | null }>(() => ({ clip: null }))

export function copyKeys(obj: SceneObject, keys: Keyframe[]) {
  if (!keys.length) return
  const start = keys[0].time
  useKeyClipboard.setState({
    clip: { sourceId: obj.id, kind: obj.kind, keys: structuredClone(keys).map((k) => ({ ...k, time: k.time - start })) },
  })
}

/**
 * Pastes at `time`. On a different object the movement is kept but starts from
 * where that object is, so it does not jump on top of the source.
 */
export function pasteKeys(target: SceneObject, time: number): { pasted: number; skipped: number } {
  const clip = useKeyClipboard.getState().clip
  if (!clip) return { pasted: 0, skipped: 0 }
  const { fps, duration } = useEditor.getState().scene
  const first = clip.keys[0]
  const same = target.id === clip.sourceId
  const keys = clip.keys
    .map((k) => ({
      ...structuredClone(k),
      id: uid('key'),
      time: Math.round((time + k.time) * fps) / fps,
      position: (same ? [...k.position] : k.position.map((v, i) => v - first.position[i] + target.position[i])) as Vec3,
      // Opacity, light intensity and field of view only make sense between objects of one kind.
      value: target.kind === clip.kind || (target.kind === 'model' && clip.kind === 'mesh') ? k.value : baseValue(target),
    }))
    .filter((k) => k.time <= duration + 1e-6)
  if (keys.length) useEditor.getState().pasteKeyframes(target.id, keys)
  return { pasted: keys.length, skipped: clip.keys.length - keys.length }
}
