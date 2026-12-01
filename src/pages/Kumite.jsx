import { useEffect, useRef, useState } from 'react'
import Header from '../components/Header/Header'
import Footer from '../components/Footer/Footer'
import AreaField from '../components/AreaField/AreaField'
import ResponsableField from '../components/ResponsableField/ResponsableField'
import { leerResponsable } from '../hooks/useResponsableMesa'
import useTorneoAbierto, { MENSAJE_SIN_TORNEO } from '../hooks/useTorneoAbierto'
import Timer from '../components/Timer/Timer'
import Marcador from '../components/Marcador/Marcador'
import { AvisoMesa, SinConfirmar } from '../components/Mesa/Mesa'
import useAuth from '../hooks/useAuth'
import useCountUp from '../hooks/useCountUp'
import useFitToScreen from '../hooks/useFitToScreen'
import useAlturaHeader from '../hooks/useAlturaHeader'
import useAvisoAlSalir from '../hooks/useAvisoAlSalir'
import useEnvioResultado from '../hooks/useEnvioResultado'
import { openPublicDisplay, usePublishLive } from '../hooks/usePublicDisplay'
import { borrarBorrador, claveBorrador, guardarBorrador, leerBorrador } from '../lib/borrador'
import {
  agotarTiempo,
  alternarFalta,
  alternarSalida,
  anularHantei,
  combateNuevo,
  combateSinCargas,
  decidirHantei,
  esCombate,
  esLado,
  iniciarEnchoSen,
  puedeMarcarFalta,
  puedeMarcarSalida,
  puedeSumar,
  reanudarTiempo,
  resultadoDe,
  rivalDe,
  sumarTecnica,
  totalDe,
} from '../lib/kumite'
import '../pages/Kumite.css'

// Duraciones del combate (en milisegundos)
// Relleno vertical total (arriba + abajo) de .kumite-container, en px
const PADDING_VERTICAL_TABLERO = 24
// Hasta cuánto se agranda el tablero en pantallas grandes para llenar el alto
const ESCALA_MAXIMA_TABLERO = 3

const DURACION_COMBATE = 60 * 1000
const DURACION_ENCHO_SEN = 60 * 1000

const NOMBRE_POR_DEFECTO = { shiro: 'SHIRO (BLANCO)', aka: 'AKA (ROJO)' }

// El combate que había quedado sin terminar en este dispositivo, si lo hay
function leerCombateGuardado(clave) {
  const borrador = leerBorrador(clave)
  return borrador && esCombate(borrador.combate) ? borrador : null
}

// `modoKansa`: es el mismo tablero que la Mesa, pero independiente: no publica nada
// para la pantalla pública ni toca el tablero de la Mesa (cada ventana lleva su combate).
// No tiene cronómetro: el fin del tiempo se marca a mano con un botón.
function Kumite({ modoKansa = false, sistemaJueces = null }) {
  // El tablero ocupa el 100 % del alto de la pantalla (debajo del encabezado), sin scroll:
  // se achica si no entra y se agranda si sobra espacio.
  // En tablet y celular se puede pasar a pantalla completa: se ocultan el encabezado y el pie
  const [pantallaCompleta, setPantallaCompleta] = useState(false)
  const alturaHeader = useAlturaHeader(!pantallaCompleta)
  const { contentRef, scale } = useFitToScreen(true, alturaHeader + PADDING_VERTICAL_TABLERO, false, ESCALA_MAXIMA_TABLERO)

  // Si el navegador sale de pantalla completa por su cuenta (Esc, gesto), se vuelve a mostrar el encabezado
  useEffect(() => {
    const alCambiar = () => {
      if (!document.fullscreenElement) setPantallaCompleta(false)
    }
    document.addEventListener('fullscreenchange', alCambiar)
    return () => document.removeEventListener('fullscreenchange', alCambiar)
  }, [])

  // Pide pantalla completa al navegador; donde no existe (iPhone) alcanza con ocultar encabezado y pie
  const alternarPantallaCompleta = () => {
    const entrar = !pantallaCompleta
    setPantallaCompleta(entrar)
    if (entrar) document.documentElement.requestFullscreen?.().catch(() => {})
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
  }

  const { user } = useAuth()
  const clave = claveBorrador(user?.id, modoKansa ? 'kumite-kansa' : 'kumite-mesa')
  const [borrador] = useState(() => leerCombateGuardado(clave))
  const { sinTorneo } = useTorneoAbierto()
  const { aviso, enviar, mostrarError, cerrarAviso } = useEnvioResultado()

  const [categoria, setCategoria] = useState(borrador?.categoria ?? '')
  const [duration, setDuration] = useState(borrador?.duration ?? DURACION_COMBATE)
  const [timerActive, setTimerActive] = useState(false) // un combate recuperado vuelve en pausa
  const [nombres, setNombres] = useState(borrador?.nombres ?? { shiro: '', aka: '' })
  // Todo lo que pasó en el combate. El ganador se calcula a partir de esto (ver lib/kumite.js)
  const [combate, setCombate] = useState(() => borrador?.combate ?? combateNuevo())
  // Kansa guarda con un botón; una vez guardado, el tablero queda bloqueado hasta "Nuevo combate"
  const [guardadoKansa, setGuardadoKansa] = useState(borrador?.guardado ?? false)
  // al recuperar un combate el cartel arranca cerrado: no aparece solo en la pantalla pública
  const [cartelVisible, setCartelVisible] = useState(false)

  const resultado = resultadoDe(combate)
  const ganador = esLado(resultado.ganador) ? resultado.ganador : null
  const porHantei = resultado.motivo === 'hantei'
  // hay ganador pero todavía no está en el Historial: se puede corregir
  const sinConfirmar = ganador !== null && !guardadoKansa

  const cambiarNombre = (competidor, valor) => {
    setNombres((prev) => ({ ...prev, [competidor]: valor }))
  }
  const nombreDe = (competidor) => nombres[competidor].trim() || NOMBRE_POR_DEFECTO[competidor]

  // Puntaje animado que se muestra en el cartel de ganador
  const puntajeGanadorAnimado = useCountUp(ganador ? totalDe(combate, ganador) : 0)

  // Aplica algo que pasó en el combate (una de las acciones de lib/kumite.js)
  const aplicar = (accion) => {
    if (guardadoKansa) return
    const siguiente = accion(combate)
    if (siguiente === combate) return
    const despues = resultadoDe(siguiente)
    setCombate(siguiente)
    // con el combate definido (o por definir) el reloj se detiene
    if (despues.ganador) setTimerActive(false)
    // el cartel se abre cuando aparece un ganador; mientras se corrige de un ganador a otro no salta solo
    if (esLado(despues.ganador) && !ganador) setCartelVisible(true)
    if (!esLado(despues.ganador)) setCartelVisible(false)
  }

  const modificarPunto = (competidor, tipo, valor) => aplicar((c) => sumarTecnica(c, competidor, tipo, valor))
  const modificarFalta = (competidor, fila, columna) => aplicar((c) => alternarFalta(c, competidor, fila, columna))
  const modificarSalida = (competidor, motivo) => aplicar((c) => alternarSalida(c, competidor, motivo))
  const elegirPorHantei = (lado) => aplicar((c) => decidirHantei(c, lado))

  const comenzarEnchoSen = () => {
    aplicar(iniciarEnchoSen)
    setTimerActive(false)
    setDuration(DURACION_ENCHO_SEN)
  }

  // Kansa marca el fin del tiempo y valen las mismas reglas que en la Mesa: gana quien tiene más puntos; con
  // empate se va al Encho-Sen, y si el Encho-Sen termina sin puntos se decide por Hantei. Deshacerlo pide
  // confirmación: el botón queda en el mismo lugar y un doble toque lo anularía sin querer.
  const marcarFinDelTiempo = () => aplicar(agotarTiempo)
  const deshacerFinDelTiempo = () => {
    if (confirm('Se anula el fin del tiempo y el resultado que haya salido de ahí. ¿Seguro?')) aplicar(reanudarTiempo)
  }

  // Control de cronómetro
  const controlTimer = (accion) => {
    if (accion === 'start') {
      // con 00:00 no hay nada que correr, y con el combate definido el reloj queda detenido
      if (duration > 0 && !resultado.ganador) setTimerActive(true)
    } else if (accion === 'pause') {
      setTimerActive(false)
    } else if (accion === 'reset') {
      if (guardadoKansa) return
      if (combate.tiempoAgotado && !confirm('El tiempo ya terminó. Si reiniciás el reloj se anula el resultado por tiempo. ¿Seguro?')) return
      setTimerActive(false)
      setDuration(combate.enchoSen ? DURACION_ENCHO_SEN : DURACION_COMBATE)
      aplicar(reanudarTiempo)
    }
  }

  // Atajos de teclado: Espacio = iniciar/pausar, R = reiniciar el cronómetro.
  // Se ignoran al escribir en un campo (nombres, categoría) y con Ctrl/Alt/Cmd
  // (por ejemplo Ctrl+R recarga la página).
  // El foco vive en el botón Iniciar/Pausar: al abrir la página y después de
  // tocar cualquier otro botón (puntos, faltas, etc.) vuelve ahí.
  const botonInicioRef = useRef(null)
  useEffect(() => {
    const enfocarInicio = () => botonInicioRef.current?.focus({ preventScroll: true })
    enfocarInicio()
    const onClick = (e) => {
      if (e.target instanceof Element && e.target.closest('button')) enfocarInicio()
    }
    window.addEventListener('click', onClick)
    return () => window.removeEventListener('click', onClick)
  }, [])

  const timerRef = useRef({ controlTimer, timerActive })
  useEffect(() => {
    timerRef.current = { controlTimer, timerActive }
  })
  useEffect(() => {
    if (modoKansa) return undefined // Kansa no tiene cronómetro
    const escribiendoEnCampo = (e) => {
      const t = e.target
      return (
        t instanceof HTMLElement &&
        (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
      )
    }
    const atajoDe = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || escribiendoEnCampo(e)) return null
      if (e.code === 'Space') return 'alternar'
      if (e.key.toLowerCase() === 'r') return 'reset'
      return null
    }
    const onKeyDown = (e) => {
      const atajo = atajoDe(e)
      if (!atajo) return
      e.preventDefault() // evita el scroll de la página con Espacio
      if (e.repeat) return
      const { controlTimer: control, timerActive: activo } = timerRef.current
      control(atajo === 'alternar' ? (activo ? 'pause' : 'start') : 'reset')
    }
    // Si un botón tiene el foco, Espacio lo "clickearía" al soltar la tecla
    const onKeyUp = (e) => {
      if (e.code === 'Space' && atajoDe(e)) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [modoKansa])

  // Deja el combate listo para uno nuevo (puntajes, faltas, nombres, timer y resultado)
  const resetCombate = () => {
    setCombate(combateNuevo())
    setNombres({ shiro: '', aka: '' })
    setGuardadoKansa(false)
    setCartelVisible(false)
    setTimerActive(false)
    setDuration(DURACION_COMBATE)
  }

  // Confirma el resultado: recién acá va al Historial (antes se puede corregir todo lo que haga falta).
  // Sin conexión queda en este dispositivo y se envía cuando vuelve internet.
  const confirmarCombate = () => {
    if (!sinConfirmar) return
    // sin torneo abierto no se guarda nada (la base también lo rechaza); el combate queda en pantalla
    if (sinTorneo) {
      mostrarError(MENSAJE_SIN_TORNEO)
      return
    }
    enviar('kumite', {
      categoria,
      nombreShiro: nombreDe('shiro'),
      nombreAka: nombreDe('aka'),
      shiroTotal: totalDe(combate, 'shiro'),
      akaTotal: totalDe(combate, 'aka'),
      ganador: nombreDe(ganador),
      ladoGanador: ganador,
      faltas: combate.faltas,
      salida: combate.salida,
      enchoSen: combate.enchoSen,
      hantei: porHantei,
      combatePrevio: combate.combatePrevio,
      origen: modoKansa ? 'kansa' : 'mesa',
      duracionRestanteMs: modoKansa ? null : duration, // Kansa no lleva el reloj
      responsableMesa: leerResponsable().trim(),
      sistemaJueces,
      guardadoEn: new Date().toISOString(),
    })
    if (modoKansa) setGuardadoKansa(true)
    else resetCombate()
  }

  // Empieza otro combate SIN guardar el actual (si hay algo cargado, pregunta antes)
  const descartarCombate = (pregunta) => {
    const nadaQuePerder = guardadoKansa || (combateSinCargas(combate) && !nombres.shiro && !nombres.aka)
    if (nadaQuePerder || confirm(pregunta)) resetCombate()
  }
  const cancelarCombate = () => descartarCombate('El combate no se va a guardar. ¿Seguro que querés cancelarlo?')
  // con un ganador sin confirmar, "Nuevo combate" muestra el cartel para confirmarlo
  const nuevoCombate = () => {
    if (sinConfirmar) setCartelVisible(true)
    else descartarCombate('El combate actual no se va a guardar. ¿Empezar uno nuevo?')
  }

  // El combate en curso se guarda en este dispositivo: sobrevive a recargar o pasar por otro módulo.
  // Con el reloj corriendo se anota de a un segundo, para no escribir 30 veces por segundo.
  const duracionDelBorrador = timerActive ? Math.ceil(duration / 1000) * 1000 : duration
  useEffect(() => {
    const vacio =
      !categoria && !nombres.shiro && !nombres.aka && combateSinCargas(combate) && duracionDelBorrador === DURACION_COMBATE
    if (vacio) borrarBorrador(clave)
    else guardarBorrador(clave, { categoria, nombres, combate, duration: duracionDelBorrador, guardado: guardadoKansa })
  }, [clave, categoria, nombres, combate, duracionDelBorrador, guardadoKansa])

  useAvisoAlSalir(sinConfirmar)

  // Publica el marcador en vivo para la pantalla pública (segundo monitor)
  usePublishLive({
    tipo: 'kumite',
    categoria,
    duration,
    enchoSen: combate.enchoSen,
    hantei: resultado.ganador === 'hantei',
    // el cartel de ganador se refleja en la pantalla pública mientras esté abierto
    ganador: cartelVisible ? ganador : null,
    porHantei,
    shiro: { nombre: nombres.shiro.trim(), total: totalDe(combate, 'shiro'), faltas: combate.faltas.shiro },
    aka: { nombre: nombres.aka.trim(), total: totalDe(combate, 'aka'), faltas: combate.faltas.aka },
  }, !modoKansa)

  const marcador = (lado, titulo, color) => (
    <Marcador
      titulo={titulo}
      tipo={lado}
      puntos={combate.tecnicas[lado]}
      total={totalDe(combate, lado)}
      onModificar={modificarPunto}
      faltas={combate.faltas[lado]}
      faltasHeredadas={combate.heredadas[lado]}
      onFalta={modificarFalta}
      nombre={nombres[lado]}
      onNombreChange={cambiarNombre}
      salida={combate.salida?.competidor === lado ? combate.salida.motivo : null}
      onSalida={modificarSalida}
      bloqueado={guardadoKansa}
      sumarBloqueado={!puedeSumar(combate)}
      faltaBloqueada={(fila, columna) => !puedeMarcarFalta(combate, lado, fila, columna)}
      salidaBloqueada={(motivo) => !puedeMarcarSalida(combate, lado, motivo)}
      color={color}
    />
  )

  const campoCategoria = (
    <div className="categoria-field">
      <label>CATEGORÍA</label>
      <input
        type="text"
        value={categoria}
        onChange={(e) => setCategoria(e.target.value)}
        placeholder="Nombre de la categoría"
        disabled={guardadoKansa}
      />
    </div>
  )

  return (
    <>
      {!pantallaCompleta && <Header />}
      <main className="kumite-container" style={{ height: `calc(100dvh - ${alturaHeader}px)` }}>
        <button
          type="button"
          className="btn-display btn-pantalla-completa"
          onClick={alternarPantallaCompleta}
          title={pantallaCompleta ? 'Salir de pantalla completa' : 'Pantalla completa'}
          aria-label={pantallaCompleta ? 'Salir de pantalla completa' : 'Pantalla completa'}
        >
          {pantallaCompleta ? '⤡' : '⤢'}
        </button>

        {!modoKansa && (
          <button
            type="button"
            className="btn-display"
            onClick={openPublicDisplay}
            title="Abrir la pantalla pública para el segundo monitor"
          >
            🖥️ Pantalla pública
          </button>
        )}

        <div
          className="kumite-wrapper"
          ref={contentRef}
          style={{
            // al achicar el tablero se ensancha lo mismo para seguir ocupando todo el ancho
            width: `${100 / scale}%`,
            maxWidth: 'none',
            transform: `scale(${scale})`,
            // si se agranda, la caja queda centrada y crece desde el centro; si se achica, ocupa todo el ancho
            transformOrigin: scale >= 1 ? 'top center' : 'top left',
          }}
        >
          {/* Header del Kumite */}
          {!modoKansa && (
            <div className="kumite-header">
              <Timer
                duration={duration}
                setDuration={setDuration}
                timerActive={timerActive}
                controlTimer={controlTimer}
                onTimeUp={() => aplicar(agotarTiempo)}
                onEditar={(ms) => ms > 0 && aplicar(reanudarTiempo)}
              />
            </div>
          )}

          {/* Sección de Categoría y cronómetro (Kansa no tiene reloj: marca a mano que el tiempo terminó) */}
          {modoKansa ? (
            <div className="kumite-controls">
              {campoCategoria}

              <div className="timer-buttons">
                {combate.tiempoAgotado ? (
                  <button type="button" onClick={deshacerFinDelTiempo} className="btn-timer btn-reset" disabled={guardadoKansa}>
                    DESHACER FIN DEL TIEMPO
                  </button>
                ) : (
                  // con el combate ya definido (puntos, descalificación o salida) el tiempo no cambia nada
                  <button type="button" onClick={marcarFinDelTiempo} className="btn-timer btn-fin-tiempo" disabled={guardadoKansa || Boolean(resultado.ganador)}>
                    TERMINÓ EL TIEMPO
                  </button>
                )}
              </div>

              {combate.enchoSen && <div className="encho-sen-badge">ENCHO-SEN</div>}
            </div>
          ) : (
            <div className="kumite-controls">
              <AreaField variante="campo" />
              <ResponsableField variante="campo" />
              {campoCategoria}

              <div className="timer-buttons">
                {/* Un solo botón: inicia o pausa según el estado del cronómetro */}
                <button
                  ref={botonInicioRef}
                  onClick={() => controlTimer(timerActive ? 'pause' : 'start')}
                  className={`btn-timer ${timerActive ? 'btn-pause' : 'btn-start'}`}
                  title={timerActive ? 'Pausar (Espacio)' : 'Iniciar (Espacio)'}
                  disabled={!timerActive && (duration <= 0 || Boolean(resultado.ganador))}
                >
                  {timerActive ? 'PAUSAR' : 'INICIAR'}
                </button>
                <button
                  onClick={() => controlTimer('reset')}
                  className="btn-timer btn-reset"
                  title="Reiniciar (R)"
                >
                  REINICIAR
                </button>
              </div>

              {combate.enchoSen && <div className="encho-sen-badge">ENCHO-SEN</div>}
            </div>
          )}

          {/* Empate al terminar el tiempo: se define en el Encho-Sen */}
          {resultado.ganador === 'empate' && (
            <div className="resultado-banner resultado-empate">
              <span>¡EMPATE! Se define en el Encho-Sen: gana el primer punto.</span>
              <button className="btn-encho-sen" onClick={comenzarEnchoSen}>
                INICIAR ENCHO-SEN
              </button>
            </div>
          )}

          {/* Terminó el Encho-Sen sin puntos: deciden los jueces */}
          {resultado.ganador === 'hantei' && (
            <div className="resultado-banner resultado-hantei" role="status">
              <span className="hantei-titulo">RESULTADO POR HANTEI</span>
              <span>¿Quién ganó según los jueces?</span>
              <button className="btn-hantei btn-hantei-shiro" onClick={() => elegirPorHantei('shiro')}>
                Gana {nombreDe('shiro')}
              </button>
              <button className="btn-hantei btn-hantei-aka" onClick={() => elegirPorHantei('aka')}>
                Gana {nombreDe('aka')}
              </button>
            </div>
          )}

          {sinConfirmar && !cartelVisible && (
            <SinConfirmar onVer={() => setCartelVisible(true)}>
              Gana {nombreDe(ganador)}
              {porHantei ? ' por Hantei' : ''}
            </SinConfirmar>
          )}
          {guardadoKansa && !cartelVisible && (
            <div className="mesa-aviso mesa-aviso-ok" role="status">
              Combate guardado. Tocá NUEVO COMBATE para seguir.
            </div>
          )}
          {!cartelVisible && <AvisoMesa aviso={aviso} onCerrar={cerrarAviso} />}

          {/* Marcadores */}
          <div className="kumite-marcadores">
            {marcador('shiro', 'SHIRO (BLANCO)', 'blue')}
            {marcador('aka', 'AKA (ROJO)', 'red')}
          </div>

          {/* Botones finales */}
          {/* En pantalla completa no se muestran Cancelar ni Nuevo combate */}
          {!pantallaCompleta && (
          <div className="kumite-footer">
            <button
              onClick={cancelarCombate}
              className="btn-cancelar"
            >
              CANCELAR
            </button>
            <button
              onClick={nuevoCombate}
              className="btn-guardar"
            >
              NUEVO COMBATE
            </button>
          </div>
          )}
        </div>

        {/* Cartel de ganador */}
        {ganador && cartelVisible && (
          <div
            className="resultado-overlay"
            onClick={() => setCartelVisible(false)}
          >
            <div
              className={`resultado-board ${ganador === 'shiro' ? 'marcador-blue' : 'marcador-red'}`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="resultado-close"
                onClick={() => setCartelVisible(false)}
                aria-label="Cerrar"
              >
                &times;
              </button>

              <div className="resultado-ganador-label">🏆 GANADOR</div>
              {porHantei && <div className="resultado-por-hantei">Resultado por Hantei</div>}
              <div className="resultado-nombre-badge">{nombreDe(ganador)}</div>

              <div className="resultado-cards">
                <div className="resultado-card">
                  <div className="resultado-card-icono">🏆</div>
                  <div className="resultado-card-label">Puntaje Final</div>
                  <div className="resultado-card-valor">{Math.round(puntajeGanadorAnimado)}</div>
                </div>
              </div>

              <p className="resultado-vs">
                vs {nombreDe(rivalDe(ganador))}: {totalDe(combate, rivalDe(ganador))}
              </p>

              <AvisoMesa aviso={aviso} onCerrar={cerrarAviso} />

              <div className="resultado-acciones">
                {!modoKansa && (
                  <button className="btn-save" onClick={confirmarCombate}>
                    ✅ Confirmar y nuevo combate
                  </button>
                )}
                {modoKansa && !guardadoKansa && (
                  <button className="btn-save" onClick={confirmarCombate}>
                    💾 Guardar en Historial
                  </button>
                )}
                {modoKansa && (
                  <button className="btn-new" onClick={() => descartarCombate('El combate no se guardó en el Historial. ¿Empezar uno nuevo igual?')}>
                    ➕ Nuevo Combate
                  </button>
                )}
                {porHantei && !guardadoKansa && (
                  <button className="btn-corregir" onClick={() => aplicar(anularHantei)}>
                    Cambiar decisión de Hantei
                  </button>
                )}
                {!guardadoKansa && (
                  <button className="btn-corregir" onClick={() => setCartelVisible(false)}>
                    ✏️ Corregir
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
      {!pantallaCompleta && <Footer />}
    </>
  )
}

export default Kumite;
