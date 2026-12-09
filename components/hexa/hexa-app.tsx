'use client'

import dynamic from 'next/dynamic'
import { useEditor } from '@/lib/hexa/store'
import { Home } from './home'
import { Toaster } from './toaster'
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
  return (
    <>
      {projectId ? <Editor /> : <Home />}
      <Toaster />
    </>
  )
}
