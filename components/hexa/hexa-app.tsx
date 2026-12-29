'use client'

import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { checkDevice, presetFor } from '@/lib/hexa/device'
import { useSettings } from '@/lib/hexa/settings'
import { useEditor } from '@/lib/hexa/store'
import { Home } from './home'
import { toast, Toaster } from './toaster'
import { HexaMark } from './ui'

const Editor = dynamic(() => import('./editor/editor').then((m) => m.Editor), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center bg-background">
      <HexaMark className="size-10 animate-pulse" />
    </div>
  ),
})

export function HexaApp() {
  const projectId = useEditor((s) => s.projectId)

  // First visit only: match the settings to the device. Saved choices are never overwritten.
  useEffect(() => {
    try {
      if (localStorage.getItem('hexa:settings')) return
    } catch {
      return
    }
    const { tier } = checkDevice()
    const preset = presetFor(tier)
    useSettings.getState().update({ maxDpr: preset.maxDpr, antialias: preset.antialias, shadows: preset.shadows, defaultFps: preset.fps })
    if (preset.label === 'Light') toast('Light settings turned on for this device')
  }, [])
  return (
    <>
      {projectId ? <Editor /> : <Home />}
      <Toaster />
    </>
  )
}
