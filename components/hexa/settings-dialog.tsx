'use client'

import { useSettings } from '@/lib/hexa/settings'
import { DeviceCheck } from './device-check'
import { Modal, Row, SectionTitle, Segmented, Select, Toggle } from './ui'

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings()
  if (!open) return null
  return (
    <Modal open onClose={onClose} title="Settings">
      <div className="flex flex-col pb-4">
        <DeviceCheck />
        <SectionTitle>Performance</SectionTitle>
        <Row label="Render quality">
          <Select
            label="Render quality"
            value={s.maxDpr}
            onChange={(v) => s.update({ maxDpr: v })}
            options={[
              { value: 1, label: 'Battery saver' },
              { value: 1.5, label: 'Balanced' },
              { value: 2, label: 'Sharp' },
            ]}
          />
        </Row>
        <Row label="Antialiasing (reloads viewport)">
          <Toggle label="Antialiasing" checked={s.antialias} onChange={(v) => s.update({ antialias: v })} />
        </Row>
        <Row label="Shadows">
          <Toggle label="Shadows" checked={s.shadows} onChange={(v) => s.update({ shadows: v })} />
        </Row>
        <Row label="Show FPS meter">
          <Toggle label="Show FPS meter" checked={s.showFps} onChange={(v) => s.update({ showFps: v })} />
        </Row>
        <SectionTitle>Viewport</SectionTitle>
        <Row label="Grid floor">
          <Toggle label="Grid floor" checked={s.showGrid} onChange={(v) => s.update({ showGrid: v })} />
        </Row>
        <Row label="Light & camera icons">
          <Toggle label="Light and camera icons" checked={s.showIcons} onChange={(v) => s.update({ showIcons: v })} />
        </Row>
        <Row label="Snap transforms">
          <Toggle label="Snap transforms" checked={s.snap} onChange={(v) => s.update({ snap: v })} />
        </Row>
        <div className="px-3 py-1.5">
          <Segmented
            label="Gizmo space"
            value={s.gizmoSpace}
            onChange={(v) => s.update({ gizmoSpace: v })}
            options={[
              { value: 'world', label: 'World space' },
              { value: 'local', label: 'Local space' },
            ]}
          />
        </div>
        <SectionTitle>Projects</SectionTitle>
        <Row label="Autosave">
          <Toggle label="Autosave" checked={s.autosave} onChange={(v) => s.update({ autosave: v })} />
        </Row>
        <Row label="Default FPS">
          <Select label="Default FPS" value={s.defaultFps} onChange={(v) => s.update({ defaultFps: v })} options={[24, 25, 30, 60].map((v) => ({ value: v, label: `${v} fps` }))} />
        </Row>
        <Row label="Default length">
          <Select label="Default length" value={s.defaultDuration} onChange={(v) => s.update({ defaultDuration: v })} options={[3, 5, 10, 20, 30].map((v) => ({ value: v, label: `${v} s` }))} />
        </Row>
      </div>
    </Modal>
  )
}
