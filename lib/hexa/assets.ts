import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { uid } from './defaults'
import { getAsset, putAsset } from './storage'
import type { ModelFormat, StoredAsset } from './types'

const templates = new Map<string, Promise<THREE.Object3D>>()

export function detectFormat(fileName: string): ModelFormat | null {
  const ext = fileName.toLowerCase().split('.').pop()
  if (ext === 'glb' || ext === 'gltf' || ext === 'obj') return ext
  return null
}

async function parse(asset: StoredAsset): Promise<THREE.Object3D> {
  let root: THREE.Object3D
  if (asset.format === 'obj') {
    const text = new TextDecoder().decode(asset.data)
    root = new OBJLoader().parse(text)
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh) mesh.material = new THREE.MeshStandardMaterial({ color: '#b8c2cf', roughness: 0.6 })
    })
  } else {
    const gltf = await new GLTFLoader().parseAsync(asset.data, '')
    root = gltf.scene
  }
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
  })
  // Normalize: fit within ~2 units and rest on the ground plane.
  const box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const maxDim = Math.max(size.x, size.y, size.z) || 1
  const s = 2 / maxDim
  const wrapper = new THREE.Group()
  root.position.set(-center.x, -box.min.y, -center.z)
  wrapper.add(root)
  wrapper.scale.setScalar(s)
  const outer = new THREE.Group()
  outer.add(wrapper)
  return outer
}

export function loadAssetTemplate(assetId: string): Promise<THREE.Object3D> {
  let p = templates.get(assetId)
  if (!p) {
    p = getAsset(assetId).then((asset) => {
      if (!asset) throw new Error('Asset not found')
      return parse(asset)
    })
    p.catch(() => templates.delete(assetId))
    templates.set(assetId, p)
  }
  return p
}

export async function importModelFile(file: File) {
  const format = detectFormat(file.name)
  if (!format) throw new Error('Unsupported format. Use GLB, glTF (embedded) or OBJ.')
  const data = await file.arrayBuffer()
  const asset: StoredAsset = { id: uid('asset'), name: file.name, format, data }
  // Validate before persisting.
  await parse(asset)
  await putAsset(asset)
  return { assetId: asset.id, name: file.name.replace(/\.[^.]+$/, ''), format }
}
