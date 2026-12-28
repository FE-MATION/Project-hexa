'use client'

import { Minimize, RotateCwSquare } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from './toaster'
import { IconButton } from './ui'

/** Full screen + landscape lock, for phones with auto-rotate turned off. */
export function RotateButton() {
  const [supported, setSupported] = useState(false)
  const [full, setFull] = useState(false)

  useEffect(() => {
    setSupported(Boolean(document.fullscreenEnabled) && window.matchMedia('(pointer: coarse)').matches)
    const update = () => setFull(Boolean(document.fullscreenElement))
    update()
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])

  if (!supported) return null

  const toggle = async () => {
    try {
      if (document.fullscreenElement) return await document.exitFullscreen()
      await document.documentElement.requestFullscreen()
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: 'landscape') => Promise<void> }
      await orientation.lock?.('landscape')
    } catch {
      toast('Turn your phone sideways to use landscape')
    }
  }

  return (
    <IconButton label={full ? 'Exit full screen' : 'Landscape full screen'} onClick={toggle}>
      {full ? <Minimize className="size-4" /> : <RotateCwSquare className="size-4" />}
    </IconButton>
  )
}
