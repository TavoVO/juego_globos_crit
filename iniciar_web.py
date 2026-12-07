"""Sirve la compilación del juego en esta computadora y abre el navegador."""
import argparse
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import threading
from urllib.request import urlopen
import webbrowser
from zipfile import BadZipFile, ZipFile


URL = "http://localhost:5173/"


class ArchivosDelJuego(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".wasm": "application/wasm",
        ".task": "application/octet-stream",
    }

    def list_directory(self, path):
        self.send_error(404)
        return None

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            # El navegador puede cerrar una descarga al salir de la pestaña.
            pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def descargar_recurso(recurso, destino):
    destino.parent.mkdir(parents=True, exist_ok=True)
    archivo = destino.name
    print(f"Descargando {archivo} para la cámara…", flush=True)
    digest = sha256()
    with urlopen(recurso["url"], timeout=45) as respuesta, destino.open("wb") as salida:
        for bloque in iter(lambda: respuesta.read(128 * 1024), b""):
            salida.write(bloque)
            digest.update(bloque)
    if digest.hexdigest() != recurso["sha256"]:
        raise ValueError(f"La descarga de {archivo} no pasó la comprobación de integridad.")


def preparar_directorio(raiz):
    dist = raiz / "dist"
    if (dist / "index.html").is_file():
        return dist

    paquete = raiz / "web" / "paquete-github.zip"
    if not paquete.is_file():
        raise FileNotFoundError("Vuelve a descargar el ZIP completo del repositorio o ejecuta npm ci y npm run build.")

    version = sha256(paquete.read_bytes()).hexdigest()[:20]
    cache = raiz / ".atrapa-web-cache"
    preparado = cache / version
    if (preparado / "index.html").is_file():
        return preparado

    cache.mkdir(exist_ok=True)
    print("Preparando Atrapa Globos. La primera vez se necesita internet.", flush=True)
    with TemporaryDirectory(prefix="descarga-", dir=cache) as temporal:
        origen = Path(temporal) / "juego"
        with ZipFile(paquete) as zip_juego:
            recursos = json.loads(zip_juego.read("recursos-remotos.json"))
            zip_juego.extractall(origen)
        (origen / "recursos-remotos.json").unlink()
        for recurso in recursos:
            descargar_recurso(recurso, origen / recurso["ruta"])
        try:
            origen.rename(preparado)
        except OSError:
            if not (preparado / "index.html").is_file():
                raise
    return preparado


def main(*, epilog=None):
    parser = argparse.ArgumentParser(description=__doc__, epilog=epilog)
    parser.add_argument("--sin-abrir", action="store_true", help="no abrir el navegador automáticamente")
    opciones = parser.parse_args()
    try:
        directorio = preparar_directorio(Path(__file__).resolve().parent)
    except (OSError, ValueError, BadZipFile) as error:
        print(f"No se pudo preparar Atrapa Globos. {error}", file=sys.stderr)
        return 1
    try:
        servidor = ThreadingHTTPServer(("127.0.0.1", 5173), partial(ArchivosDelJuego, directory=directorio))
    except OSError:
        print(f"No pude abrir el puerto del juego. Si ya está abierto visita {URL} o cierra el servidor que lo usa.", file=sys.stderr)
        return 1
    with servidor:
        print(f"Atrapa Globos: {URL}\nPresiona Ctrl+C para cerrar el juego.", flush=True)
        if not opciones.sin_abrir:
            threading.Thread(target=webbrowser.open, args=(URL,), daemon=True).start()
        try:
            servidor.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
