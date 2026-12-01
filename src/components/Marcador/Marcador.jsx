import useCountUp from '../../hooks/useCountUp'

function Marcador({
  titulo,
  tipo,
  puntos,
  total,
  onModificar,
  faltas,
  onFalta,
  nombre,
  onNombreChange,
  color,
  salida,
  onSalida,
  faltasHeredadas,
  bloqueado = false, // el combate ya está guardado: no se puede tocar nada
  sumarBloqueado = false, // el combate ya está definido: solo se puede restar
  faltaBloqueada = () => false,
  salidaBloqueada = () => false,
}) {
  const totalAnimado = useCountUp(total)
  const porQueNoSuma = 'Ya hay ganador: para corregir, restá o desmarcá'

  const celdaDeFalta = (fila, col) => {
    const marcada = faltas[fila].includes(col)
    const heredada = marcada && faltasHeredadas?.[fila].includes(col)
    const trabada = bloqueado || faltaBloqueada(fila, col)
    return (
      <td
        key={col}
        className={`falta-celda ${marcada ? 'falta-marcada' : ''} ${trabada ? 'falta-bloqueada' : ''}`}
        onClick={trabada ? undefined : () => onFalta(tipo, fila, col)}
        title={heredada ? 'Viene del tiempo normal: no suma puntos' : trabada && !bloqueado ? porQueNoSuma : undefined}
        aria-disabled={trabada || undefined}
      />
    )
  }

  const tecnicas = [
    { nombre: 'IPPON', puntos: 'ippon', valor: 1 },
    { nombre: 'NIBON', puntos: 'nibon', valor: 2 },
    { nombre: 'SANBON', puntos: 'sanbon', valor: 3 },
  ]

  // Salidas del combate: el rival de quien la recibe queda como ganador
  const salidas = [
    { motivo: 'SHIKAKU', detalle: 'expulsado' },
    { motivo: 'KIKEN', detalle: 'renuncia' },
    { motivo: 'ORDEN MÉDICA', detalle: 'no continúa' },
  ]

  const columnasFaltas = ['ADV', 'KEIK', 'H-CH', 'HANS']
  const filasFaltas = [
    { nombre: 'CHUKOKU', clave: 'chukoku' },
    { nombre: 'MUBOBI', clave: 'mubobi' },
  ]

  const columnasJogai = ['J1', 'J2', 'J3', 'J4']

  const colorClass = color === 'blue' ? 'marcador-blue' : 'marcador-red'
  const buttonColorClass =
    color === 'blue'
      ? 'btn-marcador-blue'
      : 'btn-marcador-red'

  return (
    <div className={`marcador ${colorClass}`}>
      <div className={`marcador-titulo ${colorClass}`}>
        {titulo}
      </div>

      <div className="marcador-nombre">
        <input
          type="text"
          value={nombre}
          onChange={(e) => onNombreChange(tipo, e.target.value)}
          placeholder="Nombre del competidor"
          disabled={bloqueado}
        />
      </div>

      <div className="marcador-tecnicas">
        {tecnicas.map((tecnica) => (
          <div key={tecnica.puntos} className="tecnica-row">
            <span className="tecnica-nombre">
              {tecnica.nombre} ({tecnica.valor}p)
            </span>
            <div className="tecnica-controls">
              <button
                onClick={() => onModificar(tipo, tecnica.puntos, -1)}
                className={`btn-control ${buttonColorClass}`}
                disabled={bloqueado}
              >
                -
              </button>
              <span className="tecnica-valor">
                {puntos[tecnica.puntos]}
              </span>
              <button
                onClick={() => onModificar(tipo, tecnica.puntos, 1)}
                className={`btn-control ${buttonColorClass}`}
                disabled={bloqueado || sumarBloqueado}
                title={sumarBloqueado && !bloqueado ? porQueNoSuma : undefined}
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className={`marcador-faltas ${colorClass}`}>
        <table className="faltas-table">
          <thead>
            <tr>
              <th>FALTAS</th>
              {columnasFaltas.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filasFaltas.map((fila) => (
              <tr key={fila.clave}>
                <td className="falta-nombre">{fila.nombre}</td>
                {columnasFaltas.map((col) => celdaDeFalta(fila.clave, col))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={`marcador-jogai ${colorClass}`}>
        <table className="faltas-table">
          <thead>
            <tr>
              <th>FALTAS</th>
              {columnasJogai.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="falta-nombre">JOGAI</td>
              {columnasJogai.map((col) => celdaDeFalta('jogai', col))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className={`marcador-total ${colorClass}`}>
        <span className="total-label">Puntaje Total</span>
        <span className="total-numero">{Math.round(totalAnimado)}</span>
      </div>

      <div className={`marcador-salidas ${colorClass}`}>
        {salidas.map(({ motivo, detalle }) => (
          <button
            key={motivo}
            type="button"
            className={`btn-salida ${salida === motivo ? 'btn-salida-activa' : ''}`}
            onClick={() => onSalida(tipo, motivo)}
            disabled={bloqueado || salidaBloqueada(motivo)}
            aria-pressed={salida === motivo}
            title={`${motivo} (${detalle}): gana el otro competidor`}
          >
            <span className="btn-salida-motivo">{motivo}</span>
            <span className="btn-salida-detalle">({detalle})</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default Marcador;