'use client'

import { Grid, OrbitControls, Sky, Stars, TransformControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useShallow } from 'zustand/react/shallow'
import { createPose, evaluatePose } from '@/lib/hexa/animation'
import { applyAnimation, getActiveCameraId, getSceneCamera } from '@/lib/hexa/apply'
import { getGradientTexture } from '@/lib/hexa/resources'
import { runtime } from '@/lib/hexa/runtime'
import { useSettings } from '@/lib/hexa/settings'
import { useEditor } from '@/lib/hexa/store'
import type { Vec3 } from '@/lib/hexa/types'
import { useCameraEffects } from '@/lib/hexa/camera-effects'
import { HelperGroup, ObjectView } from './object-view'

export const PREVIEW_MAX_W = 260
export const PREVIEW_FRACTION = 0.32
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

  // Animation driver: advances the playhead and writes poses onto Object3Ds.
  useFrame((_, delta) => {
    if (runtime.exporting) return
    const s = useEditor.getState()
    if (runtime.playing) {
      let t = runtime.time + Math.min(delta, 0.1)
      if (t >= s.scene.duration) {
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

    gl.render(scene, camera)

    const s = useEditor.getState()
    if (s.cameraPreview && s.screen === 'editor') {
      const cam = getSceneCamera(getActiveCameraId())
      if (cam) {
        const pw = Math.round(Math.min(size.width * PREVIEW_FRACTION, PREVIEW_MAX_W))
        const ph = Math.round((pw * 9) / 16)
        const x = size.width - pw - PREVIEW_MARGIN
        const y = PREVIEW_MARGIN
        cam.aspect = pw / ph
        cam.updateProjectionMatrix()
        const restore = runtime.hideHelpers()
        gl.setScissorTest(true)
        gl.setScissor(x, y, pw, ph)
        gl.setViewport(x, y, pw, ph)
        gl.render(scene, cam)
        gl.setScissorTest(false)
        gl.setViewport(0, 0, size.width, size.height)
        restore()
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

  const active = Boolean(target) && tool !== 'select' && !(isAmbient && tool !== 'translate')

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
      s.setKeyframeAt(id, runtime.time, { position, rotation, scale, value: tmpPose.value })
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
  const effects = useCameraEffects((s) => s.values)
  const dpr = useSettings((s) => s.maxDpr)
  const antialias = useSettings((s) => s.antialias)
  const shadows = useSettings((s) => s.shadows)

  const cssFilter = `brightness(${effects.brightness}%) contrast(${effects.contrast}%) saturate(${effects.saturation}%) sepia(${effects.sepia}%) grayscale(${effects.grayscale}%) hue-rotate(${effects.hue}deg) blur(${effects.blur}px)`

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
        if (performance.now() - runtime.lastGizmoUp < 300) return
        useEditor.getState().select(null)
      }}
      className="touch-none"
      style={{ filter: cssFilter }}
      aria-label="3D viewport"
    >
      <Engine />
      <Environment />
      <FloorGrid />
      <SceneObjects />
      <SelectionGizmo />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.14}
        target={[0, 0.5, 0]}
        minDistance={0.5}
        maxDistance={400}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      />
    </Canvas>
    {(effects.vignette > 0 || effects.scanlines > 0 || effects.grain > 0 || effects.glitch > 0 || effects.rgbSplit > 0 || effects.fisheye > 0) && (
      <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden="true">
        {effects.vignette > 0 && <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at center, transparent ${Math.max(12, 88-effects.vignette*0.65)}%, rgba(0,0,0,${effects.vignette/115}) 100%)` }} />}
        {effects.scanlines > 0 && <div className="absolute inset-0" style={{ opacity: effects.scanlines/180, backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,.8) 3px)' }} />}
        {effects.grain > 0 && <div className="absolute inset-0" style={{ opacity: effects.grain/250, backgroundImage: 'repeating-radial-gradient(circle at 17% 31%, rgba(255,255,255,.35) 0 1px, transparent 1px 3px)', backgroundSize: '7px 7px', mixBlendMode: 'overlay' }} />}
        {(effects.glitch > 0 || effects.rgbSplit > 0) && <div className="absolute inset-0 mix-blend-screen" style={{ opacity: Math.min(.24, effects.glitch/450 + effects.rgbSplit/100), background: 'linear-gradient(90deg, rgba(255,0,80,.18), transparent 35%, rgba(0,210,255,.18))', transform: `translateX(${Math.sin(Date.now()/90)*effects.glitch/18}px)` }} />}
        {effects.fisheye > 0 && <div className="absolute inset-0" style={{ borderRadius: `${Math.min(45,effects.fisheye/2)}%`, boxShadow: `inset 0 0 ${effects.fisheye*1.2}px rgba(0,0,0,${effects.fisheye/180})` }} />}
      </div>
    )}
    </div>
  )
}
