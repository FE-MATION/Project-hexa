'use client'

import { Download, Loader2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { downloadBlob, exportModel, exportProjectFile, isLowMemoryDevice, renderStill, renderVideo, safeName, videoFormat } from '@/lib/hexa/exporters'
import { checkDevice, presetFor } from '@/lib/hexa/device'
import { useEditor } from '@/lib/hexa/store'
import type { ModelFormat } from '@/lib/hexa/types'
import { toast } from '../toaster'
import { Btn, Modal, ProgressBar, Row, Segmented, Select, Toggle } from '../ui'

type Tab = 'image' | 'video' | 'model' | 'project'

const RESOLUTIONS = [
  { value: '1280x720', label: 'HD 1280×720' },
  { value: '1920x1080', label: 'Full HD 1920×1080' },
  { value: '1080x1920', label: 'Portrait 1080×1920' },
  { value: '1080x1080', label: 'Square 1080×1080' },
  { value: '854x480', label: 'SD 854×480' },
  { value: '3840x2160', label: '4K 3840×2160' },
]

function useCameraOptions() {
  const cams = useEditor((s) => s.objects.filter((o) => o.kind === 'camera').map((o) => `${o.id}|${o.name}`).join(','))
  const opts = [{ value: 'view', label: 'Viewport camera' }]
  for (const c of cams ? cams.split(',') : []) {
    const [value, label] = c.split('|')
    opts.push({ value, label })
  }
  return opts
}

export function ExportDialog() {
  const open = useEditor((s) => s.exportOpen)
  const activeCam = useEditor((s) => s.scene.activeCameraId)
  const projectName = useEditor((s) => s.projectName)
  const sceneFps = useEditor((s) => s.scene.fps)
  const duration = useEditor((s) => s.scene.duration)
  const [tab, setTab] = useState<Tab>('image')
  const [res, setRes] = useState<string>(() => presetFor(checkDevice().tier).resolution)
  const [camera, setCamera] = useState<string | null>(null)
  const [imgFormat, setImgFormat] = useState<'png' | 'jpeg'>('png')
  const [modelFormat, setModelFormat] = useState<ModelFormat>('glb')
  const [selectedOnly, setSelectedOnly] = useState(false)
  const [includeAnim, setIncludeAnim] = useState(true)
  const [videoFps, setVideoFps] = useState<number>(sceneFps)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const abort = useRef<AbortController | null>(null)
  const cameraOptions = useCameraOptions()
  const vFormat = videoFormat()
  const close = () => {
    abort.current?.abort()
    useEditor.getState().setPanel({ exportOpen: false })
  }

  const [w, h] = res.split('x').map(Number)
  const recommended = presetFor(checkDevice().tier).resolution.split('x').map(Number)
  // Follow the active render camera until the user picks one.
  const picked = camera ?? activeCam ?? 'view'
  const camId = picked === 'view' || !cameraOptions.some((c) => c.value === picked) ? null : picked
  const base = safeName(projectName)

  const run = async () => {
    setBusy(true)
    setProgress(0)
    try {
      if (tab === 'image') {
        const blob = await renderStill({ width: w, height: h, cameraId: camId, format: imgFormat })
        downloadBlob(blob, `${base}.${imgFormat === 'png' ? 'png' : 'jpg'}`)
      } else if (tab === 'video') {
        abort.current = new AbortController()
        const { blob, ext } = await renderVideo({ width: w, height: h, fps: videoFps, cameraId: camId, onProgress: setProgress, signal: abort.current.signal })
        downloadBlob(blob, `${base}.${ext}`)
      } else if (tab === 'model') {
        const { blob, filename } = await exportModel({ format: modelFormat, selectedOnly, includeAnimation: includeAnim })
        downloadBlob(blob, filename)
      } else {
        const blob = await exportProjectFile(useEditor.getState().getProject())
        downloadBlob(blob, `${base}.hexa.json`)
      }
      toast('Export complete')
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') toast(err instanceof Error ? err.message : 'Export failed', 'error')
    } finally {
      abort.current = null
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <Modal
      open
      onClose={close}
      title="Export"
      footer={
        <div className="flex w-full items-center gap-2">
          {busy && tab === 'video' && (
            <Btn variant="ghost" onClick={() => abort.current?.abort()}>
              Cancel
            </Btn>
          )}
          <Btn variant="primary" className="ml-auto" disabled={busy || (tab === 'video' && !vFormat)} onClick={run}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {busy ? 'Exporting…' : 'Export'}
          </Btn>
        </div>
      }
    >
      <div className="flex flex-col gap-1 py-3">
        <div className="px-3 pb-2">
          <Segmented
            label="Export type"
            value={tab}
            onChange={(v) => !busy && setTab(v)}
            options={[
              { value: 'image', label: 'Image' },
              { value: 'video', label: 'Video' },
              { value: 'model', label: '3D Model' },
              { value: 'project', label: 'Project' },
            ]}
          />
        </div>
        {(tab === 'image' || tab === 'video') && (
          <>
            <Row label="Resolution">
              <Select label="Resolution" value={res} onChange={setRes} options={RESOLUTIONS} />
            </Row>
            <Row label="Camera">
              <Select label="Render camera" value={camId ?? 'view'} onChange={setCamera} options={cameraOptions} />
            </Row>
          </>
        )}
        {tab === 'image' && (
          <Row label="Format">
            <Select label="Image format" value={imgFormat} onChange={setImgFormat} options={[{ value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }]} />
          </Row>
        )}
        {tab === 'video' && (
          <>
            <Row label="Frame rate">
              <Select label="Video frame rate" value={videoFps} onChange={setVideoFps} options={[24, 25, 30, 60].map((v) => ({ value: v, label: `${v} fps` }))} />
            </Row>
            <p className="px-3 text-[11px] leading-relaxed text-muted-foreground">
              {vFormat
                ? `Renders ${Math.round(duration * videoFps)} frames (${duration}s) frame-by-frame to ${vFormat.toUpperCase()}.`
                : 'This browser cannot encode video. Try a recent Chrome, Edge or Firefox.'}
            </p>
            {isLowMemoryDevice() && w * h > recommended[0] * recommended[1] && (
              <p className="px-3 text-[11px] leading-relaxed text-destructive">
                This device has limited memory. {res} may crash the browser; use {recommended.join('×')}, or save the project and export it on a stronger device.
              </p>
            )}
            {busy && (
              <div className="px-3 pt-2">
                <ProgressBar value={progress} label="Rendering video" />
              </div>
            )}
          </>
        )}
        {tab === 'model' && (
          <>
            <Row label="Format">
              <Select
                label="Model format"
                value={modelFormat}
                onChange={setModelFormat}
                options={[{ value: 'glb', label: 'GLB (binary glTF)' }, { value: 'gltf', label: 'glTF (JSON)' }, { value: 'obj', label: 'OBJ' }]}
              />
            </Row>
            <Row label="Selected only">
              <Toggle label="Export selected object only" checked={selectedOnly} onChange={setSelectedOnly} />
            </Row>
            {modelFormat !== 'obj' && (
              <Row label="Include animation">
                <Toggle label="Include animation" checked={includeAnim} onChange={setIncludeAnim} />
              </Row>
            )}
          </>
        )}
        {tab === 'project' && (
          <p className="px-3 text-xs leading-relaxed text-muted-foreground">
            Downloads a .hexa.json file with the full scene, keyframes, curves and imported models. Open it from the home screen on any device.
          </p>
        )}
      </div>
    </Modal>
  )
}
