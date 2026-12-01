import { useCallback, useEffect, useState } from 'react'
import { guardarResultado, mensajeGuardado } from '../lib/resultados'

const DURACION_AVISO_OK = 4000

// Envía un resultado ya confirmado sin frenar a la mesa, y avisa cómo terminó.
//   aviso: null | { tipo: 'ok' | 'error', texto, reintentar? }
export default function useEnvioResultado() {
  const [aviso, setAviso] = useState(null)

  useEffect(() => {
    if (aviso?.tipo !== 'ok') return undefined
    const reloj = setTimeout(() => setAviso(null), DURACION_AVISO_OK)
    return () => clearTimeout(reloj)
  }, [aviso])

  const enviar = useCallback(function enviarResultado(modulo, payload) {
    setAviso(null)
    return guardarResultado({ modulo, payload }).then((r) => {
      if (r.ok) setAviso({ tipo: 'ok', texto: 'Resultado guardado en la nube.' })
      // la base lo rechazó: quedó en la cola con su motivo y el encabezado ofrece "Reintentar"
      else if (r.motivo === 'rechazado') setAviso({ tipo: 'error', texto: mensajeGuardado(r) })
      // no quedó ni en la cola (por ejemplo, la sesión venció): se puede volver a intentar desde acá
      else if (!r.pendiente) setAviso({ tipo: 'error', texto: mensajeGuardado(r), reintentar: () => enviarResultado(modulo, payload) })
      // sin conexión no se avisa nada: queda en la cola y se envía solo
      return r
    })
  }, [])

  const mostrarError = useCallback((texto) => setAviso({ tipo: 'error', texto }), [])

  return { aviso, enviar, mostrarError, cerrarAviso: () => setAviso(null) }
}
