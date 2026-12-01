import { useEffect, useRef, useState } from 'react'
import Header from '../components/Header/Header'
import Footer from '../components/Footer/Footer'
import AreaField from '../components/AreaField/AreaField'
import ResponsableField from '../components/ResponsableField/ResponsableField'
import RondaField from '../components/RondaField/RondaField'
import { CartelResultado, DialogosMesa, SelectorSistema, TablaJueces } from '../components/Jurado/Jurado'
import { AvisoMesa, SinConfirmar } from '../components/Mesa/Mesa'
import { RankingMesa } from '../components/Ranking/Ranking'
import Timer from '../components/Timer/Timer'
import useAuth from '../hooks/useAuth'
import useMesaJurado from '../hooks/useMesaJurado'
import useFullscreen from '../hooks/useFullscreen'
import useFitToScreen from '../hooks/useFitToScreen'
import useAtajosCronometro from '../hooks/useAtajosCronometro'
import { usePublishLive, openPublicDisplay } from '../hooks/usePublicDisplay'
import { borrarBorrador, claveBorrador, guardarBorrador, leerBorrador } from '../lib/borrador'
import { etiquetaJuez } from '../lib/jurado'
import './Kata.css'
import './Kumite.css' // estilos del cronómetro (compartidos con Kumite)

// Duración inicial del cronómetro (en milisegundos); se puede editar a mano
const DURACION_DESTREZA = 60 * 1000

// Relleno vertical (arriba + abajo) del contenedor en pantalla completa
const PADDING_PANTALLA_COMPLETA = 40

function Destreza() {
  const containerRef = useRef(null)
  const { isFullscreen } = useFullscreen(containerRef)
  const { contentRef, scale } = useFitToScreen(isFullscreen, PADDING_PANTALLA_COMPLETA, true)

  // Cronómetro: el tiempo también se recupera si se recarga la página (vuelve en pausa)
  const { user } = useAuth()
  const claveReloj = claveBorrador(user?.id, 'destreza-reloj')
  const [duration, setDuration] = useState(() => leerBorrador(claveReloj)?.duracion ?? DURACION_DESTREZA)
  const [timerActive, setTimerActive] = useState(false)

  const duracionDelBorrador = timerActive ? Math.ceil(duration / 1000) * 1000 : duration
  useEffect(() => {
    if (duracionDelBorrador === DURACION_DESTREZA) borrarBorrador(claveReloj)
    else guardarBorrador(claveReloj, { duracion: duracionDelBorrador })
  }, [claveReloj, duracionDelBorrador])

  // Control de cronómetro
  const controlTimer = (accion) => {
    if (accion === 'start') {
      if (duration > 0) setTimerActive(true) // con 00:00 no hay nada que correr
    } else if (accion === 'pause') {
      setTimerActive(false)
    } else if (accion === 'reset') {
      setTimerActive(false)
      setDuration(DURACION_DESTREZA)
    }
  }

  // La lógica de la mesa es la misma en Kata, Kobudo y Destreza (ver hooks/useMesaJurado.js)
  const mesa = useMesaJurado({
    modulo: 'destreza',
    nombreModulo: 'Destreza',
    conKata: false,
    duracion: Math.round(duration),
    alLimpiar: () => controlTimer('reset'),
  })
  const cartelAbierto = mesa.showResults && mesa.sinConfirmar

  // Atajos: Espacio inicia/pausa, R reinicia (no con el cartel de resultados o una pregunta abiertos)
  const botonInicioRef = useAtajosCronometro({
    controlTimer,
    timerActive,
    habilitado: !cartelAbierto && !mesa.dialogo,
  })

  // Publica el resultado en la pantalla pública (segundo monitor)
  // Mientras se califica se muestra el cronómetro en vivo con el nombre del equipo;
  // con el cartel abierto, el resultado (con el tiempo). Sin sistema de jueces elegido no se publica nada.
  usePublishLive(
    !mesa.judgeSystem
      ? null
      : cartelAbierto
        ? {
            modulo: 'Destreza',
            competitor: mesa.competitor,
            duration: mesa.duracionCalculada ?? duration,
            finalScore: mesa.getFinalScore(),
            scores: mesa.getFilledScoresInOrder().map((item) => ({
              label: etiquetaJuez(item.judgeNumber, mesa.judgeSystem),
              score: item.score,
              included: mesa.isScoreIncluded(item.judgeId),
            })),
          }
        : { tipo: 'destreza', equipo: mesa.competitor.trim(), duration }
  )

  return (
    <>
      <Header />
      <main className="kata-container destreza-compacto" ref={containerRef} style={isFullscreen ? { overflow: 'hidden' } : undefined}>
        <button
          type="button"
          className="btn-display"
          onClick={openPublicDisplay}
          title="Abrir la pantalla pública para el segundo monitor"
        >
          🖥️ Pantalla pública
        </button>

        {/* Mientras se arma el ranking, la mesa puede verlo cuando quiera (los 8 mejores) */}
        {mesa.rankingMesa.hayRanking && (
          <button
            type="button"
            className="btn-display btn-ver-ranking"
            onClick={mesa.rankingMesa.verRanking}
            title="Ver el ranking de la ronda (los 8 mejores)"
          >
            🏆 Ranking
          </button>
        )}

        <RankingMesa mesa={mesa.rankingMesa} puedeAvanzar={mesa.puedeAvanzarDesdeRanking} />
        <DialogosMesa mesa={mesa} />

        {/* En pantalla completa el contenido se ajusta (escala) para ocupar justo el
            100% del ancho y del alto de la pantalla */}
        <div
          className="kata-content"
          style={
            isFullscreen
              ? {
                  width: `calc(100% / ${scale})`,
                  minHeight: `calc((100dvh - ${PADDING_PANTALLA_COMPLETA}px) / ${scale})`,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                  alignSelf: 'flex-start',
                }
              : undefined
          }
        >
          <div
            className="kata-content-inner"
            ref={contentRef}
            style={isFullscreen ? { flex: 1, justifyContent: 'space-evenly' } : undefined}
          >
            {mesa.errors && <div className="error-message">{mesa.errors}</div>}
            {!cartelAbierto && <AvisoMesa aviso={mesa.aviso} onCerrar={mesa.cerrarAviso} />}
            {mesa.sinConfirmar && !cartelAbierto && (
              <SinConfirmar onVer={mesa.verResultado}>
                {mesa.competitor}: {mesa.getFinalScore()}
              </SinConfirmar>
            )}

            {!mesa.judgeSystem ? (
              <SelectorSistema mesa={mesa} />
            ) : (
              <>
                <button type="button" className="btn-change-system" onClick={mesa.volver}>
                  ← Volver
                </button>

                <div className="header-section">
                  <div className="input-group">
                    <h2>Equipo</h2>
                    <input
                      type="text"
                      value={mesa.competitor}
                      onChange={(e) => mesa.setCompetitor(e.target.value)}
                      placeholder="Nombre del equipo"
                    />
                  </div>
                  <AreaField />
                  <RondaField />
                </div>

                {/* Cronómetro */}
                <div className="kumite-header destreza-cronometro">
                  <Timer
                    duration={duration}
                    setDuration={setDuration}
                    timerActive={timerActive}
                    controlTimer={controlTimer}
                  />
                </div>
                <div className="timer-buttons destreza-cronometro-botones">
                  <button
                    ref={botonInicioRef}
                    onClick={() => controlTimer(timerActive ? 'pause' : 'start')}
                    className={`btn-timer ${timerActive ? 'btn-pause' : 'btn-start'}`}
                    title={timerActive ? 'Pausar (Espacio)' : 'Iniciar (Espacio)'}
                    disabled={!timerActive && duration <= 0}
                  >
                    {timerActive ? 'PAUSAR' : 'INICIAR'}
                  </button>
                  <button
                    onClick={() => controlTimer('reset')}
                    className="btn-timer btn-reset"
                    title="Reiniciar (R)"
                  >
                    REINICIAR
                  </button>
                </div>

                <h3 className="data-entry-title">Entrada de Datos</h3>

                <ResponsableField />

                <TablaJueces mesa={mesa} />

                <button type="button" className="btn-finalize" onClick={mesa.handleFinalize}>
                  OBTENER PUNTAJE
                </button>
              </>
            )}
          </div>
        </div>

        <CartelResultado mesa={mesa} />
      </main>
      <Footer />
    </>
  )
}

export default Destreza
