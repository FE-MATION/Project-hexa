'use client'

import { Box, FolderOpen, Plus, Settings2, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { createProject } from '@/lib/hexa/defaults'
import { importProjectFile } from '@/lib/hexa/exporters'
import { useSettings } from '@/lib/hexa/settings'
import { deleteProject, listProjects, loadProject } from '@/lib/hexa/storage'
import { useEditor } from '@/lib/hexa/store'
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
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 pt-6">
        <HexaMark className="size-8" />
        <span className="text-sm font-bold tracking-[0.3em]">PROJECT HEXA</span>
        <IconButton label="Settings" className="ml-auto" onClick={() => setSettings(true)}>
          <Settings2 className="size-5" />
        </IconButton>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-10">
        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">
              Model and animate in 3D, <span className="text-primary">right in your browser.</span>
            </h1>
            <p className="max-w-xl text-pretty leading-relaxed text-muted-foreground">
              Build scenes from primitives and imported models, light them, keyframe them with per-segment curves, and export images, video and glTF.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="flex h-28 flex-col justify-between rounded-xl bg-primary p-4 text-left text-primary-foreground transition-transform active:scale-[0.98]"
            >
              <Plus className="size-6" />
              <span className="text-base font-semibold">New Project</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-28 flex-col justify-between rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent"
            >
              <FolderOpen className="size-6 text-primary" />
              <span>
                <span className="block text-base font-semibold">Open Project</span>
                <span className="text-xs text-muted-foreground">Import a .hexa.json file</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSettings(true)}
              className="flex h-28 flex-col justify-between rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent"
            >
              <Settings2 className="size-6 text-primary" />
              <span>
                <span className="block text-base font-semibold">Settings</span>
                <span className="text-xs text-muted-foreground">Quality, autosave, defaults</span>
              </span>
            </button>
          </div>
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

        <section aria-labelledby="recent" className="flex flex-col gap-4">
          <h2 id="recent" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Recent Projects
          </h2>
          {projects.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              <Box className="size-6" />
              No projects yet. Projects you create are saved in this browser.
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {projects.map((p) => (
                <li key={p.id} className="group relative overflow-hidden rounded-xl border bg-card">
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
                    <div className="flex flex-col gap-0.5 p-3">
                      <span className="truncate text-sm font-medium">{p.name}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {p.objectCount} objects · {timeAgo(p.updatedAt)}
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
