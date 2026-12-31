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
  return criarPartida(ordem)
}

function criarPartida(ordem, registro) {
  const estados = [iniciar(ordem)]
  const inicial = [...ordem]
  const jogadas = []
  let posicao = 0

  function naSalaAtual(indice) {
    return estados[indice]?.numero === estados[posicao].numero
  }

  function registrar(passo, estado) {
    // Só uma mudança aceita substitui as ações desfeitas.
    jogadas.length = posicao
    estados.length = posicao + 1
    jogadas.push(passo)
    estados.push(estado)
    posicao++
  }

  const jogo = {
    mesa: () => mesa(estados[posicao]),
    salvar: () => JSON.stringify({
      versao: 3, ordem: inicial, jogadas, posicao, sala: estados[posicao].sala,
    }),
    get podeDesfazer() { return naSalaAtual(posicao - 1) },
    get podeRefazer() { return naSalaAtual(posicao + 1) },
    desfazer() {
      if (!jogo.podeDesfazer) return false
      posicao--
      return true
    },
    refazer() {
      if (!jogo.podeRefazer) return false
      posicao++
      return true
    },
    organizar(sala) {
      const atual = estados[posicao]
      if (mesmaSala(sala, atual.sala)) return false
      if (atual.fase !== 'jogando') throw new Error('A partida terminou')
      if (mesa(atual).podeAvancar) throw new Error('A sala já foi concluída')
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
  if (registro) {
    // Validar toda a sequência antes de restaurar a posição salva. Nas versões
    // antigas a terceira escolha incluía a compra da sala seguinte.
    const { versao, sala } = registro
    let posicaoSalva = 0
    function reproduzir(acao, carta) {
      const resultado = jogo.jogar({ revisao: estados[posicao].revisao, acao, carta })
      if (!resultado.ok) throw new Error(resultado.motivo)
    }
    for (const [i, passo] of registro.jogadas.entries()) {
      if (versao === 1) jogo.organizar(passo.sala)
      if (versao >= 2 && passo.acao === 'organizar') {
        if (!jogo.organizar(passo.sala)) throw new Error('Movimento inválido')
      } else {
        if (versao < 3 && passo.acao === 'avancar') throw new Error('Partida incompatível')
        reproduzir(passo.acao, passo.carta)
        if (versao < 3 && jogo.mesa().podeAvancar) reproduzir('avancar')
      }
      if (i + 1 === registro.posicao) posicaoSalva = posicao
    }
    if (versao === 1) {
      jogo.organizar(sala)
    } else {
      posicao = posicaoSalva
      if (!mesmaSala(sala, estados[posicao].sala)) throw new Error('Sala incompatível com o histórico')
      // Uma gravação antiga pode incluir uma fuga ou passagem desfeita.
      const limite = estados.findIndex((_, i) => i > posicao && !naSalaAtual(i))
      if (limite !== -1) {
        if (versao === 3) throw new Error('Histórico de outra sala')
        estados.length = limite
        jogadas.length = limite - 1
      }
    }
  }
  return jogo
}

export function retomar(texto) {
  const registro = JSON.parse(texto)
  const { versao, ordem, jogadas, posicao } = registro
  if (![1, 2, 3].includes(versao) || !Array.isArray(ordem) || !Array.isArray(jogadas)) {
    throw new Error('Partida incompatível')
  }
  if (versao >= 2 && (!Number.isInteger(posicao) || posicao < 0 || posicao > jogadas.length)) {
    throw new Error('Posição inválida')
  }
  return criarPartida(ordem, registro)
}
