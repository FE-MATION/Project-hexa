'use client'

import { useState } from 'react'
import { checkDevice, presetFor } from '@/lib/hexa/device'
import { useSettings } from '@/lib/hexa/settings'
import { toast } from './toaster'
import { Btn, Row, SectionTitle } from './ui'

/** Settings section: what was detected and the settings that suit it. */
export function DeviceCheck() {
  const [report] = useState(checkDevice)
  const update = useSettings((s) => s.update)
  const preset = presetFor(report.tier)
  const facts = [
    ['Memory', report.memory ? `about ${report.memory} GB` : 'not reported'],
    ['CPU cores', report.cores ?? 'not reported'],
    ['Graphics', report.gpu ?? 'not available'],
    ['MP4 export', report.mp4 ? 'supported' : 'not supported'],
  ] as const

  return (
    <>
      <SectionTitle>Your device</SectionTitle>
      {facts.map(([label, value]) => (
        <Row key={label} label={label}>
          <span className="truncate text-right text-xs" title={String(value)}>{value}</span>
        </Row>
      ))}
      <div className="flex flex-col gap-2 px-3 py-2">
        {report.tier === 'unsupported' ? (
          <p className="text-xs leading-relaxed text-destructive">This browser has no WebGL 2, so the 3D view cannot run. Try a recent version of Chrome.</p>
        ) : (
          <>
            <p className="text-xs leading-relaxed">
              <span className="font-semibold text-primary">{preset.label} setup suggested.</span> Export at {preset.resolution.replace('x', '×')}, {preset.fps} fps. This is an estimate; check with a test export.
            </p>
            <Btn
              variant="primary"
              onClick={() => {
                update({ maxDpr: preset.maxDpr, antialias: preset.antialias, shadows: preset.shadows, defaultFps: preset.fps })
                toast('Recommended settings applied')
              }}
            >
              Use recommended settings
            </Btn>
          </>
        )}
      </div>
    </>
  )
}
