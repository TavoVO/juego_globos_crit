# Atrapa globos – visión por computadora para el CRIT

## Versión para navegador

En la edición web, usa **Pacientes** para crear una ficha con un ID manual, nombre y diagnóstico opcional. Después, en **Preparar partida**, ajusta el gesto, la categoría, la cantidad, la velocidad, la meta, la posición del globero, el fondo y el audio. Puedes probar con ratón o teclado en **Modo práctica**. Las prácticas no se guardan como sesiones de paciente.

### Iniciar el juego

- **Para jugar desde VS Code:** en GitHub selecciona **Code → Download ZIP** y extrae todos los archivos. Abre la carpeta extraída en VS Code, entra a **04_juego_globos.py** y pulsa **▶ Ejecutar archivo de Python**. Solo necesitas Python 3 y una cámara. La primera vez se descargan los archivos del detector de manos. Cuando abra el navegador, concede permiso a la cámara y deja abierta la terminal de VS Code mientras juegas.
- **Desde una terminal:** ejecuta `python 04_juego_globos.py`. También puedes abrir **Iniciar-Atrapa-Globos.bat** en Windows. Si el navegador tarda en abrir, entra a **http://localhost:5173/** después de que aparezca esa dirección en la terminal.
- **Desde el código:** con Node.js 22.12 o superior, ejecuta `npm ci` y `npm run dev` desde esta carpeta. Abre **http://localhost:5173/**. Para preparar archivos estáticos, usa `npm run build`. Para abrir esa compilación, puedes ejecutar `python iniciar_web.py`.
- **En otro alojamiento:** sirve el contenido de `dist/` por HTTPS. El juego necesita permiso de cámara. Después de la primera descarga, el juego puede abrirse en localhost sin conexión. Para las instrucciones habladas, activa una voz local en español en el sistema.

### Métricas e historial

- **Reacción:** segundos desde que aparece el pedido en pantalla hasta que se entrega el globo. Incluye las entregas correctas e incorrectas, excluye las pausas y se reinicia con cada pedido. El promedio usa todas las entregas registradas.
- **Avance:** parte de la meta de tiempo o de aciertos que se completó. **Efectividad:** aciertos divididos entre el total de entregas. Una sesión sin entregas muestra la efectividad y el promedio como datos sin medición.
- En **Historial**, filtra por paciente para ver sus sesiones, abre **Detalle** para consultar las entregas y elige **Exportar paciente a CSV** para abrir el archivo en Excel. Si Excel muestra todo en una columna, usa **Datos → Desde texto/CSV** con UTF-8 y coma como separador.
- Las fichas, diagnósticos y sesiones quedan en el almacenamiento de ese navegador. Usa el mismo navegador, perfil y URL para consultarlos. Exporta los registros que necesites conservar antes de borrar los datos del navegador. Usa fichas ficticias en las demostraciones.
- Para traer los datos de la versión de escritorio, cierra el juego de Python y ejecuta `python web/exportar_escritorio.py`. En la edición web, abre **Historial → Importar del juego de escritorio** y elige `atrapa-globos-datos-escritorio.json`. Los registros anteriores conservan sus IDs, puntos y aciertos. Las métricas que la edición anterior no registró quedan vacías.

Pruebas de la edición web: `npm test`. Si cambias la interfaz o el código web, ejecuta `npm run paquete:github` y guarda también los cambios a `web/paquete-github.zip` para actualizar la edición de **Download ZIP**.

## Versión original en Python

Proyecto con **OpenCV** (cámara e imágenes) y **MediaPipe** (detección de manos y cuerpo) que avanza por pasos hasta llegar a un juego de rehabilitación: atrapar globos y llevárselos al globero.

**[Guía para presentar el proyecto (PDF)](output/pdf/guia-atrapa-globos.pdf)**. Explica por qué se eligió MediaPipe, cómo se reconoce la pinza y cómo mostrar las cuatro demos en clase desde Windows. Los números de línea y los umbrales de sus ejemplos corresponden a una versión anterior del juego. Las opciones actuales se describen abajo.

| Archivo | Qué hace |
|---|---|
| `01_camara_texto.py` | Abre la cámara y despliega texto (título, fecha, FPS). |
| `02_dedo_mano.py` | Detecta el dedo índice y permite **pintar en el aire**; cuenta dedos levantados; elegir color con el dedo. |
| `03_piernas.py` | Detecta las piernas, mide el ángulo de rodillas y cuenta **levantamientos de rodilla** pidiendo DERECHA/IZQUIERDA. |
| `04_juego_globos.py` | Abre el juego actualizado en el navegador. Con `--escritorio` inicia la edición original. |
| `graficos.py` | Gráficos del juego (globos con sombreado 3D, globero, burbuja, menú, tipografía con acentos). |
| `utilidades.py` | Funciones compartidas (cámara, modelos, dibujo). |

---

## 1. Instalación

**Windows (PowerShell)**. Abre la carpeta del proyecto en VS Code y ejecuta esto en su terminal:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

**macOS**. Desde la carpeta que contiene `juego_globos_crit`:

```bash
cd juego_globos_crit
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

La primera vez que se corre un script con MediaPipe se descarga el modelo (~5-10 MB) a la carpeta `modelos/`. Se necesita internet solo esa vez.

## 2. Demostración para clase

En la terminal **PowerShell** de VS Code, desde la carpeta del proyecto y con las dependencias instaladas, ejecuta un comando a la vez. Cierra la ventana con **Q** entre demos.

| Qué mostrar | Comando en Windows |
|---|---|
| OpenCV abre la cámara y pone texto sobre el video. | `.\.venv\Scripts\python.exe .\01_camara_texto.py` |
| MediaPipe sigue el índice para dibujar en el aire. | `.\.venv\Scripts\python.exe .\02_dedo_mano.py` |
| MediaPipe Pose sigue las piernas. Levanta la rodilla que pida el programa para ver el contador. | `.\.venv\Scripts\python.exe .\03_piernas.py` |
| Propuesta para el CRIT. Pose sigue las muñecas y MediaPipe Hands reconoce la pinza. Elige colores, formas o letras y luego cuántas opciones quieres usar. | `.\.venv\Scripts\python.exe .\04_juego_globos.py --control cuerpo` |

Para explicar el código del juego, abre [`04_juego_globos.py`](04_juego_globos.py). Ahí se importan `cv2` y `mediapipe as mp`, y se crean los detectores `mp.tasks.vision.HandLandmarker` y, en modo cuerpo, `mp.tasks.vision.PoseLandmarker`.

Para abrir la edición de escritorio, ejecuta `python 04_juego_globos.py --escritorio` en la terminal de VS Code. El archivo usa automáticamente el entorno `.venv` del proyecto si ya está instalado. Si es la primera vez, concede acceso a la cámara.

```bash
python 01_camara_texto.py
python 02_dedo_mano.py
python 03_piernas.py
python 04_juego_globos.py --escritorio     # abre el menú clásico
python 04_juego_globos.py --control cuerpo # mueve con las muñecas; exige pinza de la mano correspondiente
python 04_juego_globos.py --tiempo 60 --globos 4
python 04_juego_globos.py --sin-sonido
```

Teclas del juego: **1/2/3** elige primero la categoría y después la cantidad · **P/ESPACIO** pausa o continúa durante la partida · **T** termina y muestra resultados · **M** menú · **R** reinicia con la misma configuración · **F** pantalla completa · **H** muestra u oculta el contorno de la mano · **Esc** regresa al menú desde el selector de cantidad · **Q** cierra el juego.

**Agarrar y soltar:** abre el pulgar y el índice, coloca el índice sobre un globo y junta las dos yemas. Mantén la pinza cerrada para transportarlo al globero; abre los dedos para soltarlo. Solo se sostiene un globo a la vez, con la misma mano que lo agarró. Cada agarre requiere abrir y cerrar los dedos de nuevo; dejar el dedo encima ya no atrapa globos. El cursor se pone verde al detectar la pinza. La opción antigua `--dwell` se acepta por compatibilidad, pero ya no modifica el agarre.

El juego detecta el cierre cuando la distancia entre las yemas es menor al 39 % del tamaño estimado de la palma. Al llegar al 55 % se considera abierta. Si los dedos se abren en un solo fotograma mientras llevas el globo, el juego espera a confirmar la apertura antes de soltarlo. Para agarrar, comprueba el cursor y la punta del índice.

Durante la partida y la cuenta regresiva aparecen los botones **Pausar/Continuar** y **Terminar**. Puedes hacer clic con el ratón o mantener el cursor de la mano sobre ellos durante 1.2 segundos. La pausa congela el tiempo, los globos y los efectos; **Terminar** muestra los resultados obtenidos hasta ese momento, incluso si estás en pausa.

El juego tiene menú (se elige con el dedo), cuenta regresiva, temporizador, rachas, confeti, sonidos de macOS y pantalla final con estrellas. La cámara se ve a color (efecto espejo) y el contorno de la mano se dibuja encima para saber dónde está el dedo.

**Opciones del menú**

- Elige **Colores**, **Formas** o **Letras** y enseguida selecciona **1, 2 o 3**. Cada tarjeta muestra qué opciones incluye. Por ejemplo, **2 letras** usa **A y B**, y **3 letras** añade la **C**. Puedes elegir con el dedo, con el ratón o con las teclas **1/2/3**. Al seleccionar la cantidad empieza la cuenta regresiva.
- El juego muestra un globo por opción elegida. Si usas `--globos`, el número indicado fija el total en pantalla y, si hace falta, repite opciones. **Jugar otra vez** conserva la categoría y la cantidad. Para cambiarlas, vuelve al menú.
- **Velocidad:** Lenta, Normal o Rápida. Solo cambia qué tan rápido flotan los globos. El tiempo de la partida se mantiene.
- **Vista Cámara:** el video ocupa la pantalla. **Vista Fondo:** el juego se ve en un parque ilustrado, con la cámara a color en un recuadro con borde marcado. El seguimiento de la mano funciona en las dos vistas.
- **Jugadores:** en el menú, entra a **Jugadores → Nuevo jugador** y escribe un nombre o apodo. La condición es opcional y el juego genera un ID único al guardar la ficha. Pulsa **Usar jugador** para vincularle las siguientes partidas. Desde su ficha puedes elegir **Ver sus partidas** o **Editar ficha**. El ID se conserva tras editar el nombre o la condición.
- **Nombre:** si quieres jugar sin ficha, escribe un nombre directamente en el menú y pulsa **Enter**. Cambiar el nombre en ese campo quita la selección del perfil. Si lo dejas vacío, el resultado dice **Sin nombre**.
- **Ver historial:** consulta todas las puntuaciones desde el menú o la pantalla final. El juego guarda los resultados al agotarse el tiempo o al pulsar **Terminar** tras empezar. Los resultados de versiones anteriores siguen apareciendo en el historial general.
- **Archivos locales:** el registro de fichas se guarda en `jugadores.sqlite3` y las puntuaciones en `historial_puntuaciones.jsonl`, junto a `04_juego_globos.py`. Ambos quedan fuera de GitHub. Para conservar el registro y las partidas al cambiar de carpeta, cierra el juego y copia los dos archivos a la nueva carpeta.

---

## 3. Prompts sugeridos para la tarea

**Prompt 1 (OpenCV):**
> Escribe un programa en Python que use la librería OpenCV para abrir la cámara de mi computadora, mostrar el video en una ventana y desplegar un texto encima de la imagen. Que se cierre con la tecla Q. Explica cómo instalar lo necesario.

**Prompt 2 (corregir errores):**
> Corrí tu código en Python y me salió este error: `<pegar el error completo>`. Uso `<Windows o macOS>` con Python `<versión>`. ¿Qué significa y cómo lo resuelvo paso a paso?

**Prompt 3 (MediaPipe manos):**
> Usando OpenCV y MediaPipe en Python, haz un programa que detecte la punta del dedo índice con la cámara y que al moverlo dibuje una línea en la pantalla, como si pintara en el aire. Usa la API nueva de MediaPipe Tasks (HandLandmarker).

**Prompt 4 (piernas):**
> Con MediaPipe Pose (PoseLandmarker) detecta las piernas, calcula el ángulo de la rodilla y cuenta cuántas veces levanto cada rodilla.

**Prompt 5 (juego):**
> Crea un juego con OpenCV y MediaPipe donde aparezcan globos flotando. El jugador los atrapa juntando el pulgar y el índice y los lleva a la mano de un globero. El globero pide un color, forma o letra específica. Agrega un modo que use MediaPipe Pose para mover el cursor con la muñeca.

## 4. Errores comunes y cómo resolverlos

| Error | Causa | Solución |
|---|---|---|
| `ModuleNotFoundError: No module named 'cv2'` | No está instalado OpenCV | `pip install opencv-python` (el paquete se llama distinto al import). |
| `ModuleNotFoundError: No module named 'mediapipe'` | No instalado o versión de Python sin soporte | `pip install mediapipe`. Si no encuentra versión, usar Python 3.10–3.12. |
| `AttributeError: module 'mediapipe' has no attribute 'solutions'` | Las versiones nuevas de MediaPipe quitaron la API vieja `mp.solutions` que muchas IAs todavía generan | Usar la API **Tasks** (`HandLandmarker`, `PoseLandmarker`), como en este proyecto. |
| La ventana sale negra / `No se pudo abrir la cámara` | macOS no le dio permiso a la Terminal o VS Code | Ajustes del Sistema → Privacidad y seguridad → Cámara → activar Terminal/VS Code y reiniciarlo. |
| `CERTIFICATE_VERIFY_FAILED` al descargar el modelo | Python de python.org en Mac sin certificados | Correr `/Applications/Python 3.x/Install Certificates.command` o `pip install certifi`. |
| Texto con `??` en lugar de acentos | `cv2.putText` no soporta acentos ni ñ | Escribir sin acentos o usar la librería Pillow para el texto. |
| `ValueError ... timestamp must be monotonically increasing` | En modo VIDEO MediaPipe exige tiempos crecientes | Usar un contador de milisegundos que siempre aumente (`MarcaTiempo` en `utilidades.py`). |
| Detecta izquierda/derecha al revés | La imagen se voltea en espejo con `cv2.flip` | Intercambiar las etiquetas (ver `03_piernas.py`). |

---

## 5. MediaPipe, Pose y OpenPose

| Tecnología | Qué detecta | Uso en el proyecto |
|---|---|---|
| [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Python) | 21 puntos por mano, entre ellos las yemas. | Dibujo con el índice y agarre con pinza. |
| [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Python) | 33 puntos por persona, entre ellos muñecas, caderas y rodillas. | Se configura para seguir a una persona. Mueve el cursor con las muñecas y permite contar levantamientos de rodilla en la demo de piernas. |
| [OpenPose](https://github.com/CMU-Perceptual-Computing-Lab/openpose) | Puntos de cuerpo, manos, cara y pies de varias personas. | Es otra biblioteca de estimación de pose. El prototipo usa MediaPipe. |

La estimación de pose localiza partes del cuerpo para seguir cómo cambian de posición. MediaPipe es el conjunto de herramientas que aporta tanto el detector de pose como el de manos. En el juego, el primero indica dónde está la muñeca y el segundo distingue cuándo se juntan los dedos.

---

## 6. Revisión rápida: aplicaciones de visión por computadora en rehabilitación

- **Rehabilitación física / motora:** juegos con Kinect o cámara (exergames) para rango de movimiento de hombro, alcance, equilibrio y marcha; medición automática de ángulos articulares y conteo de repeticiones; terapia en casa supervisada a distancia (p. ej. plataformas como Kaia Health o Exer, que usan la cámara del celular).
- **Parálisis cerebral:** juegos de alcance y agarre adaptados con mayor tolerancia (no exigen pinza fina), control con la cabeza o el tronco, terapia de espejo en pantalla y medición objetiva del progreso sesión a sesión.
- **Síndrome de Down:** actividades para tono muscular, coordinación y equilibrio combinadas con aprendizaje de colores, números y letras; refuerzo visual y auditivo inmediato que mantiene la motivación.
- **Autismo (TEA):** reconocimiento de emociones con detección facial, juegos de imitación de movimientos (el niño imita a un avatar), rutinas visuales predecibles y entornos de baja estimulación que se pueden ajustar.
- **Adultos mayores / neurológico (EVC):** ejercicios de miembro superior, prevención de caídas y estimulación cognitiva combinada con movimiento.

Ideas clave que se repiten: **retroalimentación inmediata**, **dificultad ajustable**, **medición del progreso** y **motivación por juego**.

---

## 7. Propuesta para el CRIT: "El globero"

**Objetivo del prototipo:** combinar **movimiento físico** (alcance del brazo, coordinación ojo-mano y pinza) con una **tarea cognitiva** (identificar colores, formas o letras y seguir un pedido). El movimiento de piernas se demuestra por separado.

**Dinámica:** aparecen globos flotando. El globero pide uno ("Dame un globo ROJO" / "...con TRIÁNGULO" / "...con la letra M"). El niño lo atrapa juntando pulgar e índice sobre el globo y lo lleva hasta la mano del globero manteniendo la pinza cerrada.

**Opciones para una demostración adaptable:**

- *Adaptación motora:* la cantidad de globos se ajusta con `--globos`. El agarre actual requiere pinza con pulgar e índice; en `--control cuerpo` se mueve con la muñeca y se exige la pinza de esa mano. El terapeuta puede pausar o terminar la actividad en cualquier momento.
- *Reconocimiento visual:* se puede elegir una categoría y recibir una señal visual cuando la entrega es correcta.
- *Seguimiento de instrucciones:* la burbuja muestra un solo pedido a la vez y lo recuerda si se entrega otro globo.
- *Piernas:* `03_piernas.py` (marcha con indicación DERECHA/IZQUIERDA) se puede convertir en un nivel donde se "patea" o se sube la rodilla para reventar globos.

**Lo que registra el juego:** puntos, globos correctos, precisión. **Siguientes pasos:** guardar cada sesión en un CSV (fecha, paciente, aciertos, tiempo de reacción) para que el terapeuta vea la evolución; agregar sonido y voz para pacientes que aún no leen; un nivel de números (contar globos) y uno de secuencias (primero rojo, luego azul).

## Ilustración del parque

El [fondo del parque](recursos/parque.jpg) se generó con ImageGen integrado. Este fue el prompt utilizado.

> Ilustración panorámica 16:9 para el fondo del juego infantil Atrapa Globos. Un parque de barrio en una mañana soleada, con césped abierto, un camino suave de grava clara, cielo azul verdoso, árboles redondos en los extremos y una banca discreta a la derecha. Estilo de cuento infantil 2D con formas redondeadas, colores naturales suaves y sombreado sutil, alegre y tranquilo. Mantén el centro y la mitad izquierda amplios y despejados, con el horizonte y los detalles cerca del tercio inferior, para que los globos, las letras y el menú se distingan. Composición de fondo a pantalla completa y sin recuadros. Sin personas, globos, texto, botones, logotipos ni marcas de agua.
