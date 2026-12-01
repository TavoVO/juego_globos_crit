"""Perfiles locales. Las condiciones solo se guardan en este registro."""
from contextlib import closing
from dataclasses import dataclass
import os
import sqlite3
from uuid import uuid4

MAX_NOMBRE = 30
MAX_CONDICION = 70


@dataclass(frozen=True)
class Jugador:
    id: str
    nombre: str
    condicion: str


class RegistroJugadores:
    def __init__(self, archivo=None):
        self.archivo = archivo
        self.perfiles = {}

    def conectar(self):
        # SQLite conserva las actualizaciones aunque dos ventanas usen el registro.
        try:
            os.close(os.open(self.archivo, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
        except FileExistsError:
            pass
        return sqlite3.connect(self.archivo)

    @staticmethod
    def preparar(conexion):
        conexion.execute("CREATE TABLE IF NOT EXISTS jugadores "
                         "(id TEXT PRIMARY KEY, nombre TEXT NOT NULL, condicion TEXT NOT NULL)")

    def listar(self):
        if self.archivo is None:
            filas = self.perfiles.values()
        elif not self.archivo.exists():
            filas = ()
        else:
            with closing(self.conectar()) as conexion, conexion:
                self.preparar(conexion)
                filas = [Jugador(*fila) for fila in conexion.execute("SELECT id, nombre, condicion FROM jugadores")]
        return sorted(filas, key=lambda jugador: (jugador.nombre.casefold(), jugador.id))

    def guardar(self, nombre, condicion, jugador_id=None):
        nombre = " ".join(nombre.split())
        condicion = " ".join(condicion.split())
        if not nombre:
            raise ValueError("Escribe un nombre o apodo para guardar.")
        if len(nombre) > MAX_NOMBRE or len(condicion) > MAX_CONDICION:
            raise ValueError("El nombre o la condición supera el límite de caracteres.")
        jugador = Jugador(jugador_id or f"J-{uuid4().hex[:10].upper()}", nombre, condicion)
        if self.archivo is None:
            if jugador_id is not None and jugador_id not in self.perfiles:
                raise ValueError("No se encontró ese jugador.")
            self.perfiles[jugador.id] = jugador
        else:
            with closing(self.conectar()) as conexion, conexion:
                self.preparar(conexion)
                if jugador_id is None:
                    conexion.execute("INSERT INTO jugadores VALUES (?, ?, ?)", (jugador.id, nombre, condicion))
                else:
                    filas = conexion.execute("UPDATE jugadores SET nombre = ?, condicion = ? WHERE id = ?",
                                             (nombre, condicion, jugador.id))
                    if not filas.rowcount:
                        raise ValueError("No se encontró ese jugador.")
        return jugador
