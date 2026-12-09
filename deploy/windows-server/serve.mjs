import { watch } from 'node:fs';
import { access, unlink } from 'node:fs/promises';
const stopFile = new URL('./run/cloud.stop', import.meta.url);
try { await unlink(stopFile); } catch (error) { if (error.code !== 'ENOENT') throw error; }
await import('./app/server/server.mjs');
let stopping = false;
const watcher = watch(new URL('./run/', import.meta.url), { persistent: false }, async (_event, filename) => {
  if (filename !== 'cloud.stop' || stopping) return;
  try { await access(stopFile); } catch { return; }
  stopping = true;
  watcher.close();
  await unlink(stopFile);
  process.emit('SIGTERM');
});
