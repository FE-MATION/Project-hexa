'use client'

import { Billboard } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef, useState, useEffect, type ReactNode } from 'react'
import * as THREE from 'three'
import { loadAssetTemplate } from '@/lib/hexa/assets'
import { getGeometry, getIconTexture, type IconKind } from '@/lib/hexa/resources'
import { runtime } from '@/lib/hexa/runtime'
import { useSettings } from '@/lib/hexa/settings'
import { useEditor } from '@/lib/hexa/store'
import type { SceneObject } from '@/lib/hexa/types'

const SELECT_COLOR = '#b5e23a'
const noRaycast = () => null
const iconPlane = new THREE.PlaneGeometry(1, 1)

type ValueRef = React.MutableRefObject<((v: number) => void) | undefined>

/** Group registered as an editor-only helper so it is hidden in renders, previews and exports. */
export function HelperGroup({ children, ...props }: { children: ReactNode } & React.ComponentProps<'group'>) {
  const ref = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    const g = ref.current
    if (!g) return
    runtime.helpers.add(g)
    return () => {
      runtime.helpers.delete(g)
    }
  }, [])
  return (
    <group ref={ref} {...props}>
      {children}
    </group>
  )
}

function EditorIcon({ kind, selected }: { kind: IconKind; selected: boolean }) {
  const show = useSettings((s) => s.showIcons)
  const tex = useMemo(() => getIconTexture(kind), [kind])
  if (!show && !selected) return null
  return (
    <HelperGroup>
      <Billboard>
        <mesh geometry={iconPlane} scale={0.75} renderOrder={10}>
          <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} color={selected ? '#e8ffb0' : '#ffffff'} />
        </mesh>
        {selected && (
          <mesh scale={0.95} raycast={noRaycast} renderOrder={9}>
            <ringGeometry args={[0.48, 0.52, 40]} />
            <meshBasicMaterial color={SELECT_COLOR} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        )}
      </Billboard>
    </HelperGroup>
  )
}

function DirectionLine({ length = 1.6 }: { length?: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, -length], 3))
    return g
  }, [length])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <HelperGroup>
      <lineSegments geometry={geo} raycast={noRaycast}>
        <lineBasicMaterial color="#ffe27a" transparent opacity={0.8} />
      </lineSegments>
    </HelperGroup>
  )
}

function MeshBody({ obj, selected, valueRef }: { obj: SceneObject; selected: boolean; valueRef: ValueRef }) {
  const m = obj.mesh!
  const matRef = useRef<THREE.MeshStandardMaterial>(null)
  const geo = getGeometry(m.primitive)
  const flat = m.primitive === 'plane'
  valueRef.current = (v) => {
    const mat = matRef.current
    if (!mat) return
    mat.opacity = v
    const transparent = v < 0.999
    if (mat.transparent !== transparent) {
      mat.transparent = transparent
      mat.depthWrite = !transparent
      mat.needsUpdate = true
    }
  }
  const edges = useMemo(() => (flat ? new THREE.EdgesGeometry(geo) : null), [flat, geo])
  useEffect(() => () => edges?.dispose(), [edges])
  useLayoutEffect(() => runtime.markDirty(), [m.primitive])

  return (
    <mesh geometry={geo} castShadow={!flat} receiveShadow>
      <meshStandardMaterial
        ref={matRef}
        color={m.color}
        metalness={m.metalness}
        roughness={m.roughness}
        wireframe={m.wireframe}
        side={flat ? THREE.DoubleSide : THREE.FrontSide}
      />
      {selected && (
        <HelperGroup>
          {edges ? (
            <lineSegments geometry={edges} raycast={noRaycast}>
              <lineBasicMaterial color={SELECT_COLOR} />
            </lineSegments>
          ) : (
            <mesh geometry={geo} scale={1.04} raycast={noRaycast}>
              <meshBasicMaterial color={SELECT_COLOR} side={THREE.BackSide} toneMapped={false} />
            </mesh>
          )}
        </HelperGroup>
      )}
    </mesh>
  )
}

function ModelBody({ obj, selected }: { obj: SceneObject; selected: boolean }) {
  const assetId = obj.model!.assetId
  const [state, setState] = useState<{ node: THREE.Object3D; size: THREE.Vector3; center: THREE.Vector3 } | 'error' | null>(null)
  useEffect(() => {
    let alive = true
    loadAssetTemplate(assetId)
      .then((tpl) => {
        if (!alive) return
        const node = tpl.clone(true)
        node.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(node)
        setState({ node, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()) })
      })
      .catch(() => alive && setState('error'))
    return () => {
      alive = false
    }
  }, [assetId])

  if (state === null || state === 'error') {
    return (
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry />
        <meshBasicMaterial color={state === 'error' ? '#e5484d' : '#8695a7'} wireframe />
      </mesh>
    )
  }
  return (
    <>
      <primitive object={state.node} />
      {selected && (
        <HelperGroup>
          <mesh position={state.center} scale={state.size} raycast={noRaycast}>
            <boxGeometry />
            <meshBasicMaterial color={SELECT_COLOR} wireframe toneMapped={false} />
          </mesh>
        </HelperGroup>
      )}
    </>
  )
}

function LightBody({ obj, selected, valueRef }: { obj: SceneObject; selected: boolean; valueRef: ValueRef }) {
  const l = obj.light!
  const lightRef = useRef<THREE.Light>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  const shadows = useSettings((s) => s.shadows)
  valueRef.current = (v) => {
    if (lightRef.current) lightRef.current.intensity = v
  }
  useLayoutEffect(() => runtime.markDirty(), [l.type])
  const cast = shadows && l.castShadow

  return (
    <>
      {l.type === 'directional' && (
        <directionalLight
          ref={lightRef as React.Ref<THREE.DirectionalLight>}
          color={l.color}
          target={target}
          castShadow={cast}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
          shadow-camera-far={60}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
        />
      )}
      {l.type === 'point' && (
        <pointLight ref={lightRef as React.Ref<THREE.PointLight>} color={l.color} distance={l.distance} decay={2} castShadow={cast} shadow-mapSize={[512, 512]} />
      )}
      {l.type === 'spot' && (
        <spotLight
          ref={lightRef as React.Ref<THREE.SpotLight>}
          color={l.color}
          distance={l.distance}
          angle={l.angle}
          penumbra={l.penumbra}
          decay={2}
          target={target}
          castShadow={cast}
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0005}
        />
      )}
      {l.type === 'ambient' && <ambientLight ref={lightRef as React.Ref<THREE.AmbientLight>} color={l.color} />}
      {(l.type === 'directional' || l.type === 'spot') && (
        <>
          <primitive object={target} position={[0, 0, -1]} />
          <DirectionLine />
        </>
      )}
      <EditorIcon kind={l.type} selected={selected} />
    </>
  )
}

function CameraBody({
  obj,
  selected,
  valueRef,
  cameraRef,
}: {
  obj: SceneObject
  selected: boolean
  valueRef: ValueRef
  cameraRef: React.RefObject<THREE.PerspectiveCamera | null>
}) {
  const c = obj.camera!
  valueRef.current = (v) => {
    const cam = cameraRef.current
    if (cam && cam.fov !== v) {
      cam.fov = v
      cam.updateProjectionMatrix()
    }
  }
  const frustum = useMemo(() => {
    const d = 0.9
    const h = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) * d
    const w = h * (16 / 9)
    const pts = [
      [0, 0, 0, -w, -h, -d], [0, 0, 0, w, -h, -d], [0, 0, 0, w, h, -d], [0, 0, 0, -w, h, -d],
      [-w, -h, -d, w, -h, -d], [w, -h, -d, w, h, -d], [w, h, -d, -w, h, -d], [-w, h, -d, -w, -h, -d],
      [-w * 0.4, h * 1.1, -d, w * 0.4, h * 1.1, -d], [w * 0.4, h * 1.1, -d, 0, h * 1.5, -d], [0, h * 1.5, -d, -w * 0.4, h * 1.1, -d],
    ].flat()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [c.fov])
  useEffect(() => () => frustum.dispose(), [frustum])

  return (
    <>
      <perspectiveCamera ref={cameraRef} near={c.near} far={c.far} aspect={16 / 9} />
      <HelperGroup>
        <lineSegments geometry={frustum} raycast={noRaycast}>
          <lineBasicMaterial color={selected ? SELECT_COLOR : '#c9d2dc'} />
        </lineSegments>
      </HelperGroup>
      <EditorIcon kind="camera" selected={selected} />
    </>
  )
}

export const ObjectView = memo(function ObjectView({ id }: { id: string }) {
  const obj = useEditor((s) => s.objects.find((o) => o.id === id))
  const selected = useEditor((s) => s.selectedId === id)
  const groupRef = useRef<THREE.Group>(null)
  const valueRef: ValueRef = useRef(undefined)
  const cameraRef = useRef<THREE.PerspectiveCamera>(null)

  useLayoutEffect(() => {
    const root = groupRef.current
    if (!root) return
    runtime.register(id, {
      root,
      applyValue: (v) => valueRef.current?.(v),
      get camera() {
        return cameraRef.current ?? undefined
      },
    })
    return () => runtime.unregister(id, root)
  }, [id])

  if (!obj) return null

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!obj.visible || useEditor.getState().cameraView) return
    e.stopPropagation()
    useEditor.getState().select(id)
  }

  return (
    <group ref={groupRef} visible={obj.visible} onClick={onClick} userData={{ hexaId: id }}>
      {obj.kind === 'mesh' && <MeshBody obj={obj} selected={selected} valueRef={valueRef} />}
      {obj.kind === 'model' && <ModelBody obj={obj} selected={selected} />}
      {obj.kind === 'light' && <LightBody obj={obj} selected={selected} valueRef={valueRef} />}
      {obj.kind === 'camera' && (
        <CameraBody obj={obj} selected={selected} valueRef={valueRef} cameraRef={cameraRef} />
      )}
    </group>
  )
})
