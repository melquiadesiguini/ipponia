// Ranking de la pantalla pública y de la mesa (Kata, Kobudo y Destreza): los mejores puntajes de la ronda.
//
// Cada vez que se calcula un resultado, el panel de control lo anota acá (en el navegador, bajo la clave
// 'tm-ranking'); la pantalla pública, que es otra ventana del mismo navegador, se entera por el evento
// 'storage' y lo muestra entre competidores.
//
// Reglas:
//   * Es un ranking por ronda: el primer puntaje de otra ronda (u otro módulo) empieza uno nuevo. Las rondas no
//     acumulan. El área no separa rankings: corregirla a mitad de categoría no borra la lista.
//   * Si un competidor puntúa de nuevo, la mesa dice qué es: una corrección (vale el puntaje nuevo, en lugar del
//     último que tenía) o una pasada de desempate. Sin indicarlo: si está empatado es desempate, y si no, corrección.
//   * Dos nombres son el mismo competidor aunque cambien mayúsculas, espacios o acentos (la ñ sí cuenta). La mesa
//     confirma antes de unirlos (ver `buscarEnRanking`).
//   * Desempate con el sistema de 5 jueces (a igual puntaje final): gana quien tenga el MENOR puntaje más alto;
//     si también empatan, quien tenga el MAYOR puntaje más alto. Con 3 jueces no hay criterio de desempate.
//     El criterio vale solo si TODOS los que tienen ese puntaje se puntuaron con 5 jueces: si en la categoría se
//     cambió de sistema y alguno se puntuó con 3, no hay con qué compararlo y quedan todos empatados.
//   * Si siguen empatados, comparten puesto (1.º, 2.º, 2.º, 4.º) y quedan marcados: deben volver a pasar.
//     Cuando un competidor EMPATADO puntúa de nuevo, ese puntaje es de desempate: no reemplaza al original, se
//     guarda aparte y solo ordena a los empatados entre sí (con los mismos criterios de arriba). Mientras algún
//     empatado no haya vuelto a pasar, el empate sigue. Si vuelven a empatar, pasan otra vez.
//     Entre empatados se lista primero a quien puntuó antes.
//   * Se muestran los 8 primeros puestos (si hay empate en el 8.º, entran todos los empatados).
//   * "Siguiente ronda" muestra el ranking de la ronda y no avanza si hay un empate entre los 8 mejores
//     (ver `empatesDeRonda`). "Finalizar categoría" muestra el podio (3 primeros) y, si hay empate en el podio,
//     no cierra la categoría hasta resolverlo (ver `resultadoDeCategoria`).
//   * El ranking se borra al cerrar la categoría (termina la entrega de premios) o con "Quitar ranking".
//   * Un ranking de más de 12 horas se considera olvidado (alguien no cerró la categoría) y no se muestra.

export const MAX_PUESTOS = 8
export const PUESTOS_PODIO = 3
const CLAVE = 'tm-ranking'
const VIGENCIA_MS = 12 * 60 * 60 * 1000

const redondear = (n) => Math.round(Number(n) * 100) / 100
const numeroOnull = (n) => (n == null || n === '' || !Number.isFinite(Number(n)) ? null : redondear(n))
// "  José   PÉREZ " -> "jose perez". Saca los acentos pero respeta la ñ (Peña y Pena son dos apellidos)
export const claveDeNombre = (texto) =>
  String(texto ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/(?!(?<=n)\u0303)[\u0300-\u036f]/g, '')
    .normalize('NFC')

// Almacenamiento del navegador, tolerante a que no esté disponible (modo privado, pruebas en Node)
function almacenLocal() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // sin acceso al almacenamiento
  }
  return null
}

const conCincoJueces = (r) => r.sistema === 5 && r.menor != null && r.mayor != null

// Parte una lista ya ordenada en bloques de iguales: `iguales(a, b)` dice si dos seguidos van juntos
function bloquesDeIguales(ordenados, iguales) {
  const bloques = []
  for (const f of ordenados) {
    const ultimo = bloques[bloques.length - 1]
    if (ultimo && iguales(ultimo[0], f)) ultimo.push(f)
    else bloques.push([f])
  }
  return bloques
}

// Ordena (de mejor a peor) y agrupa en bloques de empatados. `de(f)` es el puntaje que se compara de cada uno:
// el original, o el de una pasada de desempate. Entre empatados va primero quien puntuó antes.
// El criterio se decide mirando a todos los del mismo puntaje juntos, no de a pares: comparando de a dos,
// con sistemas de jueces mezclados el orden terminaba dependiendo del orden en que se habían cargado.
function bloquesPorPuntaje(filas, de) {
  const porPuntaje = [...filas].sort((a, b) => de(b).puntaje - de(a).puntaje || a.en - b.en)
  return bloquesDeIguales(porPuntaje, (a, b) => de(a).puntaje === de(b).puntaje).flatMap((grupo) => {
    if (!grupo.every((f) => conCincoJueces(de(f)))) return [grupo]
    // primero el menor puntaje más alto, después el mayor puntaje más alto
    const orden = [...grupo].sort((a, b) => de(b).menor - de(a).menor || de(b).mayor - de(a).mayor || a.en - b.en)
    return bloquesDeIguales(orden, (a, b) => de(a).menor === de(b).menor && de(a).mayor === de(b).mayor)
  })
}

// Resuelve un bloque de empatados con sus puntajes de desempate: la vuelta k solo cuenta si TODOS pasaron
function resolverDesempate(bloque, k) {
  if (bloque.length <= 1) return [bloque]
  if (!bloque.every((f) => (f.desempates?.length ?? 0) > k)) return [bloque]
  return bloquesPorPuntaje(bloque, (f) => f.desempates[k]).flatMap((sub) => resolverDesempate(sub, k + 1))
}

// Todos los competidores en bloques de puesto: un bloque de más de uno es un empate sin resolver
export function agruparPuestos(filas = []) {
  return bloquesPorPuntaje(filas, (f) => f).flatMap((bloque) => resolverDesempate(bloque, 0))
}

// Para los competidores con el MISMO puntaje final y 5 jueces, qué puntaje los distinguió:
//   { tipo: 'menor' | 'mayor', valor } por competidor. Primero cuenta el menor puntaje; el mayor, solo entre los
//   que tienen el mismo menor. Si todo es igual (siguen empatados) no hay nada que mostrar.
export function criteriosDeDesempate(filas = []) {
  const criterios = new Map(filas.map((f) => [f.id, []]))
  const porPuntaje = new Map()
  for (const f of filas) porPuntaje.set(f.puntaje, [...(porPuntaje.get(f.puntaje) ?? []), f])
  for (const grupo of porPuntaje.values()) {
    if (grupo.length < 2 || !grupo.every(conCincoJueces)) continue
    if (new Set(grupo.map((f) => f.menor)).size > 1) grupo.forEach((f) => criterios.get(f.id).push({ tipo: 'menor', valor: f.menor }))
    const porMenor = new Map()
    for (const f of grupo) porMenor.set(f.menor, [...(porMenor.get(f.menor) ?? []), f])
    for (const sub of porMenor.values()) {
      if (sub.length > 1 && new Set(sub.map((f) => f.mayor)).size > 1) sub.forEach((f) => criterios.get(f.id).push({ tipo: 'mayor', valor: f.mayor }))
    }
  }
  return criterios
}

// Los de los primeros `max` puestos, ordenados, con su `puesto` (los empatados comparten puesto), `empatado`
// (true si otro competidor tiene el mismo puesto: tienen que volver a pasar para desempatar) y `criterios`
// (el menor y/o el mayor puntaje que decidió su lugar frente a otro con el mismo puntaje final).
export function posiciones(filas = [], max = MAX_PUESTOS) {
  const criterios = criteriosDeDesempate(filas)
  let puesto = 1
  const resultado = []
  for (const bloque of agruparPuestos(filas)) {
    for (const f of bloque) resultado.push({ ...f, puesto, empatado: bloque.length > 1, criterios: criterios.get(f.id) ?? [] })
    puesto += bloque.length
  }
  return resultado.filter((f) => f.puesto <= max)
}

// Puestos en los que hay empate sin resolver, de menor a mayor (por ejemplo [2, 5])
export const puestosEmpatados = (filas) => [...new Set(filas.filter((f) => f.empatado).map((f) => f.puesto))].sort((a, b) => a - b)

// Qué mostrar al tocar "Finalizar categoría": el podio, o el empate que hay que resolver antes.
//   estado: 'vacio' (no hay puntajes) | 'empate' (hay empate en el podio) | 'listo' (el podio está definido)
export function resultadoDeCategoria(ranking) {
  const filas = posiciones(ranking?.filas ?? [], PUESTOS_PODIO)
  if (filas.length === 0) return { estado: 'vacio', filas: [], empates: [] }
  const empates = puestosEmpatados(filas)
  return { estado: empates.length ? 'empate' : 'listo', filas, empates }
}

// ¿Un puntaje de este módulo y esta ronda sigue este ranking? (una categoría ya cerrada no se sigue)
const sigueElRanking = (ranking, modulo, ronda) =>
  Boolean(ranking) && ranking.cierre !== 'categoria' && ranking.modulo === modulo && ranking.ronda === ronda

// ¿Ya hay en esta ronda alguien con ese nombre? Devuelve null, o
//   { competidor, puntaje (el último que tiene), empatado }
export function buscarEnRanking(ranking, competidor, { modulo, ronda = null }) {
  if (!sigueElRanking(ranking, modulo, ronda)) return null
  const id = claveDeNombre(competidor)
  const bloque = agruparPuestos(ranking.filas).find((b) => b.some((f) => f.id === id))
  if (!bloque) return null
  const fila = bloque.find((f) => f.id === id)
  const ultimo = fila.desempates?.length ? fila.desempates[fila.desempates.length - 1] : fila
  return { competidor: fila.competidor, puntaje: ultimo.puntaje, empatado: bloque.length > 1 }
}

// Empates entre los 8 mejores que hay que resolver antes de pasar de ronda (puestos, por ejemplo [1, 4])
export const empatesDeRonda = (ranking) => puestosEmpatados(posiciones(ranking?.filas ?? [], MAX_PUESTOS))

// Suma un resultado al ranking. Función pura: devuelve el ranking nuevo sin tocar el anterior.
//   ranking: el actual (o null)   resultado: { modulo, area, ronda, competidor, kata, puntaje, ahora }
//   sistema (3 o 5 jueces), menor y mayor: el puntaje más bajo y el más alto de los jueces (para el desempate)
//   intencion: 'correccion' | 'desempate' | 'normal' o sin indicar (decide solo según haya empate o no)
export function agregarResultado(
  ranking,
  { modulo, area = null, ronda = null, competidor, kata = null, puntaje, sistema = null, menor = null, mayor = null, intencion = 'normal', ahora = Date.now() }
) {
  const filas = sigueElRanking(ranking, modulo, ronda) ? ranking.filas : []
  const id = claveDeNombre(competidor) || `sin-nombre-${ahora}`
  const nombre = String(competidor ?? '').trim() || 'Sin nombre'
  const dato = {
    puntaje: redondear(puntaje),
    sistema: sistema == null ? null : Number(sistema),
    menor: numeroOnull(menor),
    mayor: numeroOnull(mayor),
  }
  const base = { modulo, area, ronda, actualizadoEn: ahora, ultimo: id, cierre: null }

  // Corrección: el puntaje nuevo reemplaza al último que tenía (el de desempate, si ya había vuelto a pasar)
  const anterior = filas.find((f) => f.id === id)
  if (intencion === 'correccion' && anterior) {
    const propios = anterior.desempates ?? []
    const corregida = propios.length
      ? { ...anterior, desempates: [...propios.slice(0, -1), { ...dato, en: propios[propios.length - 1].en }] }
      : { ...anterior, ...dato, competidor: nombre, kata: String(kata ?? '').trim() || null }
    return { ...base, filas: filas.map((f) => (f.id === id ? corregida : f)) }
  }

  // ¿Es un puntaje de desempate? Sí, si el competidor ya está en el ranking y hoy está empatado.
  const bloque = agruparPuestos(filas).find((b) => b.some((f) => f.id === id))
  if (bloque && bloque.length > 1) {
    const vueltaEnCurso = Math.min(...bloque.map((f) => f.desempates?.length ?? 0))
    return {
      ...base,
      filas: filas.map((f) => {
        if (f.id !== id) return f
        const propios = f.desempates ?? []
        // si ya pasó en esta vuelta, es una corrección de su puntaje de desempate
        const lugar = Math.min(propios.length, vueltaEnCurso)
        return { ...f, desempates: [...propios.slice(0, lugar), { ...dato, en: ahora }] }
      }),
    }
  }

  const entrada = {
    id,
    competidor: nombre,
    kata: String(kata ?? '').trim() || null,
    ...dato,
    desempates: [],
    en: ahora,
  }
  return { ...base, filas: [...filas.filter((f) => f.id !== id), entrada] }
}

// ¿Pasaron demasiadas horas desde el último puntaje?
export const estaVencido = (ranking, ahora = Date.now()) => !ranking || ahora - (ranking.actualizadoEn ?? 0) > VIGENCIA_MS

// ---- Lectura y escritura en el navegador

export function leerRanking(almacen = almacenLocal(), ahora = Date.now()) {
  try {
    const ranking = JSON.parse(almacen?.getItem(CLAVE) ?? 'null')
    return ranking && Array.isArray(ranking.filas) && ranking.filas.length > 0 && !estaVencido(ranking, ahora) ? ranking : null
  } catch {
    return null
  }
}

// Anota el resultado de un competidor. Sin puntaje válido no hace nada.
export function registrarEnRanking(resultado, almacen = almacenLocal()) {
  if (!almacen || resultado.puntaje == null || !Number.isFinite(Number(resultado.puntaje))) return
  try {
    const actual = JSON.parse(almacen.getItem(CLAVE) ?? 'null')
    almacen.setItem(CLAVE, JSON.stringify(agregarResultado(actual, resultado)))
  } catch {
    // sin almacenamiento disponible: la pantalla pública simplemente no muestra el ranking
  }
}

// Marca cómo se está mostrando el ranking: 'ronda' (terminó la ronda), 'empate' (hay que desempatar para cerrar
// la categoría), 'categoria' (resultado final) o null (ranking común). El próximo puntaje vuelve a null.
export function marcarCierre(cierre, almacen = almacenLocal()) {
  try {
    const actual = JSON.parse(almacen?.getItem(CLAVE) ?? 'null')
    if (actual) almacen.setItem(CLAVE, JSON.stringify({ ...actual, cierre }))
  } catch {
    // sin almacenamiento disponible
  }
}

export function limpiarRanking(almacen = almacenLocal()) {
  try {
    almacen?.removeItem(CLAVE)
  } catch {
    // nada que borrar
  }
}

export const CLAVE_RANKING = CLAVE
