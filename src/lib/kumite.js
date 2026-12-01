// Reglas del combate de Kumite. Código puro (sin pantalla ni navegador): lo prueba `npm run test:reglas`.
//
// La idea central: el ganador NO se anota, se CALCULA cada vez a partir de lo que pasó en el combate
// (técnicas, faltas, salida y tiempo). Así, al corregir un punto el ganador se corrige solo.
//
// Orden en que se define (ver `resultadoDe`):
//   1. Salida (SHIKAKU, KIKEN, ORDEN MÉDICA) o descalificación (HANS, J4): gana el rival.
//   2. Encho-Sen: gana el primer punto, también el que llega por una falta del rival.
//      Si termina el tiempo sin puntos, se decide por Hantei (decisión de los jueces).
//   3. Tiempo normal: gana quien llega a 9. Al terminar el tiempo, quien tiene más; si están iguales, Encho-Sen.

export const PUNTOS_PARA_GANAR = 9
export const LADOS = ['shiro', 'aka']
export const VALOR_TECNICA = { ippon: 1, nibon: 2, sanbon: 3 }
// Puntos que recibe el RIVAL de quien comete la falta (ADV y J1 no suman)
export const PUNTOS_POR_FALTA = { KEIK: 1, 'H-CH': 2, HANS: 3, J2: 1, J3: 2, J4: 3 }
const FALTAS_QUE_DESCALIFICAN = ['HANS', 'J4']
const FILAS_DE_FALTAS = ['chukoku', 'mubobi', 'jogai']

export const rivalDe = (lado) => (lado === 'shiro' ? 'aka' : 'shiro')
export const esLado = (valor) => valor === 'shiro' || valor === 'aka'

const tecnicasVacias = () => ({ ippon: 0, nibon: 0, sanbon: 0 })
const faltasVacias = () => ({ chukoku: [], mubobi: [], jogai: [] })
const porLado = (crear) => ({ shiro: crear(), aka: crear() })
const copiarFaltas = (faltas) =>
  porLadoDe((lado) => Object.fromEntries(FILAS_DE_FALTAS.map((fila) => [fila, [...faltas[lado][fila]]])))
const porLadoDe = (valor) => ({ shiro: valor('shiro'), aka: valor('aka') })

export const combateNuevo = () => ({
  tecnicas: porLado(tecnicasVacias),
  faltas: porLado(faltasVacias),
  heredadas: porLado(faltasVacias), // faltas que vienen del tiempo normal: se ven, pero no vuelven a sumar
  salida: null, // { competidor, motivo }
  enchoSen: false,
  tiempoAgotado: false, // lo marca solo el cronómetro al llegar a cero
  hantei: null, // lado elegido por los jueces
  combatePrevio: null, // marcador y faltas del tiempo normal, cuando hubo Encho-Sen
})

// ¿Este valor tiene la forma de un combate? (para no romper la pantalla con un borrador dañado)
export const esCombate = (c) =>
  Boolean(c) && LADOS.every((l) => c.tecnicas?.[l] && FILAS_DE_FALTAS.every((f) => Array.isArray(c.faltas?.[l]?.[f]) && Array.isArray(c.heredadas?.[l]?.[f])))

// Puntos que le llegan a `lado` por las faltas del rival marcadas en este período
function puntosPorFaltas(c, lado) {
  const rival = rivalDe(lado)
  return FILAS_DE_FALTAS.reduce(
    (total, fila) =>
      total + c.faltas[rival][fila].filter((col) => !c.heredadas[rival][fila].includes(col)).reduce((s, col) => s + (PUNTOS_POR_FALTA[col] ?? 0), 0),
    0
  )
}

export const totalDe = (c, lado) =>
  Object.entries(VALOR_TECNICA).reduce((s, [tecnica, valor]) => s + c.tecnicas[lado][tecnica] * valor, 0) + puntosPorFaltas(c, lado)

// Quién queda descalificado por una falta (HANS o J4), o null
const descalificado = (c) => LADOS.find((l) => FILAS_DE_FALTAS.some((f) => c.faltas[l][f].some((col) => FALTAS_QUE_DESCALIFICAN.includes(col)))) ?? null

export const hayDescalificacion = (c) => c.salida !== null || descalificado(c) !== null

// Estado del combate: { ganador, motivo }
//   ganador: null (en curso) | 'shiro' | 'aka' | 'empate' (va a Encho-Sen) | 'hantei' (deben decidir los jueces)
//   motivo:  'salida' | 'descalificacion' | 'primer_punto' | 'puntos' | 'tiempo' | 'hantei' | null
export function resultadoDe(c) {
  if (c.salida) return { ganador: rivalDe(c.salida.competidor), motivo: 'salida' }
  const fuera = descalificado(c)
  if (fuera) return { ganador: rivalDe(fuera), motivo: 'descalificacion' }

  const shiro = totalDe(c, 'shiro')
  const aka = totalDe(c, 'aka')
  const delante = shiro > aka ? 'shiro' : aka > shiro ? 'aka' : null

  if (c.enchoSen) {
    if (delante) return { ganador: delante, motivo: 'primer_punto' }
    if (!c.tiempoAgotado) return { ganador: null, motivo: null }
    return c.hantei ? { ganador: c.hantei, motivo: 'hantei' } : { ganador: 'hantei', motivo: null }
  }

  if (delante && Math.max(shiro, aka) >= PUNTOS_PARA_GANAR) return { ganador: delante, motivo: 'puntos' }
  if (c.tiempoAgotado) return delante ? { ganador: delante, motivo: 'tiempo' } : { ganador: 'empate', motivo: null }
  return { ganador: null, motivo: null }
}

// ---------------------------------------------------------------- qué se puede hacer

// Con el combate ya definido por puntos o por descalificación no se suma más (restar y desmarcar, siempre).
// Definido por tiempo se puede seguir sumando: es el punto que entró con la chicharra.
export const puedeSumar = (c) => !['salida', 'descalificacion', 'primer_punto', 'puntos'].includes(resultadoDe(c).motivo)

export function puedeMarcarFalta(c, lado, fila, columna) {
  if (c.faltas[lado][fila].includes(columna)) return true // desmarcar
  if (FALTAS_QUE_DESCALIFICAN.includes(columna) && hayDescalificacion(c)) return false
  return !PUNTOS_POR_FALTA[columna] || puedeSumar(c)
}

export function puedeMarcarSalida(c, lado, motivo) {
  if (c.salida?.competidor === lado && c.salida.motivo === motivo) return true // desmarcar
  return !hayDescalificacion(c)
}

// ---------------------------------------------------------------- acciones (devuelven un combate nuevo)
// Si la acción no se puede hacer, devuelven el MISMO combate.

export function sumarTecnica(c, lado, tecnica, delta) {
  const valor = c.tecnicas[lado][tecnica] + delta
  if (valor < 0 || (delta > 0 && !puedeSumar(c))) return c
  return { ...c, tecnicas: { ...c.tecnicas, [lado]: { ...c.tecnicas[lado], [tecnica]: valor } } }
}

export function alternarFalta(c, lado, fila, columna) {
  if (!puedeMarcarFalta(c, lado, fila, columna)) return c
  const marcadas = c.faltas[lado][fila]
  const nuevas = marcadas.includes(columna) ? marcadas.filter((x) => x !== columna) : [...marcadas, columna]
  return { ...c, faltas: { ...c.faltas, [lado]: { ...c.faltas[lado], [fila]: nuevas } } }
}

export function alternarSalida(c, lado, motivo) {
  if (!puedeMarcarSalida(c, lado, motivo)) return c
  const estaba = c.salida?.competidor === lado && c.salida.motivo === motivo
  return { ...c, salida: estaba ? null : { competidor: lado, motivo } }
}

export const agotarTiempo = (c) => (c.tiempoAgotado ? c : { ...c, tiempoAgotado: true })

// El reloj vuelve a tener tiempo (REINICIAR o cargarlo a mano): se anula lo que dependía de que hubiera terminado
export const reanudarTiempo = (c) => (c.tiempoAgotado ? { ...c, tiempoAgotado: false, hantei: null } : c)

export function decidirHantei(c, lado) {
  return resultadoDe(c).ganador === 'hantei' && esLado(lado) ? { ...c, hantei: lado } : c
}

export const anularHantei = (c) => (c.hantei ? { ...c, hantei: null } : c)

// Solo desde un empate al terminar el tiempo normal. El marcador arranca 0-0 y las faltas se mantienen.
export function iniciarEnchoSen(c) {
  if (resultadoDe(c).ganador !== 'empate') return c
  return {
    ...combateNuevo(),
    faltas: copiarFaltas(c.faltas),
    heredadas: copiarFaltas(c.faltas),
    enchoSen: true,
    combatePrevio: { shiro: totalDe(c, 'shiro'), aka: totalDe(c, 'aka'), faltas: copiarFaltas(c.faltas) },
  }
}

// ¿No se cargó nada todavía?
export const combateSinCargas = (c) =>
  !c.enchoSen && !c.tiempoAgotado && !c.salida && LADOS.every((l) => totalDeTecnicas(c, l) === 0 && FILAS_DE_FALTAS.every((f) => c.faltas[l][f].length === 0))

const totalDeTecnicas = (c, lado) => Object.values(c.tecnicas[lado]).reduce((a, b) => a + b, 0)
