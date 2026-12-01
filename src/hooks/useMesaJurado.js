import { useEffect, useState } from 'react'
import useAuth from './useAuth'
import useAvisoAlSalir from './useAvisoAlSalir'
import useCountUp from './useCountUp'
import useEnvioResultado from './useEnvioResultado'
import useRankingMesa from './useRankingMesa'
import useRonda, { avanzarRonda, limpiarRonda, rondaDeCarga } from './useRonda'
import useTorneoAbierto, { MENSAJE_SIN_TORNEO } from './useTorneoAbierto'
import { readArea } from './useArea'
import { leerResponsable } from './useResponsableMesa'
import { useJueces } from '../lib/jueces'
import { armarJueces, calcularPuntaje, numeroONull, puntajesNumericos, validarCarga } from '../lib/jurado'
import { buscarEnRanking, leerRanking, limpiarRanking, registrarEnRanking } from '../lib/ranking'
import { borrarBorrador, claveBorrador, guardarBorrador, leerBorrador } from '../lib/borrador'

const JUECES = ['judge1', 'judge2', 'judge3', 'judge4', 'judge5']
const camposVacios = () => Object.fromEntries(JUECES.map((id) => [id, '']))

// Todo lo que hacen las mesas de Kata, Kobudo y Destreza (las pantallas solo dibujan).
//
// El resultado se guarda cuando la mesa lo CONFIRMA, al tocar "Siguiente competidor", "Siguiente ronda" o
// "Finalizar categoría". Antes de eso se puede corregir todo lo que haga falta: no está ni en el Historial ni en
// el ranking. Lo que se está cargando se guarda en este dispositivo y sobrevive a recargar la página.
//
//   modulo: 'kata' | 'kobudo' | 'destreza'      nombreModulo: como se muestra ('Kata'...)
//   conKata: ¿se carga el nombre del kata/kobudo? (Destreza no: ahí compiten equipos)
//   duracion: el cronómetro de Destreza, en milisegundos       alLimpiar(): al vaciar el formulario
export default function useMesaJurado({ modulo, nombreModulo, conKata, duracion = null, alLimpiar }) {
  const { user } = useAuth()
  const clave = claveBorrador(user?.id, modulo)
  const [borrador] = useState(() => leerBorrador(clave))

  const [judgeSystem, setJudgeSystem] = useState(borrador?.sistema ?? null)
  const [kata, setKata] = useState(borrador?.kata ?? '')
  const [competitor, setCompetitor] = useState(borrador?.competidor ?? '') // en Destreza, el nombre del equipo
  const [scores, setScores] = useState(borrador?.notas ?? camposVacios)
  // Nombres de los jueces: se conservan entre competidores (el panel de jueces suele ser el mismo)
  const [judgeNames, setJudgeNames] = useState(borrador?.nombresJueces ?? camposVacios)
  // Resultado calculado y todavía sin confirmar: { firma, intencion, calculadoEn, duracion }
  const [calculado, setCalculado] = useState(borrador?.calculado ?? null)
  const [showResults, setShowResults] = useState(false) // al recuperar un borrador, el cartel arranca cerrado
  const [errors, setErrors] = useState('')
  // null | { tipo: 'nombre', previo } | { tipo: 'categoria', sistema, ranking }
  const [dialogo, setDialogo] = useState(null)

  const { sugerencias: juecesSugeridos, buscar: buscarJueces, registrar: registrarJueces } = useJueces()
  const { sinTorneo } = useTorneoAbierto()
  const { ronda } = useRonda()
  const { aviso, enviar, mostrarError, cerrarAviso } = useEnvioResultado()

  const jueces = JUECES.slice(0, judgeSystem ?? 0)

  // El resultado calculado vale mientras no se cambie nada de lo que se cargó
  const firma = JSON.stringify([judgeSystem, ronda || '1', competitor, kata, jueces.map((id) => [scores[id], judgeNames[id]])])
  const vigente = calculado && calculado.firma === firma ? calculado : null

  const calculo = calcularPuntaje(jueces.map((id, i) => ({ posicion: i + 1, puntaje: scores[id] })), judgeSystem)
  const getFinalScore = () => (calculo.final ?? 0).toFixed(2)
  const isScoreIncluded = (judgeId) => !calculo.descartados.includes(JUECES.indexOf(judgeId) + 1)
  // Los puntajes cargados, en el orden de los jueces
  const getFilledScoresInOrder = () =>
    jueces
      .map((id, i) => ({ judgeId: id, judgeNumber: i + 1, score: numeroONull(scores[id]) }))
      .filter((item) => item.score !== null)

  // Valores animados (cuentan hacia arriba/abajo cuando cambian)
  const finalScoreAnimado = useCountUp(showResults ? Number(getFinalScore()) : 0)

  const handleScoreChange = (judgeId, value) => {
    setScores((prev) => ({ ...prev, [judgeId]: value }))
  }

  const resetForm = () => {
    setCalculado(null)
    setKata('')
    setCompetitor('')
    setScores(camposVacios())
    setErrors('')
    alLimpiar?.()
  }

  const changeJudgeSystem = (system) => {
    setJudgeSystem(system)
    resetForm()
    setShowResults(false)
  }

  // ---------------------------------------------------------------- calcular

  const mostrarResultado = (intencion) => {
    setCalculado({ firma, intencion, calculadoEn: new Date().toISOString(), duracion })
    setDialogo(null)
    setShowResults(true)
  }

  // "Obtener puntaje": calcula y muestra el resultado, sin guardarlo todavía
  const handleFinalize = () => {
    // sin torneo abierto no se carga nada (la base también lo rechaza)
    if (sinTorneo) {
      setErrors('❌ ' + MENSAJE_SIN_TORNEO)
      return
    }
    const problema = validarCarga({ competidor: competitor, notas: jueces.map((id) => scores[id]), esEquipo: !conKata })
    setErrors(problema)
    if (problema) return
    cerrarAviso()
    if (vigente) {
      setShowResults(true) // ya se había calculado y no cambió nada
      return
    }
    // si ese nombre ya está en la ronda, la mesa tiene que decir qué es esta carga
    const previo = buscarEnRanking(leerRanking(), competitor, { modulo: nombreModulo, ronda: rondaDeCarga() })
    if (previo) setDialogo({ tipo: 'nombre', previo })
    else mostrarResultado('normal')
  }

  // Respuestas a "ese nombre ya está en la ronda"
  const esOtraPersona = () => {
    setDialogo(null)
    setErrors(`❌ Ya hay un resultado con ese nombre. Si es otra persona, distinguí el nombre (por ejemplo, agregando la escuela).`)
  }

  // ---------------------------------------------------------------- confirmar

  // Guarda el resultado en el Historial (nube) y lo suma al ranking. Devuelve false si no se pudo.
  const confirmar = () => {
    if (!vigente) return false
    if (sinTorneo) {
      mostrarError(MENSAJE_SIN_TORNEO)
      return false
    }
    const puntajes = getFilledScoresInOrder()
    const notas = puntajes.map((p) => p.score)
    const data = {
      judgeSystem,
      modulo: nombreModulo,
      kata: conKata ? kata : undefined,
      competitor,
      scores: puntajesNumericos(scores),
      judgeNames,
      highest: Math.max(...notas),
      lowest: Math.min(...notas),
      finalScore: calculo.final,
      timestamp: new Date(vigente.calculadoEn).toLocaleString('es-AR'),
      guardadoEn: vigente.calculadoEn,
      area: numeroONull(readArea()),
      ronda: rondaDeCarga(),
      responsableMesa: leerResponsable().trim(),
      jueces: armarJueces({ puntajes, nombres: judgeNames, sistema: judgeSystem, incluido: isScoreIncluded }),
      tipoCarga: vigente.intencion,
      duracionRestanteMs: vigente.duracion,
    }

    registrarJueces(jueces.map((id) => judgeNames[id]))

    const savedCompetitions = JSON.parse(localStorage.getItem('competitions')) || []
    savedCompetitions.push(data)
    localStorage.setItem('competitions', JSON.stringify(savedCompetitions))

    // suma el resultado al ranking de la pantalla pública (se ve entre competidores)
    registrarEnRanking({
      modulo: nombreModulo,
      area: data.area,
      ronda: data.ronda,
      competidor: competitor,
      kata: data.kata ?? null,
      puntaje: data.finalScore,
      sistema: data.judgeSystem,
      menor: data.lowest,
      mayor: data.highest,
      intencion: vigente.intencion,
    })

    enviar(modulo, data)
    setCalculado(null)
    return true
  }

  // Cierra el cartel y deja el formulario listo para el próximo competidor (los jueces siguen cargados)
  const cerrarResultado = () => {
    resetForm()
    setShowResults(false)
  }

  // Termina la categoría: se borran la ronda y los jueces, y se vuelve a elegir el sistema de jueces
  const cerrarCategoria = () => {
    limpiarRonda()
    setJudgeNames(camposVacios())
    changeJudgeSystem(null)
  }

  // Ranking de la mesa: "Siguiente ronda" muestra los 8 mejores; "Finalizar categoría" muestra el podio (o el empate a resolver)
  const rankingMesa = useRankingMesa({ avanzar: avanzarRonda, cerrarResultado, cerrarCategoria })

  const siguienteCompetidor = () => {
    if (confirmar()) cerrarResultado()
  }
  const siguienteRonda = () => {
    if (confirmar()) rankingMesa.siguienteRonda()
  }
  const finalizarCategoria = () => {
    if (confirmar()) rankingMesa.finalizar()
  }

  // ---------------------------------------------------------------- elegir jueces y volver

  // Si quedó una categoría sin cerrar, se pregunta antes de empezar: si no, se mezclarían los competidores
  const elegirSistema = (sistema) => {
    const abierto = leerRanking()
    if (abierto && abierto.cierre !== 'categoria') setDialogo({ tipo: 'categoria', sistema, ranking: abierto })
    else changeJudgeSystem(sistema)
  }
  const continuarCategoria = () => {
    changeJudgeSystem(dialogo.sistema)
    setDialogo(null)
  }
  const empezarCategoriaNueva = () => {
    limpiarRanking()
    limpiarRonda()
    setJudgeNames(camposVacios())
    changeJudgeSystem(dialogo.sistema)
    setDialogo(null)
  }
  const volver = () => {
    if (vigente && !confirm('Hay un resultado sin confirmar y se va a descartar. ¿Volver igual?')) return
    changeJudgeSystem(null)
  }

  // El borrador se guarda en este dispositivo mientras haya una categoría en curso
  useEffect(() => {
    if (!judgeSystem) borrarBorrador(clave)
    else guardarBorrador(clave, { sistema: judgeSystem, kata, competidor: competitor, notas: scores, nombresJueces: judgeNames, calculado })
  }, [clave, judgeSystem, kata, competitor, scores, judgeNames, calculado])

  useAvisoAlSalir(Boolean(vigente))

  return {
    nombreModulo,
    judgeSystem,
    kata,
    setKata,
    competitor,
    setCompetitor,
    scores,
    handleScoreChange,
    judgeNames,
    setJudgeNames,
    juecesSugeridos,
    buscarJueces,
    errors,
    aviso,
    cerrarAviso,
    // resultado
    showResults,
    sinConfirmar: Boolean(vigente),
    verResultado: () => setShowResults(true),
    corregir: () => setShowResults(false),
    // la duración que tenía el cronómetro al calcular (es la que se guarda)
    duracionCalculada: vigente?.duracion ?? null,
    getFinalScore,
    finalScoreAnimado,
    getFilledScoresInOrder,
    isScoreIncluded,
    handleFinalize,
    siguienteCompetidor,
    siguienteRonda,
    finalizarCategoria,
    rankingMesa,
    // "Siguiente ronda" y "Finalizar categoría" desde la ventana del ranking
    puedeAvanzarDesdeRanking: Boolean(judgeSystem) && !vigente && leerRanking()?.modulo === nombreModulo,
    // diálogos
    dialogo,
    cerrarDialogo: () => setDialogo(null),
    cargarComo: mostrarResultado,
    esOtraPersona,
    elegirSistema,
    continuarCategoria,
    empezarCategoriaNueva,
    volver,
  }
}
