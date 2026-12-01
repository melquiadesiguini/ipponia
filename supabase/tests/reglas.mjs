// Pruebas de las reglas de competencia (código puro, sin base de datos ni navegador): npm run test:reglas
import {
  agotarTiempo, alternarFalta, alternarSalida, anularHantei, combateNuevo, combateSinCargas, decidirHantei,
  iniciarEnchoSen, puedeMarcarFalta, puedeMarcarSalida, puedeSumar, reanudarTiempo, resultadoDe, sumarTecnica, totalDe,
} from '../../src/lib/kumite.js'
import { claveBorrador, guardarBorrador, leerBorrador, borrarBorrador } from '../../src/lib/borrador.js'
import { agregarResultado, buscarEnRanking, claveDeNombre, empatesDeRonda, posiciones } from '../../src/lib/ranking.js'
import { validarCarga, notaEnRango } from '../../src/lib/jurado.js'
import { validar } from '../../src/lib/editarResultado.js'

let bien = 0
let mal = 0
const prueba = (nombre, ok, detalle = '') => {
  if (ok) bien++
  else mal++
  console.log(`  ${ok ? '✓' : '✗'} ${nombre}${ok || !detalle ? '' : ' → ' + detalle}`)
}
const titulo = (t) => console.log('\n' + t)

// Atajos: aplica una lista de acciones sobre un combate
const con = (...acciones) => acciones.reduce((c, a) => a(c), combateNuevo())
const sumar = (lado, tecnica, veces = 1, delta = 1) => (c) => Array.from({ length: veces }).reduce((x) => sumarTecnica(x, lado, tecnica, delta), c)
const restar = (lado, tecnica, veces = 1) => sumar(lado, tecnica, veces, -1)
const falta = (lado, fila, col) => (c) => alternarFalta(c, lado, fila, col)
const salida = (lado, motivo) => (c) => alternarSalida(c, lado, motivo)
const tiempo = agotarTiempo
const encho = iniciarEnchoSen
const es = (c, ganador, motivo = null) => resultadoDe(c).ganador === ganador && resultadoDe(c).motivo === motivo
const marcador = (c) => `${totalDe(c, 'shiro')}-${totalDe(c, 'aka')}`
const ver = (c) => JSON.stringify(resultadoDe(c)) + ' ' + marcador(c)

titulo('1) Kumite: tiempo normal')
let c = con(sumar('shiro', 'sanbon', 2), sumar('shiro', 'nibon'))
prueba('con 8 puntos el combate sigue', es(c, null), ver(c))
c = sumar('shiro', 'ippon')(c)
prueba('al llegar a 9 gana', es(c, 'shiro', 'puntos'), ver(c))
prueba('con ganador por 9 no se puede sumar a ninguno', sumar('aka', 'sanbon')(c) === c && sumar('shiro', 'ippon')(c) === c && !puedeSumar(c))
c = restar('shiro', 'sanbon')(c)
prueba('restar corrige y el ganador desaparece solo', es(c, null) && marcador(c) === '6-0', ver(c))
c = sumar('aka', 'sanbon', 3)(c)
prueba('y después puede ganar el otro', es(c, 'aka', 'puntos') && marcador(c) === '6-9', ver(c))
prueba('no se puede restar por debajo de cero', restar('shiro', 'ippon')(combateNuevo()).tecnicas.shiro.ippon === 0)
prueba('se puede pasar de 9 con la última técnica (8 + sanbon = 11)', es(con(sumar('aka', 'sanbon', 2), sumar('aka', 'nibon'), sumar('aka', 'sanbon')), 'aka', 'puntos'))

titulo('2) Kumite: fin del tiempo')
c = con(sumar('shiro', 'nibon'), sumar('aka', 'ippon'), tiempo)
prueba('con ventaja gana por tiempo', es(c, 'shiro', 'tiempo'), ver(c))
const corregido = sumar('aka', 'ippon', 3)(restar('shiro', 'nibon')(c))
prueba('corregir de 2-1 a 0-4 cambia el ganador', es(corregido, 'aka', 'tiempo'), ver(corregido))
c = con(sumar('shiro', 'ippon'), sumar('aka', 'ippon'), tiempo)
prueba('iguales al terminar: empate (va a Encho-Sen)', es(c, 'empate'), ver(c))
prueba('el punto de la chicharra se puede cargar y define sin Encho-Sen', es(sumar('shiro', 'ippon')(c), 'shiro', 'tiempo'))
prueba('0-0 al terminar también es empate', es(con(tiempo), 'empate'))
prueba('al reiniciar el reloj el empate se anula', es(reanudarTiempo(c), null))
prueba('un punto después de la chicharra que lleva a 9 define por puntos', es(sumar('shiro', 'sanbon', 3)(c), 'shiro', 'puntos'))

titulo('3) Kumite: faltas, salidas y descalificaciones')
c = con(falta('shiro', 'chukoku', 'ADV'), falta('shiro', 'chukoku', 'KEIK'), falta('shiro', 'mubobi', 'H-CH'))
prueba('las faltas suman al rival (ADV 0, KEIK 1, H-CH 2)', marcador(c) === '0-3', marcador(c))
prueba('desmarcar quita sus puntos', marcador(falta('shiro', 'mubobi', 'H-CH')(c)) === '0-1')
c = con(falta('aka', 'jogai', 'J1'), falta('aka', 'jogai', 'J2'), falta('aka', 'jogai', 'J3'))
prueba('Jogai: J1 0, J2 1, J3 2', marcador(c) === '3-0', marcador(c))
c = falta('aka', 'jogai', 'J4')(c)
prueba('J4 descalifica: gana el rival', es(c, 'shiro', 'descalificacion') && marcador(c) === '6-0', ver(c))
c = con(falta('shiro', 'chukoku', 'HANS'))
prueba('HANS: gana el rival', es(c, 'aka', 'descalificacion'), ver(c))
prueba('no se puede descalificar también al otro', falta('aka', 'chukoku', 'HANS')(c) === c && !puedeMarcarFalta(c, 'aka', 'jogai', 'J4'))
prueba('ni marcar una salida encima', salida('aka', 'KIKEN')(c) === c && !puedeMarcarSalida(c, 'aka', 'KIKEN'))
prueba('desmarcar HANS deshace todo', es(falta('shiro', 'chukoku', 'HANS')(c), null) && marcador(falta('shiro', 'chukoku', 'HANS')(c)) === '0-0')
for (const motivo of ['SHIKAKU', 'KIKEN', 'ORDEN MÉDICA']) {
  const s = con(sumar('shiro', 'nibon', 2), salida('shiro', motivo))
  prueba(`${motivo}: gana el rival aunque vaya perdiendo, y se puede deshacer`, es(s, 'aka', 'salida') && es(salida('shiro', motivo)(s), null) && !puedeSumar(s), ver(s))
}
c = con(sumar('shiro', 'sanbon', 3), salida('shiro', 'SHIKAKU'))
prueba('una salida del que había llegado a 9 le da el combate al rival', es(c, 'aka', 'salida'), ver(c))
c = con(sumar('aka', 'sanbon', 3))
prueba('con ganador por 9 no se marcan faltas que suman, pero sí ADV', falta('aka', 'chukoku', 'KEIK')(c) === c && falta('aka', 'chukoku', 'ADV')(c) !== c)

titulo('4) Kumite: Encho-Sen (primer punto, faltas se mantienen)')
const empatado = con(sumar('shiro', 'nibon'), falta('shiro', 'chukoku', 'KEIK'), falta('shiro', 'chukoku', 'H-CH'), sumar('aka', 'ippon'), falta('aka', 'jogai', 'J1'), falta('aka', 'jogai', 'J2'), sumar('shiro', 'ippon'), tiempo)
prueba('combate de partida empatado 4-4', es(empatado, 'empate') && marcador(empatado) === '4-4', ver(empatado))
const e = encho(empatado)
prueba('arranca 0-0, sin tiempo agotado y sin ganador', marcador(e) === '0-0' && e.enchoSen && !e.tiempoAgotado && es(e, null), ver(e))
prueba('las faltas siguen marcadas', e.faltas.shiro.chukoku.join() === 'KEIK,H-CH' && e.faltas.aka.jogai.join() === 'J1,J2')
prueba('guarda el marcador y las faltas del tiempo normal', e.combatePrevio.shiro === 4 && e.combatePrevio.aka === 4 && e.combatePrevio.faltas.shiro.chukoku.length === 2)
const sinHeredada = falta('shiro', 'chukoku', 'KEIK')(e)
prueba('desmarcar una falta heredada no cambia el marcador', marcador(sinHeredada) === '0-0' && es(sinHeredada, null))
prueba('y volver a marcarla (corregir un toque) tampoco suma', marcador(falta('shiro', 'chukoku', 'KEIK')(sinHeredada)) === '0-0')
c = sumar('aka', 'ippon')(e)
prueba('el primer punto gana', es(c, 'aka', 'primer_punto'), ver(c))
prueba('después del primer punto no se suma más', sumar('shiro', 'sanbon')(c) === c)
prueba('si el punto fue un error, se resta y el Encho-Sen sigue', es(restar('aka', 'ippon')(c), null))
c = falta('shiro', 'mubobi', 'KEIK')(e)
prueba('el primer punto también puede llegar por una falta del rival', es(c, 'aka', 'primer_punto') && marcador(c) === '0-1', ver(c))
prueba('una falta sin puntos (ADV) no define', es(falta('shiro', 'mubobi', 'ADV')(e), null))
c = falta('aka', 'jogai', 'J4')(e)
prueba('descalificación en el Encho-Sen', es(c, 'shiro', 'descalificacion'), ver(c))
prueba('no se puede iniciar Encho-Sen si no hay empate', encho(combateNuevo()).enchoSen === false && encho(e) === e)

titulo('5) Kumite: Hantei')
const sinPuntos = agotarTiempo(e)
prueba('Encho-Sen sin puntos al terminar: resultado por Hantei (no otro Encho-Sen)', es(sinPuntos, 'hantei') && encho(sinPuntos) === sinPuntos, ver(sinPuntos))
c = decidirHantei(sinPuntos, 'shiro')
prueba('los jueces deciden y queda registrado como Hantei', es(c, 'shiro', 'hantei'), ver(c))
prueba('la decisión se puede cambiar', es(anularHantei(c), 'hantei') && es(decidirHantei(anularHantei(c), 'aka'), 'aka', 'hantei'))
prueba('un punto de la chicharra tiene prioridad sobre el Hantei', es(sumar('aka', 'ippon')(c), 'aka', 'primer_punto'))
prueba('no se puede decidir por Hantei con el reloj corriendo', decidirHantei(e, 'shiro') === e)
prueba('reiniciar el reloj anula el Hantei', es(reanudarTiempo(c), null) && reanudarTiempo(c).hantei === null)
prueba('las acciones no modifican el combate anterior', empatado.enchoSen === false && marcador(empatado) === '4-4' && sinPuntos.hantei === null)
prueba('combate sin cargas', combateSinCargas(combateNuevo()) && !combateSinCargas(e) && !combateSinCargas(con(falta('aka', 'jogai', 'J1'))))

titulo('6) Borradores')
const memoria = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
}
const alm = memoria()
const clave = claveBorrador('usuario-1', 'kumite-mesa')
guardarBorrador(clave, { categoria: 'Cadetes' }, alm, 1000)
prueba('se recupera lo guardado', leerBorrador(clave, alm, 2000)?.categoria === 'Cadetes')
prueba('cada usuario y cada tablero tienen el suyo', leerBorrador(claveBorrador('usuario-2', 'kumite-mesa'), alm, 2000) === null && leerBorrador(claveBorrador('usuario-1', 'kumite-kansa'), alm, 2000) === null)
prueba('pasadas 12 horas se descarta', leerBorrador(clave, alm, 1000 + 12 * 3600 * 1000 + 1) === null)
alm.setItem(clave, '{roto')
prueba('un borrador dañado no rompe nada', leerBorrador(clave, alm, 2000) === null)
borrarBorrador(clave, alm)
prueba('se puede borrar', alm.getItem(clave) === null)

titulo('7) Jurado: notas de 5 a 10')
prueba('se aceptan 5, 10 y decimales', ['5', '10', '7.55'].every(notaEnRango))
prueba('se rechazan 4.9, 10.1, 0, negativas y vacías', !['4.9', '10.1', '0', '-1', ''].some(notaEnRango))
prueba('nombre obligatorio (competidor o equipo)', validarCarga({ competidor: '  ', notas: ['7', '7', '7'] }).includes('competidor') && validarCarga({ competidor: '', notas: ['7', '7', '7'], esEquipo: true }).includes('equipo'))
prueba('faltan notas', validarCarga({ competidor: 'A', notas: ['7', '7', ''] }).includes('3 calificaciones'))
prueba('una nota fuera de rango frena la carga', validarCarga({ competidor: 'A', notas: ['7', '4', '7'] }).includes('entre 5 y 10') && validarCarga({ competidor: 'A', notas: ['5', '10', '7'] }) === '')
const filaEditor = { tabla: 'jurado', modulo: 'kata', competidor: 'A', area: '', ronda: '1', jueces: [{ etiqueta: 'Juez Central', puntaje: '4' }] }
prueba('el editor del Historial usa el mismo rango', validar(filaEditor).includes('entre 5 y 10') && validar({ ...filaEditor, jueces: [{ etiqueta: 'Juez Central', puntaje: '9' }] }) === '')

titulo('8) Ranking: nombres, correcciones, desempates y rondas')
prueba('mayúsculas, espacios y acentos no cambian quién es', claveDeNombre('  José   PÉREZ ') === claveDeNombre('jose perez') && claveDeNombre('Agüero') === claveDeNombre('Aguero'))
prueba('la ñ sí: Peña y Pena son distintos', claveDeNombre('Peña') !== claveDeNombre('Pena') && claveDeNombre('PEÑA') === claveDeNombre('peña'))
const grupo = { modulo: 'Kata', area: 1, ronda: 1 }
const cargar = (lista) => lista.reduce((r, [competidor, puntaje, intencion], i) => agregarResultado(r, { ...grupo, competidor, puntaje, intencion, ahora: 100 + i }), null)
const tabla = (r) => posiciones(r.filas).map((f) => `${f.puesto}${f.competidor}${f.puntaje}${f.empatado ? '=' : ''}`).join(' ')
let rk = cargar([['José Pérez', 21], ['Ana', 20]])
prueba('avisa que el nombre ya está, aunque se escriba sin acento', buscarEnRanking(rk, 'jose perez', grupo)?.competidor === 'José Pérez' && buscarEnRanking(rk, 'jose perez', grupo).empatado === false)
prueba('no avisa en otra ronda, otro módulo ni con una categoría cerrada', buscarEnRanking(rk, 'Ana', { ...grupo, ronda: 2 }) === null && buscarEnRanking(rk, 'Ana', { ...grupo, modulo: 'Kobudo' }) === null && buscarEnRanking({ ...rk, cierre: 'categoria' }, 'Ana', grupo) === null)
rk = cargar([['A', 21], ['B', 21]])
prueba('empate falso por un error de tipeo', tabla(rk) === '1A21= 1B21=' && buscarEnRanking(rk, 'B', grupo).empatado)
rk = agregarResultado(rk, { ...grupo, competidor: 'B', puntaje: 18, intencion: 'correccion', ahora: 500 })
prueba('"corregir su último puntaje" lo arregla', tabla(rk) === '1A21 2B18' && rk.filas.find((f) => f.id === 'b').desempates.length === 0, tabla(rk))
rk = cargar([['A', 21], ['B', 21], ['A', 22, 'desempate'], ['B', 23, 'desempate']])
prueba('desempate: se conservan los puntajes originales y decide la nueva pasada', tabla(rk) === '1B21 2A21', tabla(rk))
rk = agregarResultado(rk, { ...grupo, competidor: 'B', puntaje: 20, intencion: 'correccion', ahora: 600 })
prueba('corregir después de un desempate cambia la pasada de desempate, no el original', tabla(rk) === '1A21 2B21' && rk.filas.find((f) => f.id === 'b').puntaje === 21, tabla(rk))
prueba('corregir a quien no estaba lo agrega', agregarResultado(cargar([['A', 21]]), { ...grupo, competidor: 'Z', puntaje: 19, intencion: 'correccion' }).filas.length === 2)
prueba('un empate entre los 8 mejores frena "Siguiente ronda"', empatesDeRonda(cargar([['A', 25], ['B', 21], ['C', 21]])).join() === '2')
const primeros = (n) => Array.from({ length: n }, (_, i) => ['P' + i, 29 - i])
prueba('un empate en el 8.º también', empatesDeRonda(cargar([...primeros(7), ['H', 18], ['I', 18]])).join() === '8')
prueba('un empate del 9.º para abajo no frena', empatesDeRonda(cargar([...primeros(8), ['H', 18], ['I', 18]])).length === 0)
prueba('sin empates (o sin puntajes) se puede avanzar', empatesDeRonda(cargar([['A', 25], ['B', 21]])).length === 0 && empatesDeRonda(null).length === 0)
const mezcla = (orden) => orden.reduce((acc, [competidor, sistema, menor, mayor], i) => agregarResultado(acc, { ...grupo, competidor, puntaje: 21.6, sistema, menor, mayor, ahora: 100 + i }), null)
const tres = [['Ana', 5, 7.0, 7.2], ['Beto', 3, 7.1, 7.3], ['Caro', 5, 7.1, 7.4]]
const ordenes = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((o) => o.map((i) => tres[i]))
prueba('con sistemas de jueces mezclados quedan todos empatados, se carguen en el orden que sea', ordenes.every((o) => posiciones(mezcla(o).filas).every((f) => f.puesto === 1 && f.empatado && f.criterios.length === 0)))
prueba('si los tres se puntuaron con 5, el criterio decide igual en cualquier orden', ordenes.every((o) => posiciones(mezcla(o.map(([n, , a, b]) => [n, 5, a, b])).filas).map((f) => f.puesto + f.competidor).join() === '1Caro,2Beto,3Ana'))
prueba('y también vale al comparar las pasadas de desempate', (() => {
  let r = mezcla(tres)
  tres.forEach(([competidor, sistema, menor, mayor], i) => { r = agregarResultado(r, { ...grupo, competidor, puntaje: 22, sistema, menor, mayor, intencion: 'desempate', ahora: 200 + i }) })
  return posiciones(r.filas).every((f) => f.puesto === 1 && f.empatado)
})())
prueba('las rondas no acumulan', agregarResultado(cargar([['A', 25]]), { ...grupo, ronda: 2, competidor: 'A', puntaje: 20 }).filas.map((f) => f.puntaje).join() === '20')

console.log(`\nResultado: ${bien} pruebas correctas, ${mal} fallidas.`)
if (mal) process.exit(1)
