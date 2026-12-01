import AutocompletarJuez from '../AutocompletarJuez/AutocompletarJuez'
import { AvisoMesa } from '../Mesa/Mesa'
import { NOTA_MAX, NOTA_MIN, etiquetaJuez } from '../../lib/jurado'
import '../Ranking/Ranking.css' // los diálogos usan la misma ventana que el ranking

// Piezas de pantalla que comparten Kata, Kobudo y Destreza. `mesa` es lo que devuelve useMesaJurado.

export function SelectorSistema({ mesa }) {
  return (
    <div className="judge-system-selector">
      <h2>Selecciona el Sistema de Jueces</h2>
      <div className="system-buttons">
        <button type="button" className="system-btn judges-3" onClick={() => mesa.elegirSistema(3)}>
          <div className="system-icon">👥</div>
          <div className="system-title">3 Jueces</div>
          <div className="system-desc">Suma directa de 3 puntajes</div>
        </button>

        <button type="button" className="system-btn judges-5" onClick={() => mesa.elegirSistema(5)}>
          <div className="system-icon">👥👥</div>
          <div className="system-title">5 Jueces</div>
          <div className="system-desc">Suma de 3 puntajes centrales</div>
        </button>
      </div>
    </div>
  )
}

export function TablaJueces({ mesa }) {
  const ids = Array.from({ length: mesa.judgeSystem }, (_, i) => `judge${i + 1}`)
  return (
    <table className="judges-table">
      <thead>
        <tr>
          {ids.map((id, i) => (
            <th key={id}>
              <span className="judge-th-label">Juez {i + 1 === mesa.judgeSystem ? 'Central' : `Nº${i + 1}`}</span>
              <AutocompletarJuez
                value={mesa.judgeNames[id]}
                onChange={(nombre) => mesa.setJudgeNames((prev) => ({ ...prev, [id]: nombre }))}
                onBuscar={mesa.buscarJueces}
                sugerencias={mesa.juecesSugeridos}
                placeholder="Nombre del juez"
                ariaLabel={`Nombre del juez ${i + 1}`}
              />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          {ids.map((id, i) => (
            <td key={id}>
              <input
                type="number"
                min={NOTA_MIN}
                max={NOTA_MAX}
                step="0.1"
                value={mesa.scores[id]}
                onChange={(e) => mesa.handleScoreChange(id, e.target.value)}
                placeholder={NOTA_MIN.toFixed(1)}
                aria-label={`Puntaje del juez ${i + 1}`}
              />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}

// El resultado calculado. Se confirma (y recién ahí se guarda) con cualquiera de los tres botones de avance.
export function CartelResultado({ mesa }) {
  if (!mesa.showResults || !mesa.sinConfirmar) return null
  return (
    <div className="results-overlay" onClick={mesa.corregir}>
      <div className="results-board" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="results-close" onClick={mesa.corregir} aria-label="Cerrar para corregir">
          &times;
        </button>
        {/* arriba, frente a la X: así no le quita alto al cartel */}
        <button type="button" className="btn-corregir-jurado" onClick={mesa.corregir}>
          ✏️ Corregir
        </button>

        <div className="system-badge">{mesa.competitor}</div>

        <div className="results-grid">
          <div className="result-card final">
            <div className="result-icon">🏆</div>
            <div className="result-label">Puntaje Final</div>
            <div className="result-value-final">{mesa.finalScoreAnimado.toFixed(2)}</div>
          </div>
        </div>

        <div className="results-detail">
          <h3>
            Detalles de Calificaciones <small className="results-guardado-ayuda">· se guarda al avanzar; hasta entonces se puede corregir</small>
          </h3>
          <div className="scores-breakdown">
            {mesa.getFilledScoresInOrder().map((item) => (
              <div key={item.judgeId} className={`score-item ${mesa.isScoreIncluded(item.judgeId) ? 'included' : 'discarded'}`}>
                <span className="score-position">{mesa.isScoreIncluded(item.judgeId) ? '✅' : '❌'}</span>
                <span className="score-value">{item.score.toFixed(1)}</span>
                <span className="judge-label">{etiquetaJuez(item.judgeNumber, mesa.judgeSystem)}</span>
              </div>
            ))}
          </div>
        </div>

        <AvisoMesa aviso={mesa.aviso} onCerrar={mesa.cerrarAviso} />

        <div className="results-actions">
          <button type="button" className="btn-categoria" onClick={mesa.finalizarCategoria}>
            Finalizar categoría
          </button>
          <button type="button" className="btn-ronda" onClick={mesa.siguienteRonda}>
            Siguiente ronda
          </button>
          <button type="button" className="btn-siguiente" onClick={mesa.siguienteCompetidor}>
            Siguiente competidor
          </button>
        </div>
      </div>
    </div>
  )
}

function Dialogo({ titulo, onCerrar, children, botones }) {
  return (
    <div className="pr-modal" onClick={onCerrar}>
      <div className="pr-modal-caja pr-tema pr-modal-chica" role="dialog" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <h2 className="pr-modal-titulo">{titulo}</h2>
        {children}
        <div className="pr-modal-acciones">{botones}</div>
      </div>
    </div>
  )
}

const boton = (texto, onClick, primario = false) => (
  <button type="button" className={`pr-btn ${primario ? 'pr-btn-primario' : ''}`} onClick={onClick}>
    {texto}
  </button>
)

// Las dos preguntas que puede hacer la mesa: nombre repetido y categoría sin cerrar
export function DialogosMesa({ mesa }) {
  const { dialogo } = mesa
  if (!dialogo) return null

  if (dialogo.tipo === 'nombre') {
    const { competidor, puntaje, empatado } = dialogo.previo
    return (
      <Dialogo
        titulo="Ese nombre ya está en esta ronda"
        onCerrar={mesa.cerrarDialogo}
        botones={
          <>
            {boton('Es otra persona', mesa.esOtraPersona)}
            {boton(empatado ? 'Corregir su último puntaje' : 'Corregir su puntaje', () => mesa.cargarComo('correccion'), !empatado)}
            {empatado && boton('Es una pasada de desempate', () => mesa.cargarComo('desempate'), true)}
          </>
        }
      >
        <p className="pr-modal-aviso">
          <strong>{competidor}</strong> tiene {puntaje.toFixed(2)}
          {empatado ? ' y está empatado' : ''}. ¿Qué es esta carga?
        </p>
      </Dialogo>
    )
  }

  const { ranking } = dialogo
  const mismoModulo = ranking.modulo === mesa.nombreModulo
  const nombres = ranking.filas.map((f) => f.competidor)
  return (
    <Dialogo
      titulo={mismoModulo ? 'Hay una categoría sin cerrar' : `Quedó sin cerrar una categoría de ${ranking.modulo}`}
      onCerrar={mesa.cerrarDialogo}
      botones={
        <>
          {boton('Cancelar', mesa.cerrarDialogo)}
          {mismoModulo ? (
            <>
              {boton('Empezar una nueva', mesa.empezarCategoriaNueva)}
              {boton('Continuar esa categoría', mesa.continuarCategoria, true)}
            </>
          ) : (
            boton(`Empezar en ${mesa.nombreModulo}`, mesa.empezarCategoriaNueva, true)
          )}
        </>
      }
    >
      <p className="pr-modal-aviso">
        {ranking.modulo} · Ronda {ranking.ronda ?? 1} · {nombres.length} {nombres.length === 1 ? 'cargado' : 'cargados'}: {nombres.slice(0, 3).join(', ')}
        {nombres.length > 3 ? '…' : ''}
      </p>
      <p className="pr-modal-texto">
        {mismoModulo ? 'Si empezás una nueva, ' : `Para terminarla, cancelá y volvé a ${ranking.modulo}. Si empezás en ${mesa.nombreModulo}, `}
        ese ranking se quita de la pantalla pública. Los resultados guardados en el Historial no se borran.
      </p>
    </Dialogo>
  )
}
