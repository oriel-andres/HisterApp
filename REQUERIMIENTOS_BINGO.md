# Modo Bingo — Requerimientos (borrador v1)

Segundo modo de juego de la app, inspirado en la mecánica de "Hitster Bingo".
Comparte con el modo Clásico los mazos, el login de Spotify, el parlante de
salida y el sorteo que prioriza canciones nuevas.

## 1. Dispositivos (estilo Kahoot)

| Dispositivo | Rol |
|---|---|
| **Notebook (anfitrión + pantalla)** | Inicia sesión en Spotify, crea la sala y controla la partida. Se conecta a la TV por HDMI o con duplicación de pantalla; eso es independiente de la app. |
| **Parlante / TV con Spotify Connect** | Reproduce la música (igual que el modo Clásico). |
| **Celular de cada jugador o equipo** | Entra con link o QR + código de sala. No necesita Spotify ni cuenta. Ve su tablero, responde y marca casillas. |

- Juegan **siempre todos** en cada ronda.
- Jugadores o equipos: de 2 a ~10 (el original permite hasta 6 equipos).
- El celular del jugador **nunca recibe los datos de la canción antes de
  revelar** (se evita hacer trampa).

## 2. Tablero

- **5×5 = 25 casillas**, 5 casillas de cada uno de los 5 colores, repartidas al
  azar. Cada jugador o equipo recibe un tablero distinto.
- Gana el primero en completar **5 en línea**: fila, columna o diagonal de
  esquina a esquina.

## 3. Categorías

| Color | Lado A (fácil) | Lado B (difícil) |
|---|---|---|
| 🟢 Verde | **Duración ±30 s** | Título de la canción |
| 🟣 Morado | Década | Década |
| 🔵 Azul | Año ±2 | Artista o grupo |
| 🩷 Rosa | Antes o después del 2000 (el 2000 cuenta como "después") | Año exacto |
| 🟡 Amarillo | Año ±4 | Año ±3 |

El lado (A o B) se elige al crear la sala.

### Cómo se responde en el celular

| Categoría | Control | Se corrige como |
|---|---|---|
| Duración ±30 s | Dos selectores **min : seg** (ej. `3 : 20`), con los segundos de 5 en 5 | Se convierte a segundos; acierta si la diferencia con la duración real es ≤ 30 s. Ej.: la canción dura 3:20 (200 s), así que vale cualquier respuesta entre 2:50 y 3:50. |
| Década | Botones: 50s, 60s, 70s, 80s, 90s, 2000s, 2010s, 2020s | Exacta |
| Antes o después del 2000 | Dos botones | Exacta |
| Año ±2 / ±3 / ±4 / exacto | Campo numérico de 4 dígitos | Diferencia absoluta ≤ margen |
| Título / artista | Texto libre | Comparación flexible (sin tildes, mayúsculas ni "feat.", "- Remastered", etc.). Si no coincide exacto, el anfitrión puede **aceptar o rechazar** cada respuesta dudosa. |

La duración se muestra al revelar en formato `m:ss` y en segundos.
La duración se obtiene de Spotify y el año del mazo (incluye las correcciones
hechas en el editor).

## 4. Flujo de una partida

1. **Anfitrión crea la sala**: elige mazo, lado A/B, tiempo de respuesta (25 s
   por defecto) y parlante. La pantalla muestra **código de sala + QR**.
2. **Jugadores entran** desde su celular, escriben su nombre o el de su equipo
   y reciben su tablero. La pantalla muestra quién se ha unido.
3. **Ronda**
   1. El anfitrión toca **Girar**: animación de "bola" que cae en un color al
      azar. La categoría se muestra en la TV y en todos los celulares.
   2. Suena la canción (siempre desde el inicio) y corre el reloj.
   3. Cada jugador envía su respuesta. La TV muestra quiénes ya respondieron
      (sin mostrar la respuesta).
   4. Al terminar el tiempo (o cuando todos respondieron, o el anfitrión toca
      **Revelar**) se cierra la ronda y la música se detiene.
   5. **Revelación** en la TV: portada, título, artista, año, década y
      duración. Cada celular indica si acertó o no.
   6. Quien acertó **elige qué casilla de ese color tacha** en su tablero
      (decisión estratégica). Si ya no le quedan casillas libres de ese
      color, no marca.
4. Al completarse un 5 en línea, la TV anuncia al ganador y resalta la línea.
5. Opción de **deshacer** la última ronda (como en el modo Clásico) por si el
   anfitrión aceptó o rechazó mal una respuesta.

## 5. Arquitectura

- **Misma app y mismo dominio** (GitHub Pages), con un nuevo modo en el
  inicio: Clásico / Bingo.
  - `/#/bingo/host`: anfitrión + pantalla de TV (notebook, requiere Spotify).
  - `/#/bingo/jugar?sala=XXXX`: jugador (sin login de Spotify).
- **Supabase** (Postgres + Realtime) como servidor de la sala:
  - El **anfitrión es la fuente de verdad**: conoce la canción, corrige las
    respuestas y publica el resultado solo al revelar.
  - Los jugadores solo envían respuestas y la casilla que marcan.
  - Esquema en Postgres estándar (sin depender de funciones exclusivas de
    Supabase en el modelo de datos).
- Datos que se guardan: código de sala, nombres de jugadores, tableros,
  respuestas y resultados. Sin correos ni datos personales. Las salas se
  pueden borrar al terminar o después de 24 h.

### Modelo de datos (borrador, a confirmar antes de crear)
- `bingo_rooms`: id, code, side (A/B), status, round_no, current_round
  (categoría, fase, fin del reloj; y datos de la canción **solo al revelar**),
  created_at
- `bingo_players`: id, room_id, name, board (25 casillas: color, marcada),
  token (secreto del jugador), joined_at
- `bingo_answers`: id, room_id, round_no, player_id, value, correct,
  created_at

## 6. Pendiente de confirmar
- ✅ Proyecto de Supabase creado: **HisterApp** (ref `tiuozkquhlzznuqedcrt`,
  región São Paulo `sa-east-1`, plan gratuito, costo $0/mes).
- Instalar `@supabase/supabase-js` y el plugin de QR (`qrcode` o similar).
- ¿Se permite jugar con un solo dispositivo (sin celulares) como respaldo?
