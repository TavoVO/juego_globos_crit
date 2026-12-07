import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Genera los archivos listos para abrir desde el ZIP de código de GitHub.
const raiz = new URL('../', import.meta.url);
const paquete = JSON.parse(readFileSync(new URL('package.json', raiz)));
const version = paquete.dependencies['@mediapipe/tasks-vision'];
const cdn = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/wasm/`;
const modelo = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const archivos = [
  ['vision/hand_landmarker.task', modelo],
  ['vision/wasm/vision_wasm_internal.wasm', cdn + 'vision_wasm_internal.wasm'],
  ['vision/wasm/vision_wasm_nosimd_internal.wasm', cdn + 'vision_wasm_nosimd_internal.wasm'],
];
const recursos = archivos.map(([ruta, url]) => ({
  ruta, url, sha256: createHash('sha256').update(readFileSync(new URL('dist/' + ruta, raiz))).digest('hex'),
}));
const script = `
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

base = Path("dist")
recursos = json.loads(input())
excluidos = {r["ruta"] for r in recursos}

def escribir(z, nombre, datos):
    info = ZipInfo(nombre, (2020, 1, 1, 0, 0, 0))
    z.writestr(info, datos, compress_type=ZIP_DEFLATED, compresslevel=7)

with ZipFile("web/paquete-github.zip", "w") as paquete:
    escribir(paquete, "recursos-remotos.json", json.dumps(recursos, indent=2))
    for archivo in sorted(base.rglob("*")):
        if archivo.is_file():
            ruta = archivo.relative_to(base).as_posix()
            if ruta not in excluidos:
                escribir(paquete, ruta, archivo.read_bytes())
`;
const candidatos = process.platform === 'win32' ? [['py', '-3'], ['python']] : [['python3'], ['python']];
let creado = false;
for (const [cmd, ...args] of candidatos) {
  const resultado = spawnSync(cmd, [...args, '-c', script], {
    cwd: raiz, input: JSON.stringify(recursos) + '\n', stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (resultado.error?.code === 'ENOENT') continue;
  if (resultado.error || resultado.status !== 0) process.exit(1);
  creado = true;
  break;
}
if (!creado) {
  throw new Error('Se requiere Python 3 para crear el ZIP del repositorio.');
}
