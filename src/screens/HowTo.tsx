// Instrucciones básicas de ambas modalidades.
import { useState } from 'react'
import { Card, Header } from '../ui'
import type { Screen } from '../App'

type Mode = 'clasico' | 'bingo'

export default function HowTo({ go }: { go: (s: Screen) => void }) {
  const [mode, setMode] = useState<Mode>('clasico')
  const tab = (m: Mode, label: string) => (
    <button
      onClick={() => setMode(m)}
      className={`flex-1 rounded-lg py-2 font-semibold ${mode === m ? 'bg-emerald-500 text-black' : 'bg-neutral-800 text-neutral-300'}`}
    >
      {label}
    </button>
  )

  return (
    <>
      <Header title="Cómo jugar" onBack={() => go({ name: 'home' })} />

      <Card>
        <h2 className="font-semibold">Antes de empezar</h2>
        <ul className="list-disc pl-5 text-neutral-300 flex flex-col gap-1">
          <li>Crea un mazo en <b>Mis mazos</b>: importa una playlist tuya o genera canciones con filtros.</li>
          <li>Revisa los años del mazo (botón <b>Corregir años con MusicBrainz</b>).</li>
          <li>Abre Spotify en el parlante o TV y luego <b>cierra Spotify en tu celular</b>, para que el título no aparezca en la pantalla bloqueada ni en el reloj.</li>
        </ul>
      </Card>

      <div className="flex gap-2">
        {tab('clasico', '🎵 Clásico')}
        {tab('bingo', '🎱 Bingo')}
      </div>

      {mode === 'clasico' ? (
        <>
          <Card>
            <h2 className="font-semibold">Idea</h2>
            <p className="text-neutral-300">
              Cada jugador arma su línea de tiempo (en papel) ordenando canciones por año. Gana quien primero junta las cartas acordadas.
            </p>
          </Card>
          <Card>
            <h2 className="font-semibold">El turno</h2>
            <ol className="list-decimal pl-5 text-neutral-300 flex flex-col gap-1">
              <li>Al comenzar, cada jugador recibe un año inicial al azar.</li>
              <li>Suena una canción (máx. 2 minutos, se puede pausar).</li>
              <li>El jugador de turno dice dónde va en su línea: antes, después o entre dos años.</li>
              <li>Opcional: dice título y autor para ganar una ficha.</li>
              <li>Se revela la carta: si la ubicó bien, la agrega a su línea.</li>
            </ol>
          </Card>
          <Card className="border border-violet-600">
            <h2 className="font-semibold text-violet-300">🎤 Hitster de título y autor</h2>
            <p className="text-neutral-300">
              Antes de revelar, otros jugadores pueden apostar una ficha a que saben título y autor. Primero responde el jugador de turno (+1 ficha si acierta); luego, en orden, los demás. Quien acierta gana 1 ficha; quien falla pierde la suya. Se puede retirar la apuesta (desmarcar) antes de revelar.
            </p>
          </Card>
          <Card className="border border-sky-600">
            <h2 className="font-semibold text-sky-300">📅 Hitster de línea de tiempo</h2>
            <p className="text-neutral-300">
              Si crees que el jugador de turno ubicó mal la canción, apuesta una ficha e indica dónde va. Todos los que apuestan pierden su ficha; si alguno acierta, se queda con la carta.
            </p>
          </Card>
          <Card>
            <p className="text-sm text-neutral-400">
              ¿Te equivocaste al marcar? Usa <b>Deshacer</b> para volver una pantalla atrás. Las canciones que nunca han sonado tienen más probabilidad de salir.
            </p>
          </Card>
        </>
      ) : (
        <>
          <Card>
            <h2 className="font-semibold">Idea</h2>
            <p className="text-neutral-300">
              Estilo Kahoot: un computador conectado a la TV es el anfitrión y pone la música; cada jugador o equipo responde desde su celular. Gana quien complete primero una línea en su cartón de 5×5.
            </p>
          </Card>
          <Card>
            <h2 className="font-semibold">Preparación</h2>
            <ol className="list-decimal pl-5 text-neutral-300 flex flex-col gap-1">
              <li>En el computador: <b>Bingo</b>, elige mazo, tiempo de respuesta y desde qué segundo suena la canción.</li>
              <li>Los jugadores escanean el QR o entran con el código de 4 letras.</li>
            </ol>
          </Card>
          <Card>
            <h2 className="font-semibold">Cada ronda</h2>
            <ol className="list-decimal pl-5 text-neutral-300 flex flex-col gap-1">
              <li>La ruleta elige un color; cada color es una pregunta (década, año aproximado, duración, título, artista…).</li>
              <li>Suena la canción y todos responden en su celular antes de que acabe el tiempo (lo escrito se envía solo al final).</li>
              <li>La TV muestra las respuestas; el anfitrión revela y corrige.</li>
              <li>Quien acierta tacha una casilla de ese color (duración al segundo exacto: ¡dos!). Puede cambiarla hasta el siguiente giro.</li>
              <li>Se gira de nuevo cuando todos marcaron. Si varios hacen línea a la vez, ganan todos.</li>
            </ol>
          </Card>
          <Card>
            <p className="text-sm text-neutral-400">Los jugadores no necesitan Spotify: solo el anfitrión.</p>
          </Card>
        </>
      )}
    </>
  )
}
