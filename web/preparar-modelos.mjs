import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const url = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const expected = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
const dir = new URL('./public/vision/', import.meta.url);
const model = new URL('hand_landmarker.task', dir);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const readIfPresent = path => readFile(path).catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});

await mkdir(dir, { recursive: true });
await cp(new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url),
  new URL('wasm/', dir), { recursive: true });
const cached = await readIfPresent(model);
if (!cached || hash(cached) !== expected) {
  let bytes = await readIfPresent(new URL('../modelos/hand_landmarker.task', import.meta.url));
  if (!bytes || hash(bytes) !== expected) {
    const response = await fetch(url, { signal: AbortSignal.timeout(45_000) });
    if (!response.ok) throw new Error(`No se pudo descargar el modelo de manos (HTTP ${response.status}).`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (hash(bytes) !== expected) throw new Error('El modelo de manos descargado no coincide con la versión del juego.');
  await writeFile(model, bytes);
}
