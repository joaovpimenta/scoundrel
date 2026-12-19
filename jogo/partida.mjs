import { aplicar, embaralhar, iniciar, mesa } from './motor.mjs'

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

// Guardar só a distribuição e as escolhas. Ao retomar, o motor reconstitui
// vida, pilha, descarte, cota de cura e placar, sem confiar em totais salvos.
export function partida(ordem = embaralhar()) {
  let estado = iniciar(ordem)
  const registro = { versao: 1, ordem: [...ordem], jogadas: [] }
  return {
    mesa: () => mesa(estado),
    salvar: () => JSON.stringify({ ...registro, sala: estado.sala }),
    organizar(sala) {
      estado = ordenar(estado, sala)
    },
    jogar(comando) {
      const resultado = aplicar(estado, comando)
      if (!resultado.ok) return resultado
      const { acao, carta } = comando
      registro.jogadas.push({ sala: estado.sala, acao, carta })
      estado = resultado.estado
      return { ok: true, eventos: resultado.eventos }
    },
  }
}

export function retomar(texto) {
  const { versao, ordem, jogadas, sala } = JSON.parse(texto)
  // No máximo 14 fugas intercaladas com as 14 salas comuns.
  if (versao !== 1 || !Array.isArray(ordem) || !Array.isArray(jogadas) || jogadas.length > 58) {
    throw new Error('Partida incompatível')
  }
  const jogo = partida(ordem)
  for (const [revisao, passo] of jogadas.entries()) {
    jogo.organizar(passo.sala)
    const resultado = jogo.jogar({ revisao, acao: passo.acao, carta: passo.carta })
    if (!resultado.ok) throw new Error(resultado.motivo)
  }
  jogo.organizar(sala)
  return jogo
}
