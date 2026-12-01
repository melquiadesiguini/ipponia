import { useEffect } from 'react'

// Con `activo`, el navegador pide confirmación antes de cerrar o recargar la pestaña
export default function useAvisoAlSalir(activo) {
  useEffect(() => {
    if (!activo) return undefined
    const avisar = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [activo])
}
