'use client'
import { useState } from 'react'
import { Bookmark, Camera, RotateCcw, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react'
import { cameraPresets, NEUTRAL_EFFECTS, useSavedFilters, type EffectValues } from '@/lib/hexa/camera-effects'
import { useEditor } from '@/lib/hexa/store'
import { cn } from '@/lib/utils'

const groups: { title:string; items:{key:keyof EffectValues;label:string;min:number;max:number;unit?:string}[] }[] = [
  { title:'Color & Light', items:[{key:'brightness',label:'Brightness',min:0,max:200,unit:'%'},{key:'contrast',label:'Contrast',min:0,max:200,unit:'%'},{key:'saturation',label:'Saturation',min:0,max:200,unit:'%'},{key:'sepia',label:'Sepia',min:0,max:100},{key:'grayscale',label:'Black & White',min:0,max:100},{key:'hue',label:'Temperature / Hue',min:-180,max:180,unit:'°'},{key:'blur',label:'Soft Focus',min:0,max:8,unit:'px'}] },
  { title:'Lens & Film', items:[{key:'vignette',label:'Vignette',min:0,max:100},{key:'grain',label:'Film Grain',min:0,max:100},{key:'scanlines',label:'Scanlines',min:0,max:100},{key:'fisheye',label:'Fisheye',min:0,max:100},{key:'rgbSplit',label:'RGB Split',min:0,max:20,unit:'px'},{key:'glitch',label:'Glitch',min:0,max:100}] },
]

const same = (a: EffectValues, b: Partial<EffectValues>) =>
  (Object.keys(a) as (keyof EffectValues)[]).every((k) => a[k] === (b[k] ?? NEUTRAL_EFFECTS[k]))

export function CameraEffectsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'presets'|'adjustments'|'mine'>('presets')
  const [name, setName] = useState('')
  // The active render camera, or the first camera in the scene.
  const camera = useEditor((s) =>
    s.objects.find((o) => o.id === s.scene.activeCameraId && o.camera) ?? s.objects.find((o) => o.camera))
  const { saved, save, remove } = useSavedFilters()
  if (!open) return null

  const values: EffectValues = { ...NEUTRAL_EFFECTS, ...camera?.camera?.effects }
  const apply = (next: Partial<EffectValues>, historyKey?: string) => {
    if (!camera?.camera) return
    useEditor.getState().updateObject(camera.id, { camera: { ...camera.camera, effects: { ...NEUTRAL_EFFECTS, ...next } } }, historyKey)
  }

  return <div className="absolute inset-x-2 bottom-2 z-40 flex h-[55%] flex-col overflow-hidden rounded-xl border bg-panel/95 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-2 sm:top-2 sm:h-auto sm:w-[340px]">
    <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
      <Camera className="size-4 text-primary"/>
      <div className="min-w-0 flex-1 truncate text-sm font-semibold">Effects{camera ? ` · ${camera.name}` : ''}</div>
      <button aria-label="Reset effects" onClick={() => apply({})} className="rounded p-2 text-muted-foreground hover:bg-muted"><RotateCcw className="size-4"/></button>
      <button aria-label="Close camera effects" onClick={onClose} className="rounded p-2 hover:bg-muted"><X className="size-4"/></button>
    </div>
    {!camera ? <p className="p-5 text-center text-xs text-muted-foreground">Tambahkan kamera dulu untuk memakai efek.</p> : <>
      <div className="grid grid-cols-3 gap-1 border-b p-2">{([{id:'presets',label:'Presets',icon:Sparkles},{id:'adjustments',label:'Adjust',icon:SlidersHorizontal},{id:'mine',label:'My Filters',icon:Bookmark}] as const).map((t) => <button key={t.id} onClick={() => setTab(t.id)} className={cn('flex items-center justify-center gap-1 rounded-md py-2 text-xs', tab===t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}><t.icon className="size-3.5"/>{t.label}</button>)}</div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab==='presets' && <div className="grid grid-cols-2 gap-2">{cameraPresets.map((p) => <button key={p.name} onClick={() => apply(p.values)} className={cn('rounded-lg border p-3 text-left text-sm font-medium transition-colors', same(values, p.values) ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted')}>{p.name}</button>)}</div>}
        {tab==='adjustments' && groups.map((g) => <section key={g.title} className="mb-5"><h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">{g.title}</h3><div className="space-y-4">{g.items.map((item) => <label key={item.key} className="block"><span className="mb-1.5 flex justify-between text-xs"><span>{item.label}</span><span className="tabular-nums text-muted-foreground">{values[item.key]}{item.unit ?? ''}</span></span><input className="w-full" type="range" min={item.min} max={item.max} step={1} value={values[item.key]} onChange={(e) => apply({ ...values, [item.key]: Number(e.target.value) }, `fx-${item.key}-${camera.id}`)}/></label>)}</div></section>)}
        {tab==='mine' && <div className="space-y-3">
          <div className="text-xs text-muted-foreground">Simpan kombinasi pengaturan efek agar bisa digunakan lagi.</div>
          <div className="flex gap-2"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder="Nama filter" className="min-w-0 flex-1 rounded-md border bg-background px-2 py-2 text-sm"/><button onClick={() => { save(name, values); setName('') }} className="rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground">Save</button></div>
          {saved.length===0 ? <p className="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">Belum ada filter tersimpan.</p> : saved.map((p) => <div key={p.name} className="flex gap-2"><button onClick={() => apply(p.values)} className="min-w-0 flex-1 rounded-lg border p-3 text-left text-sm hover:bg-muted">{p.name}</button><button aria-label={`Hapus filter ${p.name}`} onClick={() => remove(p.name)} className="rounded-lg border px-3 text-muted-foreground hover:bg-muted"><Trash2 className="size-4"/></button></div>)}
        </div>}
      </div>
    </>}
  </div>
}
