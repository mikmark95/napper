import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupName, newestBackup, writeBackup } from '../site/folder.mjs';

const diary = updatedAt => ({ version: 1, active: 'bebe', profiles: [{ id: 'bebe', name: 'Bebè' }], events: [], updatedAt });

function folder(files = {}) {
  const handles = new Map(Object.entries(files).map(([name, [content, lastModified]]) => [name, {
    kind: 'file',
    async getFile() { return { lastModified, text: async () => content }; },
  }]));
  return {
    entries: () => handles.entries(),
    async getFileHandle(name) {
      return {
        async createWritable() {
          let draft;
          return {
            async write(content) { draft = content; },
            async close() {
              handles.set(name, { kind: 'file', getFile: async () => ({ text: async () => draft, lastModified: 1 }) });
            },
          };
        },
      };
    },
  };
}

test('la cartella recupera la copia Ninna più recente e ignora file estranei o danneggiati', async () => {
  const latest = diary(300);
  const target = folder({
    [backupName]: [JSON.stringify(diary(100)), 1000],
    'ninna-2026-12-12 (1).json': [JSON.stringify(latest), 200],
    'ninna-2026-12-12.txt': ['{', 900],
    'estraneo.json': [JSON.stringify(diary(700)), 700],
  });
  assert.deepEqual(await newestBackup(target), { data: latest, timestamp: 300 });
});

test('la copia automatica aggiorna lo stesso file e si può recuperare da una nuova sessione', async () => {
  const target = folder();
  assert.equal(await newestBackup(target), null);
  await writeBackup(target, diary(100));
  await writeBackup(target, diary(200));
  assert.deepEqual([...target.entries()].map(([name]) => name), [backupName]);
  assert.deepEqual(await newestBackup(target), { data: diary(200), timestamp: 200 });
});

test('un backup corrotto non viene trattato come una cartella vuota', async () => {
  await assert.rejects(newestBackup(folder({ [backupName]: ['{', 100] })), /Nessuna copia valida/);
});
