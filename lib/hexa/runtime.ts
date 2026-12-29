import type * as THREE from 'three'

/**
 * Mutable, non-reactive runtime state shared between the R3F scene and DOM UI.
 * High-frequency values (playhead time, dragged object) live here instead of React
 * state so playback and scrubbing never trigger component re-renders.
 */
export interface RegisteredObject {
  root: THREE.Object3D
  applyValue?: (value: number) => void
  camera?: THREE.PerspectiveCamera
}

type TimeListener = (time: number) => void

class HexaRuntime {
  time = 0
  playing = false
  /** When set, playback repeats this part of the timeline. */
  range: { start: number; end: number } | null = null
  draggingId: string | null = null
  lastGizmoUp = 0
  exporting = false
  dirty = true
  objects = new Map<string, RegisteredObject>()
  helpers = new Set<THREE.Object3D>()
  invalidate: () => void = () => {}
  gl: THREE.WebGLRenderer | null = null
  scene: THREE.Scene | null = null
  editorCamera: THREE.PerspectiveCamera | null = null
  controls: { target: THREE.Vector3; update: () => void } | null = null
  thumbnailRequest: ((url: string) => void) | null = null
  viewListener: ((camera: THREE.Camera) => void) | null = null
  fpsListener: ((fps: number) => void) | null = null

  private timeListeners = new Set<TimeListener>()
  private registryListeners = new Set<() => void>()

  setTime(time: number) {
    this.time = time
    this.dirty = true
    this.timeListeners.forEach((l) => l(time))
    this.invalidate()
  }

  onTime(listener: TimeListener) {
    this.timeListeners.add(listener)
    listener(this.time)
    return () => {
      this.timeListeners.delete(listener)
    }
  }

  register(id: string, entry: RegisteredObject) {
    this.objects.set(id, entry)
    this.dirty = true
    this.registryListeners.forEach((l) => l())
    this.invalidate()
  }

  unregister(id: string, root: THREE.Object3D) {
    if (this.objects.get(id)?.root === root) this.objects.delete(id)
    this.registryListeners.forEach((l) => l())
  }

  onRegistry(listener: () => void) {
    this.registryListeners.add(listener)
    return () => {
      this.registryListeners.delete(listener)
    }
  }

  markDirty() {
    this.dirty = true
    this.invalidate()
  }

  /** Temporarily hides editor-only helpers (grid, icons, gizmos) for clean renders. */
  hideHelpers() {
    const restore: THREE.Object3D[] = []
    this.helpers.forEach((h) => {
      if (h.visible) {
        h.visible = false
        restore.push(h)
      }
    })
    return () => restore.forEach((h) => (h.visible = true))
  }

  captureThumbnail(): Promise<string | undefined> {
    if (!this.gl) return Promise.resolve(undefined)
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.thumbnailRequest = null
        resolve(undefined)
      }, 1500)
      this.thumbnailRequest = (url) => {
        clearTimeout(timeout)
        resolve(url)
      }
      this.invalidate()
    })
  }

  reset() {
    this.time = 0
    this.playing = false
    this.range = null
    this.draggingId = null
    this.objects.clear()
    this.helpers.clear()
    this.dirty = true
  }
}

export const runtime = new HexaRuntime()
