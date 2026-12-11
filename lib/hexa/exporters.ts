import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js'
import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { createPose, evaluatePose } from './animation'
import { applyAnimation, getSceneCamera } from './apply'
import { uid } from './defaults'
import { runtime } from './runtime'
import { saveProject, getAsset, putAsset } from './storage'
import { useEditor } from './store'
import type { ModelFormat, Project, SceneObject } from './types'

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function safeName(name: string) {
  return name.replace(/[^a-z0-9-_]+/gi, '_').replace(/^_+|_+$/g, '') || 'project-hexa'
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Reuse the viewport WebGL context during export instead of creating a second
 * full-size context. On mobile GPUs, two simultaneous WebGL contexts can use
 * a substantial amount of extra graphics memory.
 */
function acquireExportRenderer(width: number, height: number) {
  const renderer = runtime.gl
  if (!renderer) throw new Error('Viewport renderer is not ready')

  const previousSize = renderer.getSize(new THREE.Vector2())
  const previousPixelRatio = renderer.getPixelRatio()
  const previousScissorTest = renderer.getScissorTest()

  renderer.setScissorTest(false)
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)

  let restored = false
  return {
    renderer,
    restore: () => {
      if (restored) return
      restored = true
      renderer.setPixelRatio(previousPixelRatio)
      renderer.setSize(previousSize.x, previousSize.y, false)
      renderer.setScissorTest(previousScissorTest)
      runtime.markDirty()
    },
  }
}

function resolveCamera(cameraId: string | null, aspect: number) {
  const sceneCam = getSceneCamera(cameraId)
  if (sceneCam) {
    const prev = sceneCam.aspect
    sceneCam.aspect = aspect
    sceneCam.updateProjectionMatrix()
    return {
      camera: sceneCam,
      restore: () => {
        sceneCam.aspect = prev
        sceneCam.updateProjectionMatrix()
      },
    }
  }
  const editor = runtime.editorCamera
  if (!editor) throw new Error('Viewport is not ready')
  const cam = editor.clone()
  cam.aspect = aspect
  cam.updateProjectionMatrix()
  return { camera: cam, restore: () => {} }
}

export interface StillOptions {
  width: number
  height: number
  cameraId: string | null
  format: 'png' | 'jpeg'
}

export async function renderStill(opts: StillOptions): Promise<Blob> {
  const scene = runtime.scene
  if (!scene) throw new Error('Viewport is not ready')
  if (!Number.isFinite(opts.width) || !Number.isFinite(opts.height) || opts.width < 1 || opts.height < 1) {
    throw new Error('Invalid render dimensions')
  }

  const exportRenderer = acquireExportRenderer(opts.width, opts.height)
  const renderer = exportRenderer.renderer
  let restoreHelpers: (() => void) | null = null
  let restoreCamera: (() => void) | null = null
  runtime.exporting = true
  try {
    restoreHelpers = runtime.hideHelpers()
    const resolved = resolveCamera(opts.cameraId, opts.width / opts.height)
    restoreCamera = resolved.restore
    renderer.render(scene, resolved.camera)
    const mime = opts.format === 'png' ? 'image/png' : 'image/jpeg'
    return await new Promise<Blob>((resolve, reject) =>
      renderer.domElement.toBlob((b) => (b ? resolve(b) : reject(new Error('Render failed'))), mime, 0.92),
    )
  } finally {
    restoreCamera?.()
    restoreHelpers?.()
    exportRenderer.restore()
    runtime.exporting = false
    runtime.markDirty()
  }
}

function getVideoBitrate(width: number, height: number, fps: number) {
  // A conservative bitrate reduces encoder queues and the final in-memory MP4.
  // Users can still choose their output resolution; this only controls compression.
  const pixelsPerSecond = width * height * fps
  return Math.min(8_000_000, Math.max(1_000_000, Math.round(pixelsPerSecond * 0.045)))
}

export interface VideoOptions {
  width: number
  height: number
  fps: number
  cameraId: string | null
  onProgress: (p: number) => void
  signal: AbortSignal
}

export function videoFormat(): 'mp4' | 'webm' | null {
  if (typeof window === 'undefined') return null
  if ('VideoEncoder' in window) return 'mp4'
  if ('MediaRecorder' in window) return 'webm'
  return null
}

async function pickAvcCodec(width: number, height: number, fps: number) {
  const codecs = ['avc1.640028', 'avc1.4d0028', 'avc1.42002a', 'avc1.42001f']
  for (const codec of codecs) {
    try {
      const res = await VideoEncoder.isConfigSupported({ codec, width, height, framerate: fps, bitrate: 4e6 })
      if (res.supported) return codec
    } catch {
      // try next
    }
  }
  return null
}

export async function renderVideo(opts: VideoOptions): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const scene = runtime.scene
  if (!scene) throw new Error('Viewport is not ready')
  const width = Math.round(opts.width / 2) * 2
  const height = Math.round(opts.height / 2) * 2
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2) {
    throw new Error('Invalid video dimensions')
  }
  if (!Number.isFinite(opts.fps) || opts.fps < 1 || opts.fps > 60) {
    throw new Error('Frame rate must be between 1 and 60 FPS')
  }

  const { objects, scene: settings } = useEditor.getState()
  const frames = Math.max(1, Math.round(settings.duration * opts.fps))
  // VideoFrame reads the canvas immediately after render, so preserving the
  // drawing buffer is unnecessary here and costs additional GPU memory.
  const savedTime = runtime.time
  let renderer: THREE.WebGLRenderer | null = null
  let restoreExportRenderer: (() => void) | null = null
  let restoreHelpers: (() => void) | null = null
  let restoreCamera: (() => void) | null = null
  let encoder: VideoEncoder | null = null
  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  runtime.exporting = true

  const renderFrame = (i: number, camera: THREE.Camera) => {
    if (!renderer) throw new Error('Export renderer is not ready')
    applyAnimation(i / opts.fps, 'animation', objects, null)
    renderer.render(scene, camera)
  }

  try {
    const acquired = acquireExportRenderer(width, height)
    renderer = acquired.renderer
    restoreExportRenderer = acquired.restore
    restoreHelpers = runtime.hideHelpers()
    const resolved = resolveCamera(opts.cameraId, width / height)
    const camera = resolved.camera
    restoreCamera = resolved.restore

    const codec = 'VideoEncoder' in window ? await pickAvcCodec(width, height, opts.fps) : null
    if (codec) {
      const muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: { codec: 'avc', width, height, frameRate: opts.fps },
        // Keep MP4 metadata at the end; this avoids the extra in-memory pass
        // used by fastStart:'in-memory' and is preferable for constrained phones.
        fastStart: false,
      })
      let encodeError: unknown = null
      encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (e) => { encodeError = e },
      })
      const bitrate = getVideoBitrate(width, height, opts.fps)
      encoder.configure({ codec, width, height, framerate: opts.fps, bitrate })

      for (let i = 0; i < frames; i++) {
        if (opts.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
        if (encodeError) throw encodeError
        renderFrame(i, camera)
        const frame = new VideoFrame(renderer!.domElement, {
          timestamp: Math.round((i * 1e6) / opts.fps),
          duration: Math.round(1e6 / opts.fps),
        })
        try {
          encoder.encode(frame, { keyFrame: i % (opts.fps * 2) === 0 })
        } finally {
          frame.close()
        }

        // Keep only a small number of frames queued in the browser encoder.
        // This provides back-pressure on mobile devices with limited memory.
        while (encoder.encodeQueueSize > 1) {
          if (opts.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
          if (encodeError) throw encodeError
          await sleep(4)
        }
        opts.onProgress((i + 1) / frames)
        if (i % 2 === 0) await sleep(0)
      }

      await encoder.flush()
      if (opts.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
      if (encodeError) throw encodeError
      encoder.close()
      encoder = null
      muxer.finalize()
      // Construct the Blob only after the encoder has flushed and released its queue.
      return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4' }
    }

    if (!('MediaRecorder' in window) || !renderer || typeof renderer!.domElement.captureStream !== 'function') {
      throw new Error('Video recording is not supported in this browser')
    }
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) =>
      MediaRecorder.isTypeSupported(m),
    )
    if (!mime) throw new Error('Video recording is not supported in this browser')

    stream = renderer!.domElement.captureStream(0)
    const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined
    if (!track?.requestFrame) throw new Error('Manual video frame capture is not supported in this browser')
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: getVideoBitrate(width, height, opts.fps) })
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    const stopped = new Promise<void>((resolve) => { recorder!.onstop = () => resolve() })
    recorder.start()
    for (let i = 0; i < frames; i++) {
      if (opts.signal.aborted) {
        recorder.stop()
        await stopped
        throw new DOMException('Cancelled', 'AbortError')
      }
      const start = performance.now()
      renderFrame(i, camera)
      track.requestFrame()
      opts.onProgress((i + 1) / frames)
      await sleep(Math.max(0, 1000 / opts.fps - (performance.now() - start)))
    }
    recorder.stop()
    await stopped
    return { blob: new Blob(chunks, { type: mime }), ext: 'webm' }
  } finally {
    // Closing an encoder also releases queued frames when export fails/cancels.
    if (encoder && encoder.state !== 'closed') {
      try { encoder.close() } catch { /* already closed by the browser */ }
    }
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop() } catch { /* recorder already stopped */ }
    }
    stream?.getTracks().forEach((track) => track.stop())
    runtime.exporting = false
    restoreCamera?.()
    restoreHelpers?.()
    restoreExportRenderer?.()
    runtime.setTime(savedTime)
  }
}

function buildClip(entries: { obj: SceneObject; node: THREE.Object3D }[], fps: number, duration: number) {
  const tracks: THREE.KeyframeTrack[] = []
  const pose = createPose()
  const frames = Math.max(1, Math.round(duration * fps))
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  for (const { obj, node } of entries) {
    if (obj.keyframes.length < 2) continue
    const times: number[] = []
    const pos: number[] = []
    const rot: number[] = []
    const scl: number[] = []
    for (let i = 0; i <= frames; i++) {
      const t = i / fps
      evaluatePose(obj, t, pose)
      times.push(t)
      pos.push(...pose.position)
      q.setFromEuler(e.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]))
      rot.push(q.x, q.y, q.z, q.w)
      scl.push(...pose.scale)
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${node.uuid}.position`, times, pos))
    tracks.push(new THREE.QuaternionKeyframeTrack(`${node.uuid}.quaternion`, times, rot))
    tracks.push(new THREE.VectorKeyframeTrack(`${node.uuid}.scale`, times, scl))
  }
  return tracks.length ? [new THREE.AnimationClip('HexaAnimation', duration, tracks)] : []
}

export interface ModelExportOptions {
  format: ModelFormat
  selectedOnly: boolean
  includeAnimation: boolean
}

export async function exportModel(opts: ModelExportOptions): Promise<{ blob: Blob; filename: string }> {
  const s = useEditor.getState()
  const targets = s.objects.filter(
    (o) => (o.kind === 'mesh' || o.kind === 'model') && o.visible && (!opts.selectedOnly || o.id === s.selectedId),
  )
  if (!targets.length) throw new Error(opts.selectedOnly ? 'Select a mesh or model first' : 'The scene has no meshes')
  const restoreHelpers = runtime.hideHelpers()
  const root = new THREE.Group()
  root.name = safeName(s.projectName)
  const entries: { obj: SceneObject; node: THREE.Object3D }[] = []
  try {
    for (const obj of targets) {
      const live = runtime.objects.get(obj.id)?.root
      if (!live) continue
      const node = live.clone(true)
      node.name = obj.name
      const strip: THREE.Object3D[] = []
      node.traverse((c) => c !== node && !c.visible && strip.push(c))
      strip.forEach((c) => c.removeFromParent())
      root.add(node)
      entries.push({ obj, node })
    }
  } finally {
    restoreHelpers()
  }
  const base = safeName(s.projectName)
  if (opts.format === 'obj') {
    const text = new OBJExporter().parse(root)
    return { blob: new Blob([text], { type: 'text/plain' }), filename: `${base}.obj` }
  }
  const animations = opts.includeAnimation ? buildClip(entries, s.scene.fps, s.scene.duration) : []
  const result = await new GLTFExporter().parseAsync(root, {
    binary: opts.format === 'glb',
    onlyVisible: true,
    animations,
  })
  if (result instanceof ArrayBuffer) {
    return { blob: new Blob([result], { type: 'model/gltf-binary' }), filename: `${base}.glb` }
  }
  return { blob: new Blob([JSON.stringify(result)], { type: 'model/gltf+json' }), filename: `${base}.gltf` }
}

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

function fromBase64(b64: string) {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

interface ProjectFile {
  format: 'hexa-project'
  version: 1
  project: Project
  assets: { id: string; name: string; format: ModelFormat; data: string }[]
}

export async function exportProjectFile(project: Project) {
  const ids = [...new Set(project.objects.flatMap((o) => (o.model ? [o.model.assetId] : [])))]
  const assets: ProjectFile['assets'] = []
  for (const id of ids) {
    const a = await getAsset(id)
    if (a) assets.push({ id: a.id, name: a.name, format: a.format, data: toBase64(a.data) })
  }
  const file: ProjectFile = { format: 'hexa-project', version: 1, project, assets }
  return new Blob([JSON.stringify(file)], { type: 'application/json' })
}

export async function importProjectFile(file: File): Promise<Project> {
  const data = JSON.parse(await file.text()) as ProjectFile
  if (data?.format !== 'hexa-project' || !data.project?.objects || !data.project.scene) {
    throw new Error('This is not a Project Hexa file')
  }
  for (const a of data.assets ?? []) {
    await putAsset({ id: a.id, name: a.name, format: a.format, data: fromBase64(a.data) })
  }
  const project: Project = { ...data.project, id: uid('prj'), updatedAt: Date.now() }
  saveProject(project)
  return project
}
