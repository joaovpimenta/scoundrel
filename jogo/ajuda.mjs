import { carta, opcoes, previa } from './motor.mjs'

function descrever(mesa, opcao) {
  const { comando, efeito, motivo } = opcao
  const { acao, carta: id } = comando
  const rotulo = {
    fugir: 'Fugir',
    comArma: mesa.arma ? `Usar ${mesa.arma}` : 'Usar arma',
    semArma: 'Sem arma',
    equipar: mesa.arma ? `Trocar ${mesa.arma} por ${id}` : `Equipar ${id}`,
    beber: `Usar ${id}`,
    descartar: 'Descartar sem cura',
  }[acao]
  if (!opcao.ok) return { ...opcao, rotulo, descricao: motivo }

  let descricao
  switch (acao) {
    case 'fugir':
      descricao = 'Ao fugir, devolva as quatro cartas ao fundo do monte na ordem de leitura da sala. Enfrente a próxima sala.'
      break
    case 'comArma':
    case 'semArma':
      descricao = `${efeito.dano} de dano. Você fica com ${efeito.vida} de vida.`
      if (efeito.fase === 'derrota') descricao += ' Derrota.'
      else if (efeito.limite === 1) descricao += ' Esta arma não poderá enfrentar mais nenhum monstro.'
      else if (efeito.limite) descricao += ` A arma aceita força até ${efeito.limite}.`
      else if (mesa.arma) descricao += ' A arma segue sem limite.'
      break
    case 'equipar':
      descricao = mesa.arma
        ? 'A arma anterior e toda a pilha vão para o descarte. A nova arma começa sem limite.'
        : 'A arma começa sem limite de força.'
      break
    case 'beber':
      descricao = efeito.cura
        ? `Recupere ${efeito.cura}. Você fica com ${efeito.vida} de vida.`
        : 'Vida cheia. Usar a carta consome a cura desta sala mesmo sem recuperar vida.'
      break
    case 'descartar':
      descricao = 'Você gasta uma escolha e descarta a poção sem recuperar vida.'
      break
  }
  if (efeito.bonus) descricao += ` Com 20 de vida, a última poção dá ${efeito.bonus} pontos de bônus.`
  if (efeito.fase === 'vitoria') descricao += ' Vitória!'
  return { ...opcao, rotulo, descricao }
}

function dicasDeCombate(mesa, alvo, ataques) {
  const dicas = []
  const [armado, livre] = ataques
  const menorDano = armado.ok ? armado.efeito.dano : livre.efeito.dano
  const metodo = armado.ok ? `com ${mesa.arma}` : 'sem arma'
  for (const id of mesa.sala) {
    if (carta(id)?.tipo === 'pocao' && !mesa.pocaoUsada && menorDano >= mesa.vida) {
      const [bebida] = opcoes(mesa, id)
      if (bebida.efeito.vida > menorDano) {
        dicas.push(`Use ${id} para ficar com ${bebida.efeito.vida} de vida. Depois, enfrente ${alvo} ${metodo} para sobreviver.`)
      }
    }
    if (carta(id)?.tipo !== 'arma') continue
    const [troca] = opcoes(mesa, id)
    const equipada = { ...mesa, arma: troca.efeito.arma, pilha: troca.efeito.pilha, limite: null }
    const [ataque] = opcoes(equipada, alvo)
    const { dano } = ataque.efeito
    if (dano < menorDano) {
      const risco = ataque.efeito.fase === 'derrota' ? ' Ainda seria uma derrota.' : ''
      dicas.push(`Se equipar ${id} primeiro, enfrentará ${alvo} com ${dano} de dano.${risco}`)
    }
  }
  return dicas
}

// Recebe apenas a visão pública. A seleção pertence à interface.
export function ajuda(mesa, id) {
  const comando = { acao: 'fugir', revisao: mesa.revisao }
  const fuga = descrever(mesa, { comando, ...previa(mesa, comando) })
  if (mesa.fase !== 'jogando') {
    const orientacao = mesa.fase === 'vitoria' ? 'Vitória! Você superou a masmorra.' : 'Derrota. Sua vida chegou a zero.'
    return { orientacao, opcoes: [], fuga, dicas: [] }
  }
  if (mesa.podeAvancar) {
    const orientacao = 'Sala concluída. Abra a próxima sala ou desfaça uma jogada antes de avançar.'
    return { orientacao, opcoes: [], fuga, dicas: [] }
  }
  const quantidade = mesa.restantes === 1 ? '1 escolha' : `${mesa.restantes} escolhas`
  const orientacao = mesa.final
    ? `Última sala. Resolva todas as cartas. Resta${mesa.restantes === 1 ? '' : 'm'} ${quantidade}.`
    : `Você tem ${quantidade}. Deixe uma carta para a próxima sala.`
  const opcoesDaCarta = opcoes(mesa, id).map(o => descrever(mesa, o))
  const dicas = []
  if (!opcoesDaCarta.length) {
    dicas.push('Toque em um monstro para comparar os ataques. Copas e ouros são usados na hora.')
  } else if (carta(id).tipo === 'monstro') {
    dicas.push(...dicasDeCombate(mesa, id, opcoesDaCarta))
  }
  return { orientacao, opcoes: opcoesDaCarta, fuga, dicas }
}
