"""Pantallas del registro de jugadores dentro del juego."""
import math
import sqlite3
from textwrap import wrap

import graficos as G
import utilidades as U
from jugadores import MAX_CONDICION, MAX_NOMBRE


class PantallaJugadores:
    FILAS = 6
    CAMPOS = ("nombre", "condicion")

    def __init__(self, w, h, escala, registro):
        self.centro = w // 2
        self.S = escala
        self.x = self.centro - self.px(500)
        self.y = h // 2 - self.px(300)
        self.registro = registro
        self.vista = "lista"
        self.perfiles = []
        self.pagina = 0
        self.error = ""
        self.seleccion = None

    def px(self, valor):
        return int(valor * self.S)

    def rect(self, x, y, w, h):
        return self.x + self.px(x), self.y + self.px(y), self.px(w), self.px(h)

    def abrir(self):
        self.vista = "lista"
        self.pagina = 0
        self.error = ""
        self.seleccion = None
        try:
            self.perfiles = self.registro.listar()
        except (OSError, sqlite3.Error):
            self.perfiles = []
            self.error = "No se pudo abrir el registro guardado."

    def paginas(self):
        return max(1, math.ceil(len(self.perfiles) / self.FILAS))

    def jugadores_visibles(self):
        inicio = self.pagina * self.FILAS
        return self.perfiles[inicio:inicio + self.FILAS]

    def fila(self, indice):
        return self.rect(42, 145 + indice * 56, 916, 47)

    def campo(self, indice):
        return self.rect(70, 187 + indice * 115, 860, 54)

    def botones(self):
        if self.vista == "formulario":
            return {
                "cancelar_perfil": self.rect(42, 517, 170, 52),
                "guardar_perfil": self.rect(738, 517, 220, 52),
            }
        if self.vista == "ficha":
            return {
                "lista_jugadores": self.rect(42, 517, 170, 52),
                "editar_perfil": self.rect(230, 517, 185, 52),
                "partidas_perfil": self.rect(523, 517, 202, 52),
                "usar_perfil": self.rect(738, 517, 220, 52),
            }
        botones = {jugador.id: self.fila(i) for i, jugador in enumerate(self.jugadores_visibles())}
        botones.update(salir_jugadores=self.rect(42, 517, 204, 52),
                       nuevo_perfil=self.rect(720, 34, 238, 49))
        if self.pagina > 0:
            botones["perfiles_anteriores"] = self.rect(605, 517, 165, 52)
        if self.pagina + 1 < self.paginas():
            botones["perfiles_siguientes"] = self.rect(793, 517, 165, 52)
        return botones

    def activar(self, clave):
        if clave in ("nuevo_perfil", "editar_perfil"):
            self.editando = self.seleccion if clave == "editar_perfil" else None
            self.borrador = {campo: getattr(self.editando, campo, "") for campo in self.CAMPOS}
            self.foco = 0
            self.vista = "formulario"
        elif clave == "cancelar_perfil":
            self.vista = "ficha" if self.editando else "lista"
        elif clave == "lista_jugadores":
            self.vista = "lista"
        elif clave == "perfiles_anteriores":
            self.pagina -= 1
        elif clave == "perfiles_siguientes":
            self.pagina += 1
        elif clave == "guardar_perfil":
            return self.guardar()
        else:
            self.seleccion = next(jugador for jugador in self.jugadores_visibles() if jugador.id == clave)
            self.vista = "ficha"
        self.error = ""
        return None

    def guardar(self):
        try:
            jugador = self.registro.guardar(**self.borrador, jugador_id=self.editando.id if self.editando else None)
        except ValueError as exc:
            self.error = str(exc)
            return None
        except (OSError, sqlite3.Error):
            self.error = "No se pudo guardar. Vuelve a intentarlo."
            return None
        perfiles = {perfil.id: perfil for perfil in self.perfiles}
        perfiles[jugador.id] = jugador
        self.perfiles = sorted(perfiles.values(), key=lambda perfil: (perfil.nombre.casefold(), perfil.id))
        self.pagina = self.perfiles.index(jugador) // self.FILAS
        self.seleccion = jugador
        self.vista = "ficha"
        self.error = ""
        return jugador

    def enfocar(self, x, y):
        if self.vista == "formulario":
            for indice in range(len(self.CAMPOS)):
                izq, arriba, w, h = self.campo(indice)
                if izq <= x < izq + w and arriba <= y < arriba + h:
                    self.foco = indice
                    return True
        return False

    def escribir(self, tecla):
        if self.vista == "formulario":
            if tecla in (10, 13):
                return "guardar_perfil"
            if tecla == 27:
                return "cancelar_perfil"
            if tecla == 9:
                self.foco = (self.foco + 1) % len(self.CAMPOS)
            else:
                campo = self.CAMPOS[self.foco]
                limite = MAX_NOMBRE if self.foco == 0 else MAX_CONDICION
                self.borrador[campo] = U.editar_texto(self.borrador[campo], tecla, limite, " -'.,/()+")
        elif tecla == 27:
            return "lista_jugadores" if self.vista == "ficha" else "salir_jugadores"
        return None

    def texto(self, img, mensaje, x, y, tam, color=(255, 255, 255), ancho=None):
        tam = self.px(tam)
        if ancho:
            mensaje = G.texto_recortado(mensaje, tam, self.px(ancho))
        G.pegar_izq(img, G.sprite_texto(mensaje, tam, color), self.x + self.px(x), self.y + self.px(y))

    def dibujar(self, img, dibujar_boton, dibujar_progreso):
        panel = G.sprite_panel(self.px(1000), self.px(600), (21, 32, 55), 255, self.px(24), (176, 202, 235), 3)
        G.pegar(img, panel, self.x, self.y)
        claro = (172, 223, 248)
        etiquetas = {
            "salir_jugadores": "Volver al menú", "nuevo_perfil": "Nuevo jugador",
            "perfiles_anteriores": "Anterior", "perfiles_siguientes": "Siguiente",
            "lista_jugadores": "Volver", "editar_perfil": "Editar ficha", "partidas_perfil": "Ver sus partidas",
            "usar_perfil": "Usar jugador", "cancelar_perfil": "Cancelar", "guardar_perfil": "Guardar ficha",
        }
        botones = self.botones()
        if self.vista == "lista":
            self.texto(img, "Jugadores", 42, 59, 42)
            self.texto(img, "Nombre", 60, 120, 20, claro)
            self.texto(img, "ID", 690, 120, 20, claro)
            if not self.perfiles and not self.error:
                self.texto(img, "Todavía no hay jugadores registrados.", 60, 215, 27)
            for i, jugador in enumerate(self.jugadores_visibles()):
                rect = botones[jugador.id]
                x, y, w, h = rect
                G.pegar(img, G.sprite_panel(w, h, (38, 62, 105), 255, self.px(9)), x, y)
                self.texto(img, jugador.nombre, 60, 169 + i * 56, 24, ancho=595)
                self.texto(img, jugador.id, 690, 169 + i * 56, 22, claro)
                dibujar_progreso(img, jugador.id, rect)
            self.texto(img, f"Página {self.pagina + 1} de {self.paginas()}", 278, 544, 20, claro)
        elif self.vista == "ficha":
            jugador = self.seleccion
            self.texto(img, "Ficha del jugador", 42, 59, 42)
            self.texto(img, "Nombre", 70, 150, 21, claro)
            self.texto(img, jugador.nombre, 70, 189, 32, ancho=860)
            self.texto(img, "ID", 70, 258, 21, claro)
            self.texto(img, jugador.id, 70, 296, 28)
            self.texto(img, "Condición", 70, 367, 21, claro)
            for i, linea in enumerate(wrap(jugador.condicion or "Sin especificar", width=35)):
                self.texto(img, linea, 70, 405 + i * 30, 23)
        else:
            titulo = "Editar ficha" if self.editando else "Nuevo jugador"
            self.texto(img, titulo, 42, 59, 42)
            if self.editando:
                self.texto(img, self.editando.id, 70, 113, 22, claro)
            for i, etiqueta in enumerate(("Nombre o apodo", "Condición (opcional)")):
                self.texto(img, etiqueta, 70, 162 + i * 115, 23, claro)
                x, y, w, h = self.campo(i)
                activo = self.foco == i
                borde = (158, 238, 243) if activo else (119, 151, 190)
                G.pegar(img, G.sprite_panel(w, h, (30, 48, 76), 255, self.px(10), borde, 2), x, y)
                valor = self.borrador[self.CAMPOS[i]]
                # Muestra el final al escribir si el texto no cabe en el campo.
                if activo:
                    while valor and G.texto_recortado(valor + "|", self.px(23), self.px(830)) != valor + "|":
                        valor = valor[1:]
                    valor += "|"
                self.texto(img, valor, 85, 214 + i * 115, 23, ancho=830)
            self.texto(img, "Tab cambia de campo / Enter guarda", 70, 403, 20, claro)
        if self.error:
            self.texto(img, self.error, 70, 470, 23, G.DORADO, ancho=860)
        for clave, rect in botones.items():
            if clave in etiquetas:
                color = (14, 112, 119) if clave in ("nuevo_perfil", "usar_perfil", "guardar_perfil") else (38, 62, 105)
                dibujar_boton(img, clave, rect, etiquetas[clave], color)
