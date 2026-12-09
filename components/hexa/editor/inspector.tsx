'use client'

import { BookmarkPlus, Copy, Diamond, Trash2, Video, X } from 'lucide-react'
import { baseValue, formatTime, valueLabel } from '@/lib/hexa/animation'
import { keyCurrentPose, saveObjectToLibrary } from '@/lib/hexa/actions'
import { LIGHTS, PRIMITIVES } from '@/lib/hexa/defaults'
import { runtime } from '@/lib/hexa/runtime'
import { useEditor, useSelectedObject } from '@/lib/hexa/store'
import type { Keyframe, SceneObject, Vec3 } from '@/lib/hexa/types'
import { toast } from '../toaster'
import { Btn, ColorField, IconButton, NumberField, Row, SectionTitle, Select, SliderRow, Toggle, Vec3Field } from '../ui'
import { SkyboxControls } from './create-menu'
import { useLibrary } from './outliner'

const DEG = 180 / Math.PI
const toDeg = (v: Vec3): Vec3 => [v[0] * DEG, v[1] * DEG, v[2] * DEG]
const toRad = (v: Vec3): Vec3 => [v[0] / DEG, v[1] / DEG, v[2] / DEG]

function TransformSection({ obj }: { obj: SceneObject }) {
  const update = useEditor((s) => s.updateObject)
  const animated = obj.keyframes.length > 0
  return (
    <section>
      <SectionTitle>Transform{animated ? ' (base)' : ''}</SectionTitle>
      {animated && (
        <p className="px-3 pb-1 text-[11px] leading-relaxed text-muted-foreground">
          This object is animated. Edit keyframes in Animation mode to change its motion.
        </p>
      )}
      <Vec3Field label="Position" value={obj.position} onChange={(v) => update(obj.id, { position: v }, `pos-${obj.id}`)} />
      {obj.light?.type !== 'ambient' && (
        <>
          <Vec3Field
            label="Rotation (°)"
            step={1}
            precision={1}
            value={toDeg(obj.rotation)}
            onChange={(v) => update(obj.id, { rotation: toRad(v) }, `rot-${obj.id}`)}
          />
          {(obj.kind === 'mesh' || obj.kind === 'model') && (
            <Vec3Field label="Scale" value={obj.scale} onChange={(v) => update(obj.id, { scale: v }, `scl-${obj.id}`)} />
          )}
        </>
      )}
    </section>
  )
}

function MeshSection({ obj }: { obj: SceneObject }) {
  const m = obj.mesh!
  const update = useEditor((s) => s.updateObject)
  const set = (patch: Partial<typeof m>, key: string) => update(obj.id, { mesh: { ...m, ...patch } }, `${key}-${obj.id}`)
  return (
    <section>
      <SectionTitle>Shape & material</SectionTitle>
      <Row label="Primitive">
        <Select label="Primitive" value={m.primitive} onChange={(v) => set({ primitive: v }, 'prim')} options={PRIMITIVES.map((p) => ({ value: p.type, label: p.label }))} />
      </Row>
      <Row label="Color">
        <ColorField label="Material color" value={m.color} onChange={(v) => set({ color: v }, 'col')} />
      </Row>
      <SliderRow label="Metalness" min={0} max={1} value={m.metalness} onChange={(v) => set({ metalness: v }, 'met')} />
      <SliderRow label="Roughness" min={0} max={1} value={m.roughness} onChange={(v) => set({ roughness: v }, 'rgh')} />
      <SliderRow label="Opacity" min={0} max={1} value={m.opacity} onChange={(v) => set({ opacity: v }, 'opa')} />
      <Row label="Wireframe">
        <Toggle label="Wireframe" checked={m.wireframe} onChange={(v) => set({ wireframe: v }, 'wire')} />
      </Row>
    </section>
  )
}

function LightSection({ obj }: { obj: SceneObject }) {
  const l = obj.light!
  const update = useEditor((s) => s.updateObject)
  const set = (patch: Partial<typeof l>, key: string) => update(obj.id, { light: { ...l, ...patch } }, `${key}-${obj.id}`)
  return (
    <section>
      <SectionTitle>Light</SectionTitle>
      <Row label="Type">
        <Select label="Light type" value={l.type} onChange={(v) => set({ type: v }, 'lt')} options={LIGHTS.map((x) => ({ value: x.type, label: x.label }))} />
      </Row>
      <Row label="Color">
        <ColorField label="Light color" value={l.color} onChange={(v) => set({ color: v }, 'lc')} />
      </Row>
      <SliderRow label="Intensity" min={0} max={l.type === 'point' || l.type === 'spot' ? 100 : 10} step={0.05} value={l.intensity} onChange={(v) => set({ intensity: v }, 'li')} />
      {(l.type === 'point' || l.type === 'spot') && (
        <SliderRow label="Range (0 = infinite)" min={0} max={50} step={0.5} value={l.distance} onChange={(v) => set({ distance: v }, 'ld')} />
      )}
      {l.type === 'spot' && (
        <>
          <SliderRow label="Cone angle" min={0.05} max={Math.PI / 2} value={l.angle} format={(v) => `${Math.round(v * DEG)}°`} onChange={(v) => set({ angle: v }, 'la')} />
          <SliderRow label="Softness" min={0} max={1} value={l.penumbra} onChange={(v) => set({ penumbra: v }, 'lp')} />
        </>
      )}
      {l.type !== 'ambient' && (
        <Row label="Cast shadows">
          <Toggle label="Cast shadows" checked={l.castShadow} onChange={(v) => set({ castShadow: v }, 'ls')} />
        </Row>
      )}
    </section>
  )
}

function CameraSection({ obj }: { obj: SceneObject }) {
  const c = obj.camera!
  const update = useEditor((s) => s.updateObject)
  const activeId = useEditor((s) => s.scene.activeCameraId)
  const preview = useEditor((s) => s.cameraPreview)
  const set = (patch: Partial<typeof c>, key: string) => update(obj.id, { camera: { ...c, ...patch } }, `${key}-${obj.id}`)
  return (
    <section>
      <SectionTitle>Camera</SectionTitle>
      <SliderRow label="Field of view" min={10} max={120} step={1} value={c.fov} format={(v) => `${v}°`} onChange={(v) => set({ fov: v }, 'fov')} />
      <div className="grid grid-cols-2 gap-1.5 px-3 py-1">
        <NumberField label="Near" value={c.near} min={0.01} step={0.05} onChange={(v) => set({ near: v }, 'near')} />
        <NumberField label="Far" value={c.far} min={1} step={10} precision={0} onChange={(v) => set({ far: v }, 'far')} />
      </div>
      <div className="flex flex-col gap-1.5 px-3 py-2">
        <Btn
          variant={activeId === obj.id ? 'primary' : 'secondary'}
          onClick={() => useEditor.getState().updateScene({ activeCameraId: obj.id })}
        >
          <Video className="size-4" />
          {activeId === obj.id ? 'Active render camera' : 'Set as render camera'}
        </Btn>
        <Row label="Show camera preview">
          <Toggle label="Show camera preview" checked={preview} onChange={(v) => useEditor.getState().setPanel({ cameraPreview: v })} />
        </Row>
        <Btn
          variant="ghost"
          onClick={() => {
            const view = runtime.editorCamera
            if (!view) return
            update(obj.id, {
              position: view.position.toArray() as Vec3,
              rotation: [view.rotation.x, view.rotation.y, view.rotation.z],
            })
            toast('Camera aligned to view')
          }}
        >
          Align camera to current view
        </Btn>
      </div>
    </section>
  )
}

function KeyframeSection({ obj, keyframe }: { obj: SceneObject; keyframe: Keyframe }) {
  const fps = useEditor((s) => s.scene.fps)
  const duration = useEditor((s) => s.scene.duration)
  const updateKey = useEditor((s) => s.updateKeyframe)
  const label = valueLabel(obj)
  const set = (patch: Partial<Keyframe>, key: string) => updateKey(obj.id, keyframe.id, patch, `${key}-${keyframe.id}`)
  return (
    <section className="border-b pb-2">
      <SectionTitle
        action={
          <IconButton label="Delete keyframe" className="size-7" onClick={() => useEditor.getState().removeKeyframe(obj.id, keyframe.id)}>
            <Trash2 className="size-3.5" />
          </IconButton>
        }
      >
        Keyframe at {formatTime(keyframe.time, fps)}
      </SectionTitle>
      <div className="px-3 py-1">
        <NumberField
          label="Time (s)"
          value={keyframe.time}
          min={0}
          max={duration}
          step={1 / fps}
          precision={3}
          onChange={(v) => set({ time: Math.round(v * fps) / fps }, 'kt')}
        />
      </div>
      <Vec3Field label="Position" value={keyframe.position} onChange={(v) => set({ position: v }, 'kp')} />
      {obj.light?.type !== 'ambient' && (
        <Vec3Field label="Rotation (°)" step={1} precision={1} value={toDeg(keyframe.rotation)} onChange={(v) => set({ rotation: toRad(v) }, 'kr')} />
      )}
      {(obj.kind === 'mesh' || obj.kind === 'model') && (
        <Vec3Field label="Scale" value={keyframe.scale} onChange={(v) => set({ scale: v }, 'ks')} />
      )}
      {label && (
        <div className="px-3 py-1">
          <NumberField
            label={label}
            value={keyframe.value}
            min={0}
            max={obj.camera ? 150 : obj.light ? 200 : 1}
            step={obj.camera ? 1 : 0.05}
            onChange={(v) => set({ value: v }, 'kv')}
          />
        </div>
      )}
    </section>
  )
}

function AnimationSection({ obj }: { obj: SceneObject }) {
  const selectedKeyId = useEditor((s) => s.selectedKeyId)
  const keyframe = obj.keyframes.find((k) => k.id === selectedKeyId)
  return (
    <>
      <section className="border-b pb-3">
        <SectionTitle>Animation</SectionTitle>
        <div className="flex flex-col gap-2 px-3">
          <Btn variant="primary" onClick={() => keyCurrentPose(obj.id)}>
            <Diamond className="size-4" />
            Key current pose at playhead
          </Btn>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {obj.keyframes.length} keyframe{obj.keyframes.length === 1 ? '' : 's'}. Tap a diamond on the timeline to edit its values. Base {valueLabel(obj)?.toLowerCase() ?? 'value'}: {baseValue(obj).toFixed(2)}.
          </p>
        </div>
      </section>
      {keyframe && <KeyframeSection key={keyframe.id} obj={obj} keyframe={keyframe} />}
    </>
  )
}

export function Inspector({ onClose }: { onClose: () => void }) {
  const obj = useSelectedObject()
  const mode = useEditor((s) => s.mode)
  const { mutate } = useLibrary()

  return (
    <aside aria-label="Inspector" className="flex h-full w-full flex-col bg-panel">
      <div className="flex h-11 shrink-0 items-center justify-between border-b pr-1 pl-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {obj ? 'Properties' : 'World'}
        </h2>
        <IconButton label="Close inspector" onClick={onClose} className="size-8">
          <X className="size-4" />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-4 scrollbar-thin">
        {!obj && (
          <>
            <p className="px-3 pt-3 text-xs leading-relaxed text-muted-foreground">
              Nothing selected. Tap an object in the viewport or the object list. World settings:
            </p>
            <SectionTitle>Skybox & environment</SectionTitle>
            <SkyboxControls />
          </>
        )}
        {obj && (
          <>
            <div className="flex flex-col gap-2 border-b px-3 py-3">
              <label className="sr-only" htmlFor="obj-name">
                Object name
              </label>
              <input
                id="obj-name"
                key={obj.id}
                defaultValue={obj.name}
                maxLength={48}
                onBlur={(e) => {
                  const name = e.target.value.trim()
                  if (name && name !== obj.name) useEditor.getState().updateObject(obj.id, { name })
                  else e.target.value = obj.name
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                className="h-9 rounded-md bg-muted px-2.5 text-sm font-medium outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <div className="grid grid-cols-3 gap-1.5">
                <Btn className="px-2 text-xs" onClick={() => useEditor.getState().duplicateObject(obj.id)}>
                  <Copy className="size-3.5" />
                  Duplicate
                </Btn>
                <Btn
                  className="px-2 text-xs"
                  onClick={async () => {
                    await saveObjectToLibrary(obj)
                    mutate()
                    toast(`Saved ${obj.name} to library`)
                  }}
                >
                  <BookmarkPlus className="size-3.5" />
                  Save
                </Btn>
                <Btn variant="danger" className="px-2 text-xs" onClick={() => useEditor.getState().removeObject(obj.id)}>
                  <Trash2 className="size-3.5" />
                  Delete
                </Btn>
              </div>
            </div>
            {mode === 'animation' && <AnimationSection obj={obj} />}
            {mode === 'modeling' && <TransformSection obj={obj} />}
            {obj.mesh && <MeshSection obj={obj} />}
            {obj.light && <LightSection obj={obj} />}
            {obj.camera && <CameraSection obj={obj} />}
            {obj.model && (
              <section>
                <SectionTitle>Imported model</SectionTitle>
                <Row label="Format">
                  <span className="font-mono text-xs uppercase">{obj.model.format}</span>
                </Row>
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
