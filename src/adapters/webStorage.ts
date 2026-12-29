// Browser-native workspace storage for Web-First Graphite Studio:
// 1) Real OS directories via File System Access API (`showDirectoryPicker`) on Chromium/Edge/Brave.
// 2) High-capacity IndexedDB (`graphite_studio_fs_v1`) for Firefox, Zen, Safari, and mobile browsers.
// 3) Seamless read fallback to legacy `localStorage` (`graphite_fs::`) entries.
import type { DirectoryEntryInfo, PickedLocalFile } from './types';

const IDB_NAME = 'graphite_studio_fs_v1';
const IDB_STORE = 'files';
const LEGACY_FILE_PREFIX = 'graphite_fs::';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'target',
  '.next',
  '.turbo',
  '__pycache__',
  '.venv',
  'venv',
]);

export interface FsDirectoryHandleLike {
  kind: 'directory';
  name: string;
  entries(): AsyncIterableIterator<[string, FsHandleLike]>;
  getDirectoryHandle(name: string, opts?: { create?: boolean }): Promise<FsDirectoryHandleLike>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FsFileHandleLike>;
}

export interface FsFileHandleLike {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{
    write(data: string | Blob | Uint8Array): Promise<void>;
    close(): Promise<void>;
  }>;
}

export type FsHandleLike = FsDirectoryHandleLike | FsFileHandleLike;

const mountedDirectories = new Map<string, FsDirectoryHandleLike>();

export function normalizeRelPath(relPath: string): string {
  const parts = relPath
    .replace(/\\/g, '/')
    .split('/')
    .filter((p) => p.length > 0 && p !== '.');
  for (const part of parts) {
    if (part === '..') {
      throw new Error(`Path traversal rejected: ${relPath}`);
    }
  }
  return parts.join('/');
}

export function registerMountedDirectory(handle: FsDirectoryHandleLike): string {
  const safeName = handle.name.trim() || 'local-folder';
  const key = `fsa://${safeName}`;
  mountedDirectories.set(key, handle);
  return key;
}

export function getMountedDirectory(projectRoot: string): FsDirectoryHandleLike | null {
  return mountedDirectories.get(projectRoot) ?? null;
}

export function hasFileSystemAccessPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export async function pickBrowserDirectory(): Promise<string | null> {
  if (typeof window === 'undefined') return 'browser-local-workspace';
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirectoryHandleLike>;
    }
  ).showDirectoryPicker;
  if (typeof picker !== 'function') {
    return 'browser-local-workspace';
  }
  try {
    const dirHandle = await picker({ mode: 'readwrite' });
    return registerMountedDirectory(dirHandle);
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return null;
    // SecurityError / unsupported context -> fall back to IndexedDB workspace
    return 'browser-local-workspace';
  }
}

export async function pickBrowserFile(options?: {
  title?: string;
  extensions?: string[];
}): Promise<PickedLocalFile | null> {
  if (typeof window === 'undefined') return null;
  const picker = (
    window as unknown as {
      showOpenFilePicker?: (opts?: unknown) => Promise<FsFileHandleLike[]>;
    }
  ).showOpenFilePicker;
  if (typeof picker !== 'function') return null;

  try {
    const exts = (options?.extensions ?? []).map((e) => (e.startsWith('.') ? e : `.${e}`));
    const handles = await picker({
      multiple: false,
      ...(exts.length > 0
        ? {
            types: [
              {
                description: options?.title ?? 'Graphite Files',
                accept: { '*/*': exts },
              },
            ],
          }
        : {}),
    });
    const first = handles?.[0];
    if (!first) return null;
    const file = await first.getFile();
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { name: file.name, path: file.name, bytes };
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return null;
    return null;
  }
}

// ---- File System Access API operations ----

async function resolveDirSubpath(
  root: FsDirectoryHandleLike,
  subDir?: string,
  create = false
): Promise<FsDirectoryHandleLike> {
  const clean = subDir ? normalizeRelPath(subDir) : '';
  if (!clean) return root;
  let current = root;
  for (const seg of clean.split('/')) {
    current = await current.getDirectoryHandle(seg, { create });
  }
  return current;
}

export async function readFromMountedDir(root: FsDirectoryHandleLike, relativePath: string): Promise<string> {
  const clean = normalizeRelPath(relativePath);
  const parts = clean.split('/');
  const fileName = parts.pop();
  if (!fileName) throw new Error(`Invalid file path: ${relativePath}`);
  const dir = await resolveDirSubpath(root, parts.join('/'), false);
  const fh = await dir.getFileHandle(fileName, { create: false });
  const file = await fh.getFile();
  return file.text();
}

export async function writeToMountedDir(
  root: FsDirectoryHandleLike,
  relativePath: string,
  content: string
): Promise<void> {
  const clean = normalizeRelPath(relativePath);
  const parts = clean.split('/');
  const fileName = parts.pop();
  if (!fileName) throw new Error(`Invalid file path: ${relativePath}`);
  const dir = await resolveDirSubpath(root, parts.join('/'), true);
  const fh = await dir.getFileHandle(fileName, { create: true });
  const writable = await fh.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function listMountedDirFiles(
  root: FsDirectoryHandleLike,
  subDir?: string,
  maxFiles = 2000
): Promise<string[]> {
  const results: string[] = [];
  const startPrefix = subDir ? normalizeRelPath(subDir) : '';
  let startDir: FsDirectoryHandleLike;
  try {
    startDir = await resolveDirSubpath(root, startPrefix, false);
  } catch {
    return [];
  }

  const walk = async (dir: FsDirectoryHandleLike, prefix: string, depth: number): Promise<void> => {
    if (depth > 8 || results.length >= maxFiles) return;
    for await (const [name, handle] of dir.entries()) {
      if (results.length >= maxFiles) break;
      if (handle.kind === 'directory') {
        if (IGNORED_DIRS.has(name) || name.startsWith('.')) continue;
        await walk(handle, prefix ? `${prefix}/${name}` : name, depth + 1);
      } else {
        results.push(prefix ? `${prefix}/${name}` : name);
      }
    }
  };

  await walk(startDir, startPrefix, 0);
  return results.sort();
}

export async function listMountedDirEntries(
  root: FsDirectoryHandleLike,
  subDir?: string
): Promise<DirectoryEntryInfo[]> {
  const startPrefix = subDir ? normalizeRelPath(subDir) : '';
  let dir: FsDirectoryHandleLike;
  try {
    dir = await resolveDirSubpath(root, startPrefix, false);
  } catch {
    return [];
  }

  const entries: DirectoryEntryInfo[] = [];
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === 'directory') {
      if (IGNORED_DIRS.has(name)) continue;
      entries.push({
        name,
        relPath: startPrefix ? `${startPrefix}/${name}` : name,
        isDir: true,
        size: 0,
      });
    } else {
      let size = 0;
      try {
        const f = await handle.getFile();
        size = f.size;
      } catch {
        size = 0;
      }
      entries.push({
        name,
        relPath: startPrefix ? `${startPrefix}/${name}` : name,
        isDir: false,
        size,
      });
    }
  }
  return entries.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
}

// ---- IndexedDB High-Capacity Browser Workspace ----

let idbPromise: Promise<IDBDatabase | null> | null = null;

function openWorkspaceDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!idbPromise) {
    idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return idbPromise;
}

export async function idbReadFile(projectRoot: string, relativePath: string): Promise<string | null> {
  const clean = normalizeRelPath(relativePath);
  const key = `${projectRoot}/${clean}`;
  const db = await openWorkspaceDb();
  if (db) {
    const val = await new Promise<string | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (val !== null) return val;
  }
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem(`${LEGACY_FILE_PREFIX}${key}`);
  }
  return null;
}

export async function idbWriteFile(projectRoot: string, relativePath: string, content: string): Promise<void> {
  const clean = normalizeRelPath(relativePath);
  const key = `${projectRoot}/${clean}`;
  const db = await openWorkspaceDb();
  if (db) {
    const ok = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(content, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (ok) return;
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(`${LEGACY_FILE_PREFIX}${key}`, content);
  }
}

export async function idbListFiles(projectRoot: string, subDir?: string): Promise<string[]> {
  const cleanSub = subDir ? normalizeRelPath(subDir) : '';
  const rootPrefix = `${projectRoot}/`;
  const fullPrefix = cleanSub ? `${rootPrefix}${cleanSub}/` : rootPrefix;
  const set = new Set<string>();

  const db = await openWorkspaceDb();
  if (db) {
    const keys = await new Promise<string[]>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAllKeys();
        req.onsuccess = () =>
          resolve((req.result as IDBValidKey[]).filter((k): k is string => typeof k === 'string'));
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    for (const k of keys) {
      if (k.startsWith(fullPrefix)) {
        set.add(k.slice(rootPrefix.length));
      }
    }
  }

  if (typeof localStorage !== 'undefined') {
    const lsPrefix = `${LEGACY_FILE_PREFIX}${fullPrefix}`;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(lsPrefix)) {
        set.add(k.slice(`${LEGACY_FILE_PREFIX}${rootPrefix}`.length));
      }
    }
  }

  return Array.from(set).sort();
}
