import type { EffectValues } from './camera-effects'

export type Vec3 = [number, number, number]

export type CurveType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'bezier'

export interface Curve {
  type: CurveType
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface Keyframe {
  id: string
  /** Time in seconds. Independent of FPS. */
  time: number
  position: Vec3
  rotation: Vec3
  scale: Vec3
  /** Animated object property: opacity (mesh), intensity (light), fov (camera). */
  value: number
  /** Interpolation curve for the segment from this keyframe to the next. */
  curve: Curve
}

export type PrimitiveType =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'plane'
  | 'torus'
  | 'torusKnot'
  | 'capsule'
  | 'icosahedron'
  | 'dodecahedron'

export type LightType = 'directional' | 'point' | 'spot' | 'ambient'

export type ModelFormat = 'glb' | 'gltf' | 'obj'

export type ObjectKind = 'mesh' | 'model' | 'light' | 'camera'

export interface MeshProps {
  primitive: PrimitiveType
  color: string
  metalness: number
  roughness: number
  opacity: number
  wireframe: boolean
}

export interface LightProps {
  type: LightType
  color: string
  intensity: number
  distance: number
  angle: number
  penumbra: number
  castShadow: boolean
}

export interface CameraProps {
  fov: number
  near: number
  far: number
  /** Look of this camera in previews and exports. Missing = no effects. */
  effects?: EffectValues
}

export interface ModelProps {
  assetId: string
  format: ModelFormat
}

export interface SceneObject {
  id: string
  name: string
  kind: ObjectKind
  visible: boolean
  position: Vec3
  rotation: Vec3
  scale: Vec3
  keyframes: Keyframe[]
  mesh?: MeshProps
  light?: LightProps
  camera?: CameraProps
  model?: ModelProps
}

export type SkyType = 'color' | 'gradient' | 'sky' | 'stars'

export interface SceneSettings {
  skyType: SkyType
  bgColor: string
  gradientTop: string
  gradientBottom: string
  sunElevation: number
  sunAzimuth: number
  envLighting: boolean
  envIntensity: number
  fps: number
  duration: number
  activeCameraId: string | null
}

export interface Project {
  id: string
  name: string
  version: 1
  createdAt: number
  updatedAt: number
  objects: SceneObject[]
  scene: SceneSettings
}

export interface ProjectMeta {
  id: string
  name: string
  updatedAt: number
  objectCount: number
  thumbnail?: string
}

export interface LibraryItem {
  id: string
  name: string
  createdAt: number
  object: SceneObject
}

export interface StoredAsset {
  id: string
  name: string
  format: ModelFormat
  data: ArrayBuffer
}

export type EditorMode = 'modeling' | 'animation'
export type TransformTool = 'select' | 'translate' | 'rotate' | 'scale'

export interface Pose {
  position: Vec3
  rotation: Vec3
  scale: Vec3
  value: number
}
