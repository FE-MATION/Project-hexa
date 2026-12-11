'use client'
import { useState } from 'react'
import { Camera, SlidersHorizontal, Sparkles, Bookmark, X, RotateCcw } from 'lucide-react'
import { cameraPresets, useCameraEffects, type EffectValues } from '@/lib/hexa/camera-effects'
import { cn } from '@/lib/utils'

const groups: { title:string; items:{key:keyof EffectValues;label:string;min:number;max:number;unit?:string}[] }[] = [
 {title:'Color & Light',items:[{key:'brightness',label:'Brightness',min:0,max:200,unit:'%'},{key:'contrast',label:'Contrast',min:0,max:200,unit:'%'},{key:'saturation',label:'Saturation',min:0,max:200,unit:'%'},{key:'sepia',label:'Sepia',min:0,max:100},{key:'grayscale',label:'Black & White',min:0,max:100},{key:'hue',label:'Temperature / Hue',min:-180,max:180,unit:'°'},{key:'blur',label:'Soft Focus',min:0,max:8,unit:'px'}]},
 {title:'Lens & Film',items:[{key:'vignette',label:'Vignette',min:0,max:100},{key:'grain',label:'Film Grain',min:0,max:100},{key:'scanlines',label:'Scanlines',min:0,max:100},{key:'fisheye',label:'Fisheye',min:0,max:100},{key:'rgbSplit',label:'RGB Split',min:0,max:20,unit:'px'},{key:'glitch',label:'Glitch',min:0,max:100}]},
]
export function CameraEffectsPanel({open,onClose}:{open:boolean;onClose:()=>void}) {
 const [tab,setTab]=useState<'presets'|'adjustments'|'mine'>('presets')
 const {values,activePreset,saved,setValue,applyPreset,saveCurrent,loadSaved,reset}=useCameraEffects()
 const [name,setName]=useState('')
 if(!open)return null
 return <div className="absolute inset-y-2 right-2 z-40 flex w-[min(340px,calc(100%-16px))] flex-col overflow-hidden rounded-xl border bg-panel/95 shadow-2xl backdrop-blur-xl">
  <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3"><Camera className="size-4 text-primary"/><div className="flex-1 text-sm font-semibold">Camera Effects</div><button aria-label="Reset effects" onClick={reset} className="rounded p-2 text-muted-foreground hover:bg-muted"><RotateCcw className="size-4"/></button><button aria-label="Close camera effects" onClick={onClose} className="rounded p-2 hover:bg-muted"><X className="size-4"/></button></div>
  <div className="grid grid-cols-3 gap-1 border-b p-2">{([{id:'presets',label:'Presets',icon:Sparkles},{id:'adjustments',label:'Adjust',icon:SlidersHorizontal},{id:'mine',label:'My Filters',icon:Bookmark}] as const).map(t=><button key={t.id} onClick={()=>setTab(t.id)} className={cn('flex items-center justify-center gap-1 rounded-md py-2 text-xs',tab===t.id?'bg-primary text-primary-foreground':'text-muted-foreground hover:bg-muted')}><t.icon className="size-3.5"/>{t.label}</button>)}</div>
  <div className="min-h-0 flex-1 overflow-y-auto p-3">
   {tab==='presets'&&<div className="grid grid-cols-2 gap-2">{cameraPresets.map(p=><button key={p.name} onClick={()=>applyPreset(p)} className={cn('rounded-lg border p-3 text-left text-sm transition-colors',activePreset===p.name?'border-primary bg-primary/10':'border-border hover:bg-muted')}><div className="mb-2 flex h-12 items-center justify-center rounded bg-gradient-to-br from-amber-500/30 via-fuchsia-500/20 to-cyan-500/30"><Sparkles className="size-5 opacity-70"/></div><span className="font-medium">{p.name}</span></button>)}</div>}
   {tab==='adjustments'&&groups.map(g=><section key={g.title} className="mb-5"><h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">{g.title}</h3><div className="space-y-4">{g.items.map(item=><label key={item.key} className="block"><span className="mb-1.5 flex justify-between text-xs"><span>{item.label}</span><span className="tabular-nums text-muted-foreground">{values[item.key]}{item.unit??''}</span></span><input className="w-full accent-[hsl(var(--primary))]" type="range" min={item.min} max={item.max} step={1} value={values[item.key]} onChange={e=>setValue(item.key,Number(e.target.value))}/></label>)}</div></section>)}
   {tab==='mine'&&<div className="space-y-3"><div className="text-xs text-muted-foreground">Simpan kombinasi pengaturan efek agar bisa digunakan lagi.</div><div className="flex gap-2"><input value={name} onChange={e=>setName(e.target.value)} maxLength={32} placeholder="Nama filter" className="min-w-0 flex-1 rounded-md border bg-background px-2 py-2 text-sm"/><button onClick={()=>{saveCurrent(name);setName('')}} className="rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground">Save</button></div>{saved.length===0?<p className="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">Belum ada filter tersimpan.</p>:saved.map(p=><button key={p.name} onClick={()=>loadSaved(p.name)} className="block w-full rounded-lg border p-3 text-left text-sm hover:bg-muted">{p.name}</button>)}</div>}
  </div>
  <div className="border-t px-3 py-2 text-[10px] text-muted-foreground">Pratinjau efek diterapkan pada viewport. Integrasi ke ekspor gambar/video dilakukan pada tahap berikutnya.</div>
 </div>
}
