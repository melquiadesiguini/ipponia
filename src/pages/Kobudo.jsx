import { useRef } from 'react'
import Header from '../components/Header/Header'
import Footer from '../components/Footer/Footer'
import AreaField from '../components/AreaField/AreaField'
import ResponsableField from '../components/ResponsableField/ResponsableField'
import RondaField from '../components/RondaField/RondaField'
import { CartelResultado, DialogosMesa, SelectorSistema, TablaJueces } from '../components/Jurado/Jurado'
import { AvisoMesa, SinConfirmar } from '../components/Mesa/Mesa'
import { RankingMesa } from '../components/Ranking/Ranking'
import useMesaJurado from '../hooks/useMesaJurado'
import useFullscreen from '../hooks/useFullscreen'
import useFitToScreen from '../hooks/useFitToScreen'
import { usePublishResult, openPublicDisplay } from '../hooks/usePublicDisplay'
import { etiquetaJuez } from '../lib/jurado'
import './Kata.css'

function Kobudo() {
  const containerRef = useRef(null)
  const { isFullscreen } = useFullscreen(containerRef)
  const { contentRef, scale } = useFitToScreen(isFullscreen)
  // La lógica de la mesa es la misma en Kata, Kobudo y Destreza (ver hooks/useMesaJurado.js)
  const mesa = useMesaJurado({ modulo: 'kobudo', nombreModulo: 'Kobudo', conKata: true })

  // Publica el resultado en la pantalla pública (segundo monitor) mientras el cartel está abierto
  usePublishResult(mesa.showResults && mesa.sinConfirmar, () => ({
    modulo: 'Kobudo',
    competitor: mesa.competitor,
    finalScore: mesa.getFinalScore(),
    scores: mesa.getFilledScoresInOrder().map((item) => ({
      label: etiquetaJuez(item.judgeNumber, mesa.judgeSystem),
      score: item.score,
      included: mesa.isScoreIncluded(item.judgeId),
    })),
  }))

  return (
    <>
      <Header />
      <main className="kata-container" ref={containerRef}>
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

        <div
          className="kata-content"
          ref={contentRef}
          style={isFullscreen ? { transform: `scale(${scale})`, transformOrigin: 'top center' } : undefined}
        >
          {mesa.errors && <div className="error-message">{mesa.errors}</div>}
          {!mesa.showResults && <AvisoMesa aviso={mesa.aviso} onCerrar={mesa.cerrarAviso} />}
          {mesa.sinConfirmar && !mesa.showResults && (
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
                  <h2>Competidor</h2>
                  <input
                    type="text"
                    value={mesa.competitor}
                    onChange={(e) => mesa.setCompetitor(e.target.value)}
                    placeholder="Nombre del competidor"
                  />
                </div>
                <div className="input-group">
                  <h2>Kobudo</h2>
                  <input
                    type="text"
                    value={mesa.kata}
                    onChange={(e) => mesa.setKata(e.target.value)}
                    placeholder="Nombre del kobudo"
                  />
                </div>
                <AreaField />
                <RondaField />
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

        <CartelResultado mesa={mesa} />
      </main>
      <Footer />
    </>
  )
}

export default Kobudo
