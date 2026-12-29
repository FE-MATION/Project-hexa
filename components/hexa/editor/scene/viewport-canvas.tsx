'use client'

import { Grid, OrbitControls, Sky, Stars, TransformControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useShallow } from 'zustand/react/shallow'
import { baseValue, createPose, evaluatePose } from '@/lib/hexa/animation'
import { applyAnimation, getActiveCameraId, getSceneCamera } from '@/lib/hexa/apply'
import { getGradientTexture } from '@/lib/hexa/resources'
import { runtime } from '@/lib/hexa/runtime'
import { useSettings } from '@/lib/hexa/settings'
import { useEditor } from '@/lib/hexa/store'
import type { Vec3 } from '@/lib/hexa/types'
import { hasEffects } from '@/lib/hexa/camera-effects'
import { applyEffects } from '@/lib/hexa/effects-renderer'
import { DOCK_QUERY } from '@/lib/hexa/panels'
import { HelperGroup, ObjectView } from './object-view'

export const PREVIEW_MAX_W = 260
export const PREVIEW_FRACTION = 0.3
export const PREVIEW_MARGIN = 12

function Engine() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)
  const controls = useThree((s) => s.controls)
  const fpsAcc = useRef({ frames: 0, start: 0 })

  useEffect(() => {
    runtime.gl = gl
    runtime.scene = scene
    runtime.editorCamera = camera as THREE.PerspectiveCamera
    runtime.invalidate = invalidate
    runtime.markDirty()
    return () => {
      runtime.gl = null
      runtime.scene = null
      runtime.editorCamera = null
      runtime.invalidate = () => {}
    }
  }, [gl, scene, camera, invalidate])

  useEffect(() => {
    runtime.controls = (controls as unknown as typeof runtime.controls) ?? null
  }, [controls])

  // setPanel does not mark the scene dirty, so redraw when the view mode changes.
  const cameraView = useEditor((s) => s.cameraView)
  const effectsOpen = useEditor((s) => s.effectsOpen)
  useEffect(() => invalidate(), [cameraView, effectsOpen, invalidate])

  // Animation driver: advances the playhead and writes poses onto Object3Ds.
  useFrame((_, delta) => {
    if (runtime.exporting) return
    const s = useEditor.getState()
    if (runtime.playing) {
      let t = runtime.time + Math.min(delta, 0.1)
      const range = runtime.range
      if (range && range.end > range.start) {
        if (t >= range.end || t < range.start) t = range.start
      } else if (t >= s.scene.duration) {
        if (s.loop) t = t % s.scene.duration
        else {
          t = s.scene.duration
          s.setPlaying(false)
        }
      }
      runtime.setTime(t)
    }
    if (runtime.dirty) {
      runtime.dirty = false
      applyAnimation(runtime.time, s.mode, s.objects, runtime.draggingId)
    }
  })

  // Render pipeline: main view, optional thumbnail, then active-camera inset.
  useFrame(({ gl, scene, camera, size }) => {
    if (runtime.exporting) return
    gl.setScissorTest(false)
    gl.setViewport(0, 0, size.width, size.height)

    if (runtime.thumbnailRequest) {
      const restore = runtime.hideHelpers()
      gl.render(scene, camera)
      const c = document.createElement('canvas')
      c.width = 320
      c.height = 180
      const ctx = c.getContext('2d')
      if (ctx) {
        const src = gl.domElement
        const ratio = 16 / 9
        let sw = src.width
        let sh = sw / ratio
        if (sh > src.height) {
          sh = src.height
          sw = sh * ratio
        }
        ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 320, 180)
      }
      const cb = runtime.thumbnailRequest
      runtime.thumbnailRequest = null
      restore()
      cb(c.toDataURL('image/jpeg', 0.72))
    }

    const s = useEditor.getState()
    const shot = s.cameraView || s.cameraPreview ? getSceneCamera(getActiveCameraId()) : null

    // Draws the render camera, with its effects, into a rectangle (CSS pixels, origin bottom-left).
    const drawShot = (cam: THREE.PerspectiveCamera, x: number, y: number, w: number, h: number) => {
      cam.aspect = w / h
      cam.updateProjectionMatrix()
      const restore = runtime.hideHelpers()
      gl.setScissorTest(true)
      gl.setScissor(x, y, w, h)
      gl.setViewport(x, y, w, h)
      gl.render(scene, cam)
      const id = getActiveCameraId()
      const effects = s.objects.find((o) => o.id === id)?.camera?.effects
      if (hasEffects(effects)) {
        const r = gl.getPixelRatio()
        applyEffects(gl, effects, Math.floor(x * r), Math.floor(y * r), Math.floor(w * r), Math.floor(h * r), runtime.time)
      }
      gl.setScissorTest(false)
      gl.setViewport(0, 0, size.width, size.height)
      restore()
    }

    if (s.cameraView && shot) {
      // Black bars around a 16:9 frame; on tall screens it sits high, above the effects sheet.
      // The effects panel is a side drawer (sideways or docked) or a bottom sheet (upright).
      const sideways = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches
      const docked = window.matchMedia(DOCK_QUERY).matches
      const tall = !sideways && !docked && window.innerHeight > window.innerWidth
      const covered = !s.effectsOpen ? 0 : sideways ? 256 : docked ? 350 : 0
      const free = Math.max(160, size.width - covered)
      const w = Math.floor(Math.min(free, (size.height * 16) / 9))
      const h = Math.floor((w * 9) / 16)
      const x = Math.floor((free - w) / 2)
      const y = Math.floor(tall ? Math.max(0, size.height - h - 56) : (size.height - h) / 2)
      const color = gl.getClearColor(new THREE.Color())
      const alpha = gl.getClearAlpha()
      gl.setClearColor(0x000000, 1)
      gl.clear()
      gl.setClearColor(color, alpha)
      drawShot(shot, x, y, w, h)
    } else {
      gl.render(scene, camera)
      if (shot && s.screen === 'editor') {
        const pw = Math.round(Math.min(size.width * PREVIEW_FRACTION, PREVIEW_MAX_W, size.height * 0.5))
        const ph = Math.round((pw * 9) / 16)
        // Top right, under the mode switch, clear of the tool bar.
        drawShot(shot, size.width - pw - PREVIEW_MARGIN, size.height - ph - 56, pw, ph)
      }
    }

    runtime.viewListener?.(camera)

    const acc = fpsAcc.current
    const now = performance.now()
    if (now - acc.start > 500) {
      runtime.fpsListener?.(acc.start ? (acc.frames * 1000) / (now - acc.start) : 0)
      acc.frames = 0
      acc.start = now
    }
    acc.frames++
  }, 1)

  return null
}

function Environment() {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const { skyType, bgColor, gradientTop, gradientBottom, envLighting, envIntensity } = useEditor(
    useShallow((s) => ({
      skyType: s.scene.skyType,
      bgColor: s.scene.bgColor,
      gradientTop: s.scene.gradientTop,
      gradientBottom: s.scene.gradientBottom,
      envLighting: s.scene.envLighting,
      envIntensity: s.scene.envIntensity,
    })),
  )

  const envTexture = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const tex = pmrem.fromScene(room, 0.04).texture
    room.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    })
    pmrem.dispose()
    return tex
  }, [gl])
  useEffect(() => () => envTexture.dispose(), [envTexture])

  useEffect(() => {
    scene.environment = envLighting ? envTexture : null
    scene.environmentIntensity = envIntensity
    invalidate()
  }, [scene, envTexture, envLighting, envIntensity, invalidate])

  useEffect(() => {
    if (skyType === 'color') scene.background = new THREE.Color(bgColor)
    else if (skyType === 'gradient') scene.background = getGradientTexture(gradientTop, gradientBottom)
    else if (skyType === 'stars') scene.background = new THREE.Color('#05070a')
    else scene.background = null
    invalidate()
  }, [scene, skyType, bgColor, gradientTop, gradientBottom, invalidate])

  return <SkyLayer skyType={skyType} />
}

function SkyLayer({ skyType }: { skyType: string }) {
  const elevation = useEditor((s) => s.scene.sunElevation)
  const azimuth = useEditor((s) => s.scene.sunAzimuth)
  const sun = useMemo(() => {
    const phi = THREE.MathUtils.degToRad(90 - elevation)
    const theta = THREE.MathUtils.degToRad(azimuth)
    return new THREE.Vector3().setFromSphericalCoords(1, phi, theta)
  }, [elevation, azimuth])
  if (skyType === 'sky') return <Sky distance={4500} sunPosition={sun} turbidity={6} rayleigh={1.4} mieCoefficient={0.004} />
  if (skyType === 'stars') return <Stars radius={120} depth={60} count={2500} factor={4} fade speed={0} />
  return null
}

function FloorGrid() {
  const show = useSettings((s) => s.showGrid)
  if (!show) return null
  return (
    <HelperGroup>
      <Grid
        infiniteGrid
        cellSize={1}
        sectionSize={5}
        cellThickness={0.6}
        sectionThickness={1.1}
        cellColor="#3a424d"
        sectionColor="#56626f"
        fadeDistance={80}
        fadeStrength={1.4}
        followCamera={false}
        position={[0, -0.001, 0]}
        raycast={() => null}
      />
      <AxisLines />
    </HelperGroup>
  )
}

function AxisLines() {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-200, 0, 0, 200, 0, 0, 0, 0, -200, 0, 0, 200], 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute([0.9, 0.28, 0.3, 0.9, 0.28, 0.3, 0.31, 0.56, 0.91, 0.31, 0.56, 0.91], 3))
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <lineSegments geometry={geo} raycast={() => null} position={[0, 0.001, 0]}>
      <lineBasicMaterial vertexColors transparent opacity={0.7} />
    </lineSegments>
  )
}

const tmpPose = createPose()

function SelectionGizmo() {
  const selectedId = useEditor((s) => s.selectedId)
  const tool = useEditor((s) => s.tool)
  const isAmbient = useEditor((s) => s.objects.find((o) => o.id === s.selectedId)?.light?.type === 'ambient')
  const snap = useSettings((s) => s.snap)
  const space = useSettings((s) => s.gizmoSpace)
  const [target, setTarget] = useState<THREE.Object3D | null>(null)
  const ref = useRef<THREE.Object3D>(null)

  useEffect(() => {
    const update = () => setTarget(selectedId ? (runtime.objects.get(selectedId)?.root ?? null) : null)
    update()
    return runtime.onRegistry(update)
  }, [selectedId])

  const cameraView = useEditor((s) => s.cameraView)
  const active = Boolean(target) && !cameraView && tool !== 'select' && !(isAmbient && tool !== 'translate')

  useEffect(() => {
    const helper = ref.current
    if (!active || !helper) return
    runtime.helpers.add(helper)
    return () => {
      runtime.helpers.delete(helper)
    }
  }, [active, target])

  if (!active || !target) return null

  const commit = () => {
    const id = runtime.draggingId
    runtime.draggingId = null
    runtime.lastGizmoUp = performance.now()
    if (!id) return
    const root = runtime.objects.get(id)?.root
    const s = useEditor.getState()
    const obj = s.objects.find((o) => o.id === id)
    if (!root || !obj) return
    const position = root.position.toArray() as Vec3
    const rotation: Vec3 = [root.rotation.x, root.rotation.y, root.rotation.z]
    const scale = root.scale.toArray() as Vec3
    if (s.mode === 'animation' && obj.keyframes.length > 0) {
      if (s.autoKey) {
        evaluatePose(obj, runtime.time, tmpPose)
        s.setKeyframeAt(id, runtime.time, { position, rotation, scale, value: tmpPose.value })
      } else {
        runtime.markDirty()
      }
      return
    }
    if (s.mode === 'animation' && s.autoKey) {
      s.updateObject(id, { position, rotation, scale })
      s.setKeyframeAt(id, runtime.time, { position, rotation, scale, value: baseValue(obj) })
      return
    }
    s.updateObject(id, { position, rotation, scale })
  }

  return (
    <TransformControls
      ref={ref as never}
      object={target}
      mode={tool as 'translate' | 'rotate' | 'scale'}
      space={space}
      size={0.85}
      translationSnap={snap ? 0.25 : null}
      rotationSnap={snap ? THREE.MathUtils.degToRad(15) : null}
      scaleSnap={snap ? 0.1 : null}
      onMouseDown={() => {
        runtime.draggingId = selectedId
      }}
      onMouseUp={commit}
    />
  )
}

function SceneObjects() {
  const ids = useEditor(useShallow((s) => s.objects.map((o) => o.id)))
  return (
    <>
      {ids.map((id) => (
        <ObjectView key={id} id={id} />
      ))}
    </>
  )
}

export function ViewportCanvas() {
  const dpr = useSettings((s) => s.maxDpr)
  const antialias = useSettings((s) => s.antialias)
  const shadows = useSettings((s) => s.shadows)

  const cameraView = useEditor((s) => s.cameraView)

  return (
    <div className="absolute inset-0 overflow-hidden">
    <Canvas
      key={antialias ? 'aa' : 'noaa'}
      frameloop="demand"
      dpr={[1, dpr]}
      shadows={shadows ? 'soft' : false}
      gl={{ antialias, preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
      camera={{ position: [7, 5, 9], fov: 45, near: 0.05, far: 2000 }}
      onPointerMissed={(e) => {
        if (e.type !== 'click') return
        if (useEditor.getState().cameraView) return
        if (performance.now() - runtime.lastGizmoUp < 300) return
        useEditor.getState().select(null)
      }}
      className="touch-none"
      aria-label="3D viewport"
    >
      <Engine />
      <Environment />
      <FloorGrid />
      <SceneObjects />
      <SelectionGizmo />
      <OrbitControls
        makeDefault
        enabled={!cameraView}
        enableDamping
        dampingFactor={0.14}
        target={[0, 0.5, 0]}
        minDistance={0.5}
        maxDistance={400}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      />
    </Canvas>
    </div>
  )
}
