import { aplicar, embaralhar, iniciar, mesa } from './motor.mjs'

function mesmaSala(sala, outra) {
  return Array.isArray(sala) && sala.length === 4 && sala.every((id, i) => id === outra[i])
}

// A ordem visual também determina quais cartas voltam ao fundo numa fuga.
function ordenar(estado, sala) {
  if (!Array.isArray(sala) || sala.length !== 4) throw new Error('Sala inválida')
  const disponiveis = [...estado.sala]
  for (const id of sala) {
    const posicao = disponiveis.indexOf(id)
    if (posicao < 0) throw new Error('A sala mudou')
    disponiveis.splice(posicao, 1)
  }
  return { ...estado, sala: [...sala] }
}

// O motor produz novos estados sem alterar os anteriores. Em memória, basta
// andar entre eles. No navegador, gravamos só as ações e a posição atual.
export function partida(ordem = embaralhar()) {
  const estados = [iniciar(ordem)]
  const inicial = [...ordem]
  const jogadas = []
  let posicao = 0

  function registrar(passo, estado) {
    // Só uma mudança aceita substitui as ações desfeitas.
    jogadas.length = posicao
    estados.length = posicao + 1
    jogadas.push(passo)
    estados.push(estado)
    posicao++
  }

  return {
    mesa: () => mesa(estados[posicao]),
    salvar: () => JSON.stringify({
      versao: 2, ordem: inicial, jogadas, posicao, sala: estados[posicao].sala,
    }),
    get podeDesfazer() { return posicao > 0 },
    get podeRefazer() { return posicao < jogadas.length },
    desfazer() {
      if (!posicao) return false
      posicao--
      return true
    },
    refazer() {
      if (posicao === jogadas.length) return false
      posicao++
      return true
    },
    organizar(sala) {
      const atual = estados[posicao]
      if (mesmaSala(sala, atual.sala)) return false
      if (atual.fase !== 'jogando') throw new Error('A partida terminou')
      const novo = ordenar(atual, sala)
      registrar({ acao: 'organizar', sala: novo.sala }, novo)
      return true
    },
    jogar(comando) {
      const resultado = aplicar(estados[posicao], comando)
      if (!resultado.ok) return resultado
      const { acao, carta } = comando
      registrar({ acao, carta }, resultado.estado)
      return { ok: true, eventos: resultado.eventos }
    },
  }
}

export function retomar(texto) {
  const { versao, ordem, jogadas, posicao, sala } = JSON.parse(texto)
  if (![1, 2].includes(versao) || !Array.isArray(ordem) || !Array.isArray(jogadas)) {
    throw new Error('Partida incompatível')
  }
  if (versao === 2 && (!Number.isInteger(posicao) || posicao < 0 || posicao > jogadas.length)) {
    throw new Error('Posição inválida')
  }
  const jogo = partida(ordem)
  let revisao = 0
  for (const passo of jogadas) {
    // A versão 1 guardava as posições antes de cada escolha.
    if (versao === 1) jogo.organizar(passo.sala)
    else if (passo.acao === 'organizar') {
      if (!jogo.organizar(passo.sala)) throw new Error('Movimento inválido')
      continue
    }
    // No máximo 44 escolhas e 14 fugas. Mover cartas não gasta uma escolha.
    if (revisao >= 58) throw new Error('Partida incompatível')
    const resultado = jogo.jogar({ revisao, acao: passo.acao, carta: passo.carta })
    if (!resultado.ok) throw new Error(resultado.motivo)
    revisao++
  }
  if (versao === 1) {
    jogo.organizar(sala)
  } else {
    // Validar também as ações que ainda podem ser refeitas.
    for (let i = jogadas.length; i > posicao; i--) jogo.desfazer()
    if (!mesmaSala(sala, jogo.mesa().sala)) throw new Error('Sala incompatível com o histórico')
  }
  return jogo
}
