import * as THREE from 'three'
import { DEFAULT_CURVE } from './easing'
import type {
  LightType,
  ModelFormat,
  PrimitiveType,
  Project,
  SceneObject,
  SceneSettings,
  Vec3,
} from './types'

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`
}

export const PRIMITIVES: { type: PrimitiveType; label: string }[] = [
  { type: 'box', label: 'Cube' },
  { type: 'sphere', label: 'Sphere' },
  { type: 'cylinder', label: 'Cylinder' },
  { type: 'cone', label: 'Cone' },
  { type: 'plane', label: 'Plane' },
  { type: 'torus', label: 'Torus' },
  { type: 'torusKnot', label: 'Knot' },
  { type: 'capsule', label: 'Capsule' },
  { type: 'icosahedron', label: 'Ico Sphere' },
  { type: 'dodecahedron', label: 'Dodeca' },
]

export const LIGHTS: { type: LightType; label: string }[] = [
  { type: 'directional', label: 'Sun' },
  { type: 'point', label: 'Point' },
  { type: 'spot', label: 'Spot' },
  { type: 'ambient', label: 'Ambient' },
]

/** Rotation that points an object's -Z axis (lights, cameras) from `from` toward `to`. */
export function lookAtRotation(from: Vec3, to: Vec3 = [0, 0, 0]): Vec3 {
  const cam = new THREE.PerspectiveCamera()
  cam.position.set(...from)
  cam.lookAt(...to)
  return [cam.rotation.x, cam.rotation.y, cam.rotation.z]
}

function base(kind: SceneObject['kind'], name: string, position: Vec3 = [0, 0, 0]): SceneObject {
  return {
    id: uid('obj'),
    name,
    kind,
    visible: true,
    position,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    keyframes: [],
  }
}

export function createPrimitive(primitive: PrimitiveType, name?: string): SceneObject {
  const label = PRIMITIVES.find((p) => p.type === primitive)?.label ?? 'Mesh'
  const obj = base('mesh', name ?? label, [0, primitive === 'plane' ? 0.01 : 0.5, 0])
  if (primitive === 'plane') obj.rotation = [-Math.PI / 2, 0, 0]
  obj.mesh = {
    primitive,
    color: '#a9b4c2',
    metalness: 0.05,
    roughness: 0.55,
    opacity: 1,
    wireframe: false,
  }
  return obj
}

export function createLight(type: LightType): SceneObject {
  const label = LIGHTS.find((l) => l.type === type)?.label ?? 'Light'
  const position: Vec3 =
    type === 'ambient' ? [0, 3, 0] : type === 'directional' ? [4, 6, 3] : [2, 3, 2]
  const obj = base('light', `${label} Light`, position)
  if (type === 'directional' || type === 'spot') obj.rotation = lookAtRotation(position)
  obj.light = {
    type,
    color: '#ffffff',
    intensity: type === 'ambient' ? 0.4 : type === 'directional' ? 2 : 12,
    distance: 0,
    angle: Math.PI / 6,
    penumbra: 0.3,
    castShadow: type === 'directional' || type === 'spot',
  }
  return obj
}

export function createCamera(position: Vec3 = [6, 3.5, 6]): SceneObject {
  const obj = base('camera', 'Camera', position)
  obj.rotation = lookAtRotation(position, [0, 0.5, 0])
  obj.camera = { fov: 45, near: 0.1, far: 500 }
  return obj
}

export function createModel(assetId: string, name: string, format: ModelFormat): SceneObject {
  const obj = base('model', name, [0, 0, 0])
  obj.model = { assetId, format }
  return obj
}

export function defaultScene(fps = 30, duration = 5): SceneSettings {
  return {
    skyType: 'color',
    bgColor: '#262a30',
    gradientTop: '#4a5868',
    gradientBottom: '#1a1d21',
    sunElevation: 35,
    sunAzimuth: 135,
    envLighting: true,
    envIntensity: 0.5,
    fps,
    duration,
    activeCameraId: null,
  }
}

export function createProject(name: string, fps = 30, duration = 5): Project {
  const sun = createLight('directional')
  const ambient = createLight('ambient')
  const cube = createPrimitive('box')
  cube.mesh!.color = '#b5e23a'
  const floor = createPrimitive('plane', 'Ground')
  floor.scale = [8, 8, 1]
  floor.mesh!.color = '#3a4048'
  floor.mesh!.roughness = 0.9
  const camera = createCamera()
  const scene = defaultScene(fps, duration)
  scene.activeCameraId = camera.id
  const now = Date.now()
  return {
    id: uid('prj'),
    name,
    version: 1,
    createdAt: now,
    updatedAt: now,
    objects: [floor, cube, sun, ambient, camera],
    scene,
  }
}
