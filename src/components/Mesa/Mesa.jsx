import './Mesa.css'

// Piezas que comparten las mesas (Kumite, Kata, Kobudo y Destreza)

// Aviso de cómo terminó el guardado. `aviso`: lo que devuelve useEnvioResultado.
export function AvisoMesa({ aviso, onCerrar }) {
  if (!aviso) return null
  return (
    <div className={`mesa-aviso mesa-aviso-${aviso.tipo}`} role="status">
      <span>
        {aviso.tipo === 'ok' ? '✅ ' : '⚠️ '}
        {aviso.texto}
      </span>
      {aviso.reintentar && (
        <button type="button" onClick={aviso.reintentar}>
          Reintentar
        </button>
      )}
      <button type="button" className="mesa-aviso-cerrar" onClick={onCerrar} aria-label="Cerrar aviso">
        &times;
      </button>
    </div>
  )
}

// Franja visible mientras hay un resultado que todavía no se confirmó (y por lo tanto no está en el Historial)
export function SinConfirmar({ children, onVer, textoVer = 'Ver resultado' }) {
  return (
    <div className="mesa-sin-confirmar" role="status">
      <span>
        <strong>Resultado sin confirmar</strong>
        {children ? <> · {children}</> : null}
      </span>
      <button type="button" onClick={onVer}>
        {textoVer}
      </button>
    </div>
  )
}
