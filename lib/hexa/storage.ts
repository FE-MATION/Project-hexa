import type { LibraryItem, Project, ProjectMeta, StoredAsset } from './types'

const INDEX_KEY = 'hexa:projects'
const projectKey = (id: string) => `hexa:project:${id}`

export function listProjects(): ProjectMeta[] {
  if (typeof window === 'undefined') return []
  try {
    const list = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]') as ProjectMeta[]
    return list.sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

function writeIndex(list: ProjectMeta[]) {
  localStorage.setItem(INDEX_KEY, JSON.stringify(list))
}

export function saveProject(project: Project, thumbnail?: string) {
  localStorage.setItem(projectKey(project.id), JSON.stringify(project))
  const list = listProjects().filter((p) => p.id !== project.id)
  const prev = listProjects().find((p) => p.id === project.id)
  list.push({
    id: project.id,
    name: project.name,
    updatedAt: project.updatedAt,
    objectCount: project.objects.length,
    thumbnail: thumbnail ?? prev?.thumbnail,
  })
  try {
    writeIndex(list)
  } catch {
    writeIndex(list.map((p) => ({ ...p, thumbnail: undefined })))
  }
}

export function loadProject(id: string): Project | null {
  try {
    const raw = localStorage.getItem(projectKey(id))
    return raw ? (JSON.parse(raw) as Project) : null
  } catch {
    return null
  }
}

export function deleteProject(id: string) {
  localStorage.removeItem(projectKey(id))
  writeIndex(listProjects().filter((p) => p.id !== id))
}

// IndexedDB for binary model assets and the saved-model library.
const DB_NAME = 'project-hexa'
let dbPromise: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        req.result.createObjectStore('assets', { keyPath: 'id' })
        req.result.createObjectStore('library', { keyPath: 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const d = await db()
  return new Promise<T>((resolve, reject) => {
    const req = fn(d.transaction(store, mode).objectStore(store))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const putAsset = (asset: StoredAsset) => tx('assets', 'readwrite', (s) => s.put(asset))
export const getAsset = (id: string) =>
  tx<StoredAsset | undefined>('assets', 'readonly', (s) => s.get(id))

export const putLibraryItem = (item: LibraryItem) => tx('library', 'readwrite', (s) => s.put(item))
export const deleteLibraryItem = (id: string) => tx('library', 'readwrite', (s) => s.delete(id))
export async function listLibrary(): Promise<LibraryItem[]> {
  const items = await tx<LibraryItem[]>('library', 'readonly', (s) => s.getAll())
  return items.sort((a, b) => b.createdAt - a.createdAt)
}
