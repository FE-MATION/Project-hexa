import { create } from 'zustand'
import { DEFAULT_CURVE } from './easing'
import { snapToFrame } from './animation'
import { uid } from './defaults'
import { runtime } from './runtime'
import type {
  Curve,
  EditorMode,
  Keyframe,
  Pose,
  Project,
  SceneObject,
  SceneSettings,
  TransformTool,
} from './types'

interface Snapshot {
  objects: SceneObject[]
  scene: SceneSettings
}

export type SaveState = 'saved' | 'dirty' | 'saving'

interface EditorState {
  screen: 'home' | 'editor'
  projectId: string | null
  projectName: string
  createdAt: number
  objects: SceneObject[]
  scene: SceneSettings
  selectedId: string | null
  selectedKeyId: string | null
  mode: EditorMode
  tool: TransformTool
  playing: boolean
  loop: boolean
  autoKey: boolean
  pxPerSec: number
  outlinerOpen: boolean
  inspectorOpen: boolean
  cameraPreview: boolean
  /** Viewport shows what the render camera sees. */
  cameraView: boolean
  createOpen: boolean
  effectsOpen: boolean
  curveEditorOpen: boolean
  exportOpen: boolean
  settingsOpen: boolean
  saveState: SaveState
  past: Snapshot[]
  future: Snapshot[]
  historyKey: string | null
  historyAt: number

  openProject: (p: Project) => void
  closeProject: () => void
  getProject: () => Project
  setProjectName: (name: string) => void
  markSaved: (state: SaveState) => void

  addObject: (obj: SceneObject) => void
  updateObject: (id: string, patch: Partial<SceneObject>, historyKey?: string) => void
  removeObject: (id: string) => void
  duplicateObject: (id: string) => void
  select: (id: string | null) => void
  updateScene: (patch: Partial<SceneSettings>, historyKey?: string) => void

  setMode: (m: EditorMode) => void
  setTool: (t: TransformTool) => void
  setPlaying: (p: boolean) => void
  toggleLoop: () => void
  toggleAutoKey: () => void
  setPxPerSec: (v: number) => void
  setPanel: (patch: Partial<Pick<EditorState, 'outlinerOpen' | 'inspectorOpen' | 'cameraPreview' | 'cameraView' | 'createOpen' | 'effectsOpen' | 'curveEditorOpen' | 'exportOpen' | 'settingsOpen'>>) => void

  setKeyframeAt: (objId: string, time: number, pose: Pose) => string
  /** Inserts keys as one undo step, replacing keys on the same frames. */
  pasteKeyframes: (objId: string, keys: Keyframe[]) => void
  updateKeyframe: (objId: string, keyId: string, patch: Partial<Keyframe>, historyKey?: string) => void
  removeKeyframe: (objId: string, keyId: string) => void
  setCurve: (objId: string, keyId: string, curve: Curve, historyKey?: string) => void
  setAllCurves: (objId: string, curve: Curve) => void
  selectKey: (objId: string, keyId: string | null) => void

  undo: () => void
  redo: () => void
}

const sortKeys = (keys: Keyframe[]) => [...keys].sort((a, b) => a.time - b.time)

export const useEditor = create<EditorState>()((set, get) => {
  /** Records an undo step. Consecutive edits with the same key within a short window merge. */
  const record = (key?: string) => {
    const s = get()
    const now = performance.now()
    if (key && s.historyKey === key && now - s.historyAt < 800) {
      set({ historyAt: now })
      return
    }
    set({
      past: [...s.past.slice(-49), { objects: s.objects, scene: s.scene }],
      future: [],
      historyKey: key ?? null,
      historyAt: now,
    })
  }

  const changed = () => {
    runtime.markDirty()
    return { saveState: 'dirty' as SaveState }
  }

  const mapObject = (id: string, fn: (o: SceneObject) => SceneObject) =>
    get().objects.map((o) => (o.id === id ? fn(o) : o))

  return {
    screen: 'home',
    projectId: null,
    projectName: '',
    createdAt: 0,
    objects: [],
    scene: {} as SceneSettings,
    selectedId: null,
    selectedKeyId: null,
    mode: 'modeling',
    tool: 'translate',
    playing: false,
    loop: true,
    autoKey: true,
    pxPerSec: 120,
    outlinerOpen: true,
    inspectorOpen: true,
    cameraPreview: true,
    cameraView: false,
    createOpen: false,
    effectsOpen: false,
    curveEditorOpen: false,
    exportOpen: false,
    settingsOpen: false,
    saveState: 'saved',
    past: [],
    future: [],
    historyKey: null,
    historyAt: 0,

    openProject: (p) => {
      runtime.reset()
      const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px) and (min-height: 561px)').matches
      set({
        screen: 'editor',
        projectId: p.id,
        projectName: p.name,
        createdAt: p.createdAt,
        objects: p.objects.map((o) => ({ ...o, keyframes: sortKeys(o.keyframes ?? []) })),
        scene: p.scene,
        selectedId: null,
        selectedKeyId: null,
        mode: 'modeling',
        playing: false,
        past: [],
        future: [],
        saveState: 'saved',
        outlinerOpen: wide,
        inspectorOpen: wide,
        cameraView: false,
        createOpen: false,
        effectsOpen: false,
        curveEditorOpen: false,
        exportOpen: false,
      })
    },
    closeProject: () => {
      runtime.playing = false
      set({ screen: 'home', playing: false, projectId: null })
    },
    getProject: () => {
      const s = get()
      return {
        id: s.projectId ?? uid('prj'),
        name: s.projectName || 'Untitled',
        version: 1,
        createdAt: s.createdAt || Date.now(),
        updatedAt: Date.now(),
        objects: s.objects,
        scene: s.scene,
      }
    },
    setProjectName: (name) => set({ projectName: name, saveState: 'dirty' }),
    markSaved: (saveState) => set({ saveState }),

    addObject: (obj) => {
      record()
      set({ objects: [...get().objects, obj], selectedId: obj.id, selectedKeyId: null, ...changed() })
      if (obj.kind === 'camera' && !get().scene.activeCameraId) {
        set({ scene: { ...get().scene, activeCameraId: obj.id } })
      }
    },
    updateObject: (id, patch, historyKey) => {
      record(historyKey)
      set({ objects: mapObject(id, (o) => ({ ...o, ...patch })), ...changed() })
    },
    removeObject: (id) => {
      record()
      const s = get()
      const scene = s.scene.activeCameraId === id ? { ...s.scene, activeCameraId: null } : s.scene
      set({
        objects: s.objects.filter((o) => o.id !== id),
        selectedId: s.selectedId === id ? null : s.selectedId,
        selectedKeyId: s.selectedId === id ? null : s.selectedKeyId,
        scene,
        ...changed(),
      })
    },
    duplicateObject: (id) => {
      const src = get().objects.find((o) => o.id === id)
      if (!src) return
      const copy: SceneObject = structuredClone(src)
      copy.id = uid('obj')
      copy.name = `${src.name} copy`
      copy.position = [src.position[0] + 1, src.position[1], src.position[2]]
      copy.keyframes = copy.keyframes.map((k) => ({ ...k, id: uid('key') }))
      get().addObject(copy)
    },
    select: (id) => set({ selectedId: id, selectedKeyId: null }),
    updateScene: (patch, historyKey) => {
      record(historyKey)
      set({ scene: { ...get().scene, ...patch }, ...changed() })
    },

    setMode: (mode) => {
      runtime.playing = false
      set({ mode, playing: false, curveEditorOpen: false, selectedKeyId: null })
      runtime.markDirty()
    },
    setTool: (tool) => set({ tool }),
    setPlaying: (playing) => {
      if (playing && !get().loop && runtime.time >= get().scene.duration - 1e-3) runtime.setTime(0)
      runtime.playing = playing
      set({ playing })
      if (!playing) runtime.setTime(snapToFrame(runtime.time, get().scene.fps))
      runtime.markDirty()
    },
    toggleLoop: () => set({ loop: !get().loop }),
    toggleAutoKey: () => set({ autoKey: !get().autoKey }),
    setPxPerSec: (v) => set({ pxPerSec: Math.min(600, Math.max(30, v)) }),
    setPanel: (patch) => set(patch),

    setKeyframeAt: (objId, time, pose) => {
      record()
      const fps = get().scene.fps
      const tolerance = 0.5 / fps
      let keyId = ''
      const objects = mapObject(objId, (o) => {
        const existing = o.keyframes.find((k) => Math.abs(k.time - time) < tolerance)
        const values = {
          position: [...pose.position] as Keyframe['position'],
          rotation: [...pose.rotation] as Keyframe['rotation'],
          scale: [...pose.scale] as Keyframe['scale'],
          value: pose.value,
        }
        if (existing) {
          keyId = existing.id
          return { ...o, keyframes: o.keyframes.map((k) => (k.id === existing.id ? { ...k, ...values } : k)) }
        }
        keyId = uid('key')
        const key: Keyframe = { id: keyId, time, ...values, curve: { ...DEFAULT_CURVE } }
        return { ...o, keyframes: sortKeys([...o.keyframes, key]) }
      })
      set({ objects, selectedId: objId, selectedKeyId: keyId, ...changed() })
      return keyId
    },
    pasteKeyframes: (objId, keys) => {
      record()
      const tolerance = 0.5 / get().scene.fps
      set({
        objects: mapObject(objId, (o) => ({
          ...o,
          keyframes: sortKeys([...o.keyframes.filter((old) => !keys.some((k) => Math.abs(k.time - old.time) < tolerance)), ...keys]),
        })),
        selectedId: objId,
        selectedKeyId: keys[0]?.id ?? null,
        ...changed(),
      })
    },
    updateKeyframe: (objId, keyId, patch, historyKey) => {
      record(historyKey)
      set({
        objects: mapObject(objId, (o) => ({
          ...o,
          keyframes: sortKeys(o.keyframes.map((k) => (k.id === keyId ? { ...k, ...patch } : k))),
        })),
        ...changed(),
      })
    },
    removeKeyframe: (objId, keyId) => {
      record()
      set({
        objects: mapObject(objId, (o) => ({ ...o, keyframes: o.keyframes.filter((k) => k.id !== keyId) })),
        selectedKeyId: get().selectedKeyId === keyId ? null : get().selectedKeyId,
        ...changed(),
      })
    },
    setCurve: (objId, keyId, curve, historyKey) => get().updateKeyframe(objId, keyId, { curve }, historyKey),
    setAllCurves: (objId, curve) => {
      record()
      set({
        objects: mapObject(objId, (o) => ({ ...o, keyframes: o.keyframes.map((k) => ({ ...k, curve: { ...curve } })) })),
        ...changed(),
      })
    },
    selectKey: (objId, keyId) => set({ selectedId: objId, selectedKeyId: keyId }),

    undo: () => {
      const s = get()
      const prev = s.past[s.past.length - 1]
      if (!prev) return
      set({
        past: s.past.slice(0, -1),
        future: [{ objects: s.objects, scene: s.scene }, ...s.future],
        objects: prev.objects,
        scene: prev.scene,
        historyKey: null,
        selectedId: prev.objects.some((o) => o.id === s.selectedId) ? s.selectedId : null,
        ...changed(),
      })
    },
    redo: () => {
      const s = get()
      const next = s.future[0]
      if (!next) return
      set({
        future: s.future.slice(1),
        past: [...s.past, { objects: s.objects, scene: s.scene }],
        objects: next.objects,
        scene: next.scene,
        historyKey: null,
        ...changed(),
      })
    },
  }
})

export const useSelectedObject = () =>
  useEditor((s) => (s.selectedId ? s.objects.find((o) => o.id === s.selectedId) ?? null : null))
