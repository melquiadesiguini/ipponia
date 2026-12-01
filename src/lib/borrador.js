// Borradores: lo que la mesa está cargando y todavía no confirmó se guarda en este dispositivo,
// así no se pierde al recargar la página o al pasar por otro módulo.
// Cada usuario tiene los suyos, y uno de más de 12 horas se considera olvidado.

const PREFIJO = 'tm-borrador'
const VIGENCIA_MS = 12 * 60 * 60 * 1000

export const claveBorrador = (usuarioId, nombre) => `${PREFIJO}:${usuarioId ?? 'local'}:${nombre}`

// Almacenamiento del navegador, tolerante a que no esté disponible (modo privado, pruebas en Node)
function almacenLocal() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // sin acceso al almacenamiento
  }
  return null
}

export function leerBorrador(clave, almacen = almacenLocal(), ahora = Date.now()) {
  try {
    const guardado = JSON.parse(almacen?.getItem(clave) ?? 'null')
    return guardado && ahora - guardado.t <= VIGENCIA_MS ? guardado.datos : null
  } catch {
    return null
  }
}

export function guardarBorrador(clave, datos, almacen = almacenLocal(), ahora = Date.now()) {
  try {
    almacen?.setItem(clave, JSON.stringify({ t: ahora, datos }))
  } catch {
    // sin almacenamiento disponible: el borrador vive solo mientras la página siga abierta
  }
}

export function borrarBorrador(clave, almacen = almacenLocal()) {
  try {
    almacen?.removeItem(clave)
  } catch {
    // nada que borrar
  }
}
