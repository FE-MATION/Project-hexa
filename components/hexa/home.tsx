'use client'

import { Box, FolderOpen, Plus, Settings2, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { createProject } from '@/lib/hexa/defaults'
import { importProjectFile } from '@/lib/hexa/exporters'
import { useSettings } from '@/lib/hexa/settings'
import { deleteProject, listProjects, loadProject } from '@/lib/hexa/storage'
import { useEditor } from '@/lib/hexa/store'
import { RotateButton } from './rotate-button'
import { SettingsDialog } from './settings-dialog'
import { toast } from './toaster'
import { Btn, HexaMark, IconButton, Modal, NumberField, Select } from './ui'

function timeAgo(ts: number) {
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(ts).toLocaleDateString()
}

export function Home() {
  const { data: projects = [], mutate } = useSWR('hexa:projects', () => listProjects())
  const [newOpen, setNewOpen] = useState(false)
  const [settings, setSettings] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const defaults = useSettings()
  const [name, setName] = useState('Untitled Project')
  const [fps, setFps] = useState(defaults.defaultFps)
  const [duration, setDuration] = useState(defaults.defaultDuration)

  const open = (id: string) => {
    const p = loadProject(id)
    if (p) useEditor.getState().openProject(p)
    else toast('Project could not be loaded', 'error')
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center gap-2.5 px-5 pt-4 land:pt-2">
        <HexaMark className="size-7" />
        <span className="text-base font-semibold tracking-tight">Project Hexa</span>
        <div className="ml-auto flex gap-1">
          <RotateButton />
          <IconButton label="Settings" onClick={() => setSettings(true)}>
            <Settings2 className="size-5" />
          </IconButton>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-5 py-6 md:grid-cols-[18rem_minmax(0,1fr)] md:gap-10 md:py-10 land:grid-cols-[15rem_minmax(0,1fr)] land:gap-6 land:py-3">
        <section className="flex flex-col items-center gap-4 text-center md:sticky md:top-6 md:self-start md:items-start md:text-left land:sticky land:top-3 land:self-start land:gap-2">
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight land:text-xl">Build a scene, then make it move.</h1>
          <button type="button" onClick={() => setNewOpen(true)} className="group relative my-1 size-40 self-center rounded-full focus-visible:outline-2 land:my-0 land:size-28">
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-primary text-primary-foreground transition-transform [clip-path:polygon(50%_0,93%_25%,93%_75%,50%_100%,7%_75%,7%_25%)] group-hover:scale-105 group-active:scale-95">
              <Plus className="size-8" strokeWidth={2.5} />
              <span className="text-sm font-semibold">New project</span>
            </span>
          </button>
          <Btn className="h-11 self-stretch land:h-9" onClick={() => fileRef.current?.click()}>
            <FolderOpen className="size-4 text-primary" />
            Open a .hexa.json file
          </Btn>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                const p = await importProjectFile(file)
                useEditor.getState().openProject(p)
              } catch (err) {
                toast(err instanceof Error ? err.message : 'Could not open file', 'error')
              }
            }}
          />
        </section>

        <section aria-labelledby="recent" className="flex flex-col gap-3">
          <h2 id="recent" className="text-lg font-semibold">Your projects</h2>
          {projects.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground land:py-6">
              <Box className="size-6 text-primary" />
              No projects yet. Start a new one and it will be saved in this browser.
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {projects.map((p) => (
                <li key={p.id} className="relative overflow-hidden rounded-2xl border bg-card">
                  <button type="button" onClick={() => open(p.id)} className="block w-full text-left">
                    <div className="aspect-video bg-muted">
                      {p.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.thumbnail} alt="" className="size-full object-cover" />
                      ) : (
                        <div className="flex size-full items-center justify-center text-muted-foreground">
                          <Box className="size-6" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-0.5 px-3 py-2.5">
                      <span className="truncate text-sm font-semibold">{p.name}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {p.objectCount} objects, {timeAgo(p.updatedAt)}
                      </span>
                    </div>
                  </button>
                  <IconButton
                    label={`Delete ${p.name}`}
                    className="absolute top-1.5 right-1.5 size-8 bg-panel/80"
                    onClick={() => {
                      if (!confirm(`Delete "${p.name}"? This cannot be undone.`)) return
                      deleteProject(p.id)
                      mutate()
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="New Project"
        footer={
          <Btn
            variant="primary"
            className="ml-auto"
            onClick={() => {
              const p = createProject(name.trim() || 'Untitled Project', fps, duration)
              setNewOpen(false)
              useEditor.getState().openProject(p)
            }}
          >
            Create
          </Btn>
        }
      >
        <div className="flex flex-col gap-3 p-4">
          <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            Name
            <input
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              className="h-10 rounded-md bg-muted px-3 text-sm text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Select label="Frame rate" value={fps} onChange={setFps} options={[24, 25, 30, 60].map((v) => ({ value: v, label: `${v} fps` }))} />
            <NumberField label="Seconds" value={duration} min={1} max={120} step={1} precision={0} onChange={setDuration} />
          </div>
        </div>
      </Modal>
      <SettingsDialog open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}
