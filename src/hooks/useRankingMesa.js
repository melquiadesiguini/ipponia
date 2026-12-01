import { useState } from 'react'
import { empatesDeRonda, leerRanking, limpiarRanking, marcarCierre, resultadoDeCategoria } from '../lib/ranking'

// Lo que hace la mesa (Kata, Kobudo y Destreza) con el ranking al tocar sus botones.
//   avanzar()          sube el número de ronda
//   cerrarResultado()  cierra el cartel del resultado y deja el formulario vacío (pasa a "entre competidores")
//   cerrarCategoria()  termina la categoría: borra la ronda y los jueces
//
// Devuelve:
//   vista         lo que la mesa tiene que mostrar: null o
//                 { tipo: 'parcial' | 'quitar' | 'ronda' | 'empate-ronda' | 'empate' | 'categoria', ranking }
//   verRanking()  "Ver ranking" mientras se arma (los 8 mejores)
//   siguienteRonda()   avanza la ronda y muestra los 8 mejores de la que terminó (también en la pantalla pública).
//                      Con un empate entre los 8 mejores no avanza: muestra el empate para desempatar
//   finalizar()        con empate en el podio no cierra: muestra el empate para desempatar. Si no, muestra el podio
//                      (3 mejores) y pide confirmar. Sin puntajes cargados, cierra la categoría directamente.
//   confirmarCategoria()  cierra la categoría y borra el ranking: el podio sale de la pantalla pública
//   pedirQuitar()      desde "Ver ranking": pide confirmación antes de quitarlo (ejemplos o cargas con errores)
//   cancelarQuitar()   vuelve a "Ver ranking" sin borrar nada
//   quitarRanking()    borra el ranking de la mesa y de la pantalla pública; la categoría, la ronda y los jueces siguen
//   cerrarVista()      cierra la ventana; si era el podio, la categoría sigue abierta
export default function useRankingMesa({ avanzar, cerrarResultado, cerrarCategoria }) {
  const [vista, setVista] = useState(null)

  const mostrar = (tipo, cierre) => {
    marcarCierre(cierre) // la pantalla pública lo muestra igual que la mesa
    setVista({ tipo, ranking: leerRanking() })
  }

  const verRanking = () => {
    const ranking = leerRanking()
    if (ranking) setVista({ tipo: 'parcial', ranking })
  }

  return {
    vista,
    hayRanking: leerRanking() !== null,
    verRanking,
    pedirQuitar: () => setVista((actual) => actual && { ...actual, tipo: 'quitar' }),
    cancelarQuitar: verRanking,
    quitarRanking: () => {
      limpiarRanking() // la pantalla pública se entera sola y deja de mostrarlo
      setVista(null)
    },
    siguienteRonda: () => {
      const hayPuntajes = leerRanking() !== null
      if (empatesDeRonda(leerRanking()).length > 0) {
        cerrarResultado()
        mostrar('empate-ronda', 'empate')
        return
      }
      avanzar()
      cerrarResultado()
      if (hayPuntajes) mostrar('ronda', 'ronda')
    },
    finalizar: () => {
      const { estado } = resultadoDeCategoria(leerRanking())
      if (estado === 'vacio') {
        cerrarCategoria()
        return
      }
      cerrarResultado() // sin el cartel del competidor, la pantalla pública muestra el ranking
      if (estado === 'empate') mostrar('empate', 'empate')
      else mostrar('categoria', 'categoria')
    },
    confirmarCategoria: () => {
      cerrarCategoria()
      limpiarRanking() // la entrega de premios terminó: el podio sale de la pantalla pública
      setVista(null)
    },
    cerrarVista: () => {
      if (vista?.tipo === 'categoria') marcarCierre(null) // no se confirmó: la categoría sigue abierta
      setVista(null)
    },
  }
}
