import { createPose, evaluatePose } from './animation'
import { importModelFile } from './assets'
import { createCamera, createLight, createPrimitive, uid } from './defaults'
import { runtime } from './runtime'
import { putLibraryItem, saveProject } from './storage'
import { useEditor } from './store'
import type { LightType, PrimitiveType, SceneObject, Vec3 } from './types'

/** Places new objects at the orbit target so they appear where the user is looking. */
function placeAtFocus(obj: SceneObject) {
  const t = runtime.controls?.target
  if (!t || obj.kind === 'light' || obj.kind === 'camera') return obj
  obj.position = [Math.round(t.x * 4) / 4, obj.position[1], Math.round(t.z * 4) / 4]
  return obj
}

export const addPrimitive = (p: PrimitiveType) => useEditor.getState().addObject(placeAtFocus(createPrimitive(p)))
export const addLight = (t: LightType) => useEditor.getState().addObject(createLight(t))

export function addCameraFromView() {
  const cam = runtime.editorCamera
  const obj = createCamera()
  if (cam) {
    obj.position = cam.position.toArray() as Vec3
    obj.rotation = [cam.rotation.x, cam.rotation.y, cam.rotation.z]
  }
  useEditor.getState().addObject(obj)
}

export async function importModel(file: File) {
  const obj = await importModelFile(file)
  useEditor.getState().addObject(placeAtFocus(obj))
  return obj
}

export async function saveObjectToLibrary(obj: SceneObject) {
  const copy: SceneObject = structuredClone(obj)
  copy.keyframes = []
  await putLibraryItem({ id: uid('lib'), name: obj.name, createdAt: Date.now(), object: copy })
}

export function insertLibraryObject(obj: SceneObject) {
  const copy: SceneObject = structuredClone(obj)
  copy.id = uid('obj')
  copy.keyframes = []
  useEditor.getState().addObject(placeAtFocus(copy))
}

const pose = createPose()

/** Adds/updates a keyframe for the object at the playhead using its current on-screen pose. */
export function keyCurrentPose(id: string) {
  const s = useEditor.getState()
  const obj = s.objects.find((o) => o.id === id)
  if (!obj) return
  const time = Math.round(runtime.time * s.scene.fps) / s.scene.fps
  evaluatePose(obj, time, pose)
  const root = runtime.objects.get(id)?.root
  const position = root ? (root.position.toArray() as Vec3) : pose.position
  const rotation: Vec3 = root ? [root.rotation.x, root.rotation.y, root.rotation.z] : pose.rotation
  const scale = root ? (root.scale.toArray() as Vec3) : pose.scale
  s.setKeyframeAt(id, time, { position, rotation, scale, value: pose.value })
}

export async function saveCurrentProject(withThumbnail = true) {
  const s = useEditor.getState()
  if (!s.projectId) return
  s.markSaved('saving')
  const thumb = withThumbnail ? await runtime.captureThumbnail() : undefined
  try {
    saveProject(useEditor.getState().getProject(), thumb)
    useEditor.getState().markSaved('saved')
    return true
  } catch {
    useEditor.getState().markSaved('dirty')
    return false
  }
}
