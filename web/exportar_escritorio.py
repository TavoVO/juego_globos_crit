"""Genera un archivo local para importar fichas y puntajes de Python al navegador."""
import argparse
from collections import Counter
from contextlib import closing
from datetime import datetime
import hashlib
import json
from pathlib import Path
import sqlite3


def exportar(carpeta):
    fichas = []
    registro = carpeta / "jugadores.sqlite3"
    if registro.is_file():
        with closing(sqlite3.connect(registro.resolve().as_uri() + "?mode=ro", uri=True)) as db:
            for id_, nombre, condicion in db.execute("SELECT id, nombre, condicion FROM jugadores"):
                fichas.append(dict(id=id_, nombre=nombre, diagnostico=condicion))
    historial = carpeta / "historial_puntuaciones.jsonl"
    sesiones = []
    vistos = Counter()
    if historial.is_file():
        for linea in historial.read_text(encoding="utf-8", errors="replace").splitlines():
            try:
                s = json.loads(linea)
                fecha = datetime.strptime(s["fecha"], "%d/%m/%y %H:%M").astimezone().isoformat()
                puntos, aciertos = s["puntos"], s["aciertos"]
                if any(type(n) is not int or n < 0 for n in (puntos, aciertos)):
                    continue
                categoria, velocidad = s["categoria"], s["velocidad"]
                if not isinstance(categoria, str) or not isinstance(velocidad, str):
                    continue
            except (ValueError, TypeError, KeyError):
                continue
            texto = json.dumps(s, ensure_ascii=False, sort_keys=True)
            vistos[texto] += 1
            id_ = hashlib.sha256(f"{texto}\n{vistos[texto]}".encode()).hexdigest()
            sesiones.append(dict(id="escritorio:" + id_, fecha=fecha, puntos=puntos, aciertos=aciertos,
                                 nombre=s.get("nombre") or "Sin nombre", pacienteId=s.get("jugador_id"),
                                 categoria=categoria, velocidad=velocidad))
    return dict(formato="atrapa-globos-escritorio-v1", pacientes=fichas, sesiones=sesiones)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--carpeta", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--salida", type=Path, default=Path("atrapa-globos-datos-escritorio.json"))
    args = parser.parse_args()
    datos = exportar(args.carpeta)
    with args.salida.open("x", encoding="utf-8") as archivo:
        json.dump(datos, archivo, ensure_ascii=False, indent=2)
    print(f"Archivo creado: {args.salida} ({len(datos['pacientes'])} fichas y {len(datos['sesiones'])} sesiones).")


if __name__ == "__main__":
    main()
