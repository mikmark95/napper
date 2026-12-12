import { validate } from './model.mjs';

export const backupName = 'ninna-diario.json';
const exportName = /^ninna-\d{4}-\d{2}-\d{2}(?:[ -]*\(\d+\))?\.(?:json|txt)$/i;
export const supportsFolder = typeof globalThis.showDirectoryPicker === 'function' &&
  typeof globalThis.FileSystemFileHandle?.prototype.createWritable === 'function';

export function backupTime(snapshot) {
  return Number.isSafeInteger(snapshot?.updatedAt) && snapshot.updatedAt > 0 ? snapshot.updatedAt : 0;
}

export async function newestBackup(folder) {
  let latest = null;
  let invalid = false;
  for await (const [name, handle] of folder.entries()) {
    if (handle.kind !== 'file' || name !== backupName && !exportName.test(name)) continue;
    const file = await handle.getFile();
    let data;
    try {
      data = validate(JSON.parse(await file.text()));
    } catch {
      invalid = true;
      continue;
    }
    const timestamp = backupTime(data) || file.lastModified;
    if (!latest || timestamp > latest.timestamp || timestamp === latest.timestamp && name === backupName) {
      latest = { data, timestamp };
    }
  }
  if (!latest && invalid) throw new Error('Nessuna copia valida di Ninna in questa cartella.');
  return latest;
}

export async function writeBackup(folder, data) {
  const handle = await folder.getFileHandle(backupName, { create: true });
  const stream = await handle.createWritable({ mode: 'exclusive' });
  try {
    await stream.write(JSON.stringify(data, null, 2));
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

// IndexedDB stores only the browser's folder permission handle.
export async function folderPreference(handle) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('ninna-folder-permission', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('permission');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('permission', handle ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('permission');
      const request = handle ? store.put(handle, 'folder') : store.get('folder');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}
