# HisterApp — Requerimientos (borrador v1)

App personal (PWA) para jugar Hitster en una misma mesa usando **mis propias
playlists**, sin cartas físicas. Uso privado.

## 1. Modalidad de juego

- **Un solo dispositivo** (iPhone del anfitrión) al centro de la mesa. Los
  demás jugadores no usan la app.
- **Línea de tiempo en papel**: cada jugador anota en un papelito el año de
  cada carta que gana y la ordena en su fila sobre la mesa.
- La app hace de **DJ, revelador y marcador**. No valida posiciones: la mesa
  decide si el jugador acertó.
- Se mantienen las reglas originales de Hitster (10 cartas para ganar,
  fichas, "¡Hitster!" para robar).

## 2. Flujo de una partida

1. **Configurar partida**
   - Escribir los nombres de los jugadores (sin perfiles guardados).
   - Elegir el mazo (playlist) con que se juega.
   - Elegir el modo de fichas: **reales** (la app no las muestra) o **en la app**.
   - Cartas para ganar: 10 por defecto, configurable.
2. **Carta inicial**: la app reparte una canción a cada jugador y muestra el
   año, el artista y el título para que la anote como su primera carta.
3. **Turno**
   - La app indica de quién es el turno (rotación automática).
   - Suena una canción y la pantalla **no muestra ningún dato** de ella.
   - **Límite de 2 minutos de música sonando**, con cuenta regresiva visible.
     Se puede pausar y reanudar; la pausa congela el reloj.
   - Botón **Revelar**: muestra año, artista, título y portada.
   - La app pregunta **"¿Quién se queda con la carta?"**: jugador del turno /
     otro jugador (Hitster) / nadie.
   - (Modo fichas en la app) "¿Adivinó artista y título?" → +1 ficha.
4. **Fin**: cuando alguien llega a la meta de cartas, la app anuncia al
   ganador y muestra un resumen.

## 3. Marcador

- Siempre visible: por jugador, cartas ganadas (y fichas si están en la app).
- Cada carta registra **cómo se ganó**: acierto en su turno o robada con
  Hitster (y a quién se le robó).
- Resumen final: aciertos propios, cartas robadas, canciones que nadie acertó.

### Fichas en la app (opcional)
- Se ganan adivinando artista y título.
- Se gastan con botones **Saltar canción** y **¡Hitster!**, indicando quién
  la gasta. La app bloquea la acción si esa persona no tiene fichas.
- Fichas iniciales configurables (por defecto 2, como el original).

## 4. Mazos (playlists)

- Crear un mazo **buscando canciones** en Spotify y agregándolas.
- Crear un mazo **importando una playlist de Spotify** y luego filtrarla.
- Editar el **año** de cada canción: el catálogo suele traer el año de un
  remaster o recopilatorio y no el del lanzamiento original. Es clave para
  el juego.
- Los mazos quedan **guardados** para próximas partidas, con historial
  (fechas en que se jugó cada uno).

### Selección de canciones (priorizar las nuevas)
- Dentro de una partida, **ninguna canción se repite**.
- Entre partidas, la app recuerda cuántas veces sonó cada canción y sortea
  con pesos:

  | Veces que ha sonado | Peso |
  |---|---|
  | Nunca | 4 |
  | 1 vez | 2 |
  | 2 o más | 1 |

- Pesos configurables. Opción para reiniciar el contador de un mazo.

## 5. Requisitos técnicos

- **PWA** instalable en la pantalla de inicio del iPhone.
- **Sin backend**: todo se guarda en el dispositivo (IndexedDB): mazos,
  historial, contador de reproducciones y la partida en curso (para no perder
  el progreso si se cierra la app).
- **Exportar e importar** mazos como respaldo (archivo JSON), ya que los
  datos viven solo en el teléfono.
- **Spotify**: cuenta Premium del anfitrión. Login con OAuth (PKCE, sin
  servidor). Requiere registrar una app en Spotify for Developers en modo
  desarrollo (uso privado, pocos usuarios).

### Reproducción en iPhone — DECIDIDO: opción b)
La música suena en un **parlante, TV o computador con Spotify Connect**; el
iPhone solo controla. Nota: un parlante Bluetooth conectado al iPhone NO
sirve (el que reproduce sigue siendo el iPhone). Si es una TV, cuidar que la
pantalla no muestre el título (apagar pantalla o usar modo ambiente).
La app debe permitir elegir el dispositivo de salida al iniciar la partida.

**Hallazgo de la prueba (6/12/2026):** con la app de Spotify instalada en el
iPhone, el título aparece en la pantalla de bloqueo y en el Apple Watch
("En reproducción"), aunque suene en Alexa. Medidas:
- La app mantiene la pantalla encendida durante la partida (Wake Lock API).
- Checklist antes de jugar: **cerrar la app de Spotify en el iPhone**.
  Verificado: con Spotify cerrado el título ya no aparece ni en la pantalla
  de bloqueo ni en el Apple Watch.

Análisis original:
El reproductor web de Spotify (Web Playback SDK) **no funciona en iPhone**.
La alternativa es que la app **controle Spotify Connect** (play, pausa,
saltar) en un dispositivo donde Spotify esté abierto:

- **a) La app de Spotify en el mismo iPhone.** Lo más simple, pero el
  título de la canción puede aparecer en la Dynamic Island o en la pantalla
  de bloqueo y arruinar la ronda.
- **b) Un parlante, TV o computador con Spotify (Connect).** El título no
  aparece en el teléfono que está en la mesa, aunque podría verse en la
  pantalla de la TV o el computador.

A validar con una prueba técnica temprana antes de construir el resto.

## 6. Fuera del MVP (ideas futuras)

- Línea de tiempo virtual (la app valida la posición).
- Link de solo lectura para ver el marcador en otros teléfonos.
- Multijugador con un teléfono por jugador.
- Generar cartas imprimibles con QR.
- Marca de dificultad por canción.

## 7. Preguntas abiertas

- ¿Desde qué punto suena la canción: el inicio o un punto configurable
  (ej. el coro)?
- ¿Qué pasa al llegar a los 2 minutos: la música se detiene y se revela
  automáticamente, o solo se detiene?
