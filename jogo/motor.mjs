import { carta, embaralhar, validarOrdem } from './cartas.mjs'
export { baralho, carta, embaralhar } from './cartas.mjs'

export function iniciar(ordem = embaralhar()) {
  validarOrdem(ordem)
  return {
    versao: 1, revisao: 0, fase: 'jogando', vida: 20,
    numero: 1, sala: ordem.slice(0, 4), monte: ordem.slice(4),
    descarte: [], arma: null, pilha: [], ultimo: null,
    resolvidas: 0, pocaoUsada: false, fugiu: false, final: false,
  }
}

function progresso(estado) {
  const fatal = estado.fase === 'derrota' ? estado.ultimo.carta : null
  const monstros = [...estado.descarte, ...estado.pilha].filter(id =>
    id !== fatal && carta(id).tipo === 'monstro')
  return {
    abates: monstros.length, total: 26,
    forca: monstros.reduce((soma, id) => soma + carta(id).valor, 0),
  }
}

function bonusFinal(fase, vida, id) {
  if (fase !== 'vitoria' || vida !== 20) return 0
  const ultima = carta(id)
  return ultima.tipo === 'pocao' ? ultima.valor : 0
}

function placar(estado) {
  if (estado.fase === 'jogando') return null
  const { vida, ultimo } = estado
  const bonus = bonusFinal(estado.fase, vida, ultimo.carta)
  // D4: o monstro do golpe fatal já saiu da sala antes da pontuação.
  const penalidade = estado.fase === 'derrota'
    ? [...estado.sala, ...estado.monte]
      .filter(id => carta(id)?.tipo === 'monstro')
      .reduce((soma, id) => soma + carta(id).valor, 0)
    : 0
  return { vida, bonus, penalidade, pontos: vida + bonus - penalidade }
}

// D1: o limite inclusivo depende só do último abate com esta arma.
function limiteDaPilha(pilha) {
  return pilha.length ? carta(pilha.at(-1)).valor - 1 : null
}

function salaConcluida(estado) {
  return estado.fase === 'jogando' && !estado.final && estado.resolvidas === 3
}

export function mesa(estado) {
  const { revisao, fase, vida, numero, sala, monte, descarte, arma, pilha,
    resolvidas, pocaoUsada, fugiu, final } = estado
  return {
    revisao, fase, vida, numero, sala: [...sala], monte: monte.length, descarte: descarte.length,
    arma, pilha: [...pilha], limite: limiteDaPilha(pilha),
    resolvidas, pocaoUsada, fugiu, final, podeAvancar: salaConcluida(estado),
    restantes: fase !== 'jogando' ? 0 : final ? sala.filter(Boolean).length : 3 - resolvidas,
    progresso: progresso(estado), placar: placar(estado),
  }
}

function bloquear(codigo, motivo) {
  return { ok: false, codigo, motivo }
}

function preverFuga(estado) {
  if (estado.final) return bloquear('ultima_sala', 'Resolva todas as cartas da última sala.')
  if (estado.resolvidas) return bloquear('sala_iniciada', 'Você já fez uma escolha nesta sala.')
  if (estado.fugiu) return bloquear('fuga_seguida', 'Você fugiu da sala anterior. Enfrente esta.')
  return { ok: true, efeito: { acao: 'fugir', devolvidas: [...estado.sala] } }
}

export function previa(estado, comando) {
  if (estado.fase !== 'jogando') return bloquear('encerrada', 'A partida terminou.')
  if (comando?.revisao !== estado.revisao) return bloquear('revisao', 'A mesa mudou. Escolha de novo.')
  const { acao, carta: id } = comando
  if (acao === 'avancar' && id === undefined) {
    return salaConcluida(estado)
      ? { ok: true, efeito: { acao } }
      : bloquear('sem_passagem', 'Complete as três escolhas de uma sala comum para avançar.')
  }
  if (salaConcluida(estado)) {
    return bloquear('sala_concluida', 'Abra a próxima sala ou desfaça a última jogada.')
  }
  if (acao === 'fugir' && id === undefined) return preverFuga(estado)
  const alvo = carta(id)
  if (!alvo || !estado.sala.includes(id)) return bloquear('ausente', 'Escolha uma carta aberta na sala.')
  const efeito = {
    acao, carta: id, dano: 0, cura: 0, usouPocao: false,
    arma: estado.arma, pilha: [...estado.pilha], descartadas: [],
  }
  if (alvo.tipo === 'pocao' && (acao === 'beber' || acao === 'descartar')) {
    if (estado.pocaoUsada && acao === 'beber') {
      return bloquear('cota', 'Você já usou uma poção nesta sala. Só pode descartá-la sem cura.')
    }
    if (!estado.pocaoUsada && acao === 'descartar') {
      return bloquear('primeira_pocao', 'A primeira poção escolhida é usada mesmo com a vida cheia.')
    }
    efeito.usouPocao = acao === 'beber'
    if (efeito.usouPocao) efeito.cura = Math.min(20 - estado.vida, alvo.valor)
    efeito.descartadas.push(id)
  } else if (alvo.tipo === 'arma' && acao === 'equipar') {
    if (estado.arma) efeito.descartadas.push(estado.arma, ...estado.pilha)
    efeito.arma = id
    efeito.pilha = []
  } else if (alvo.tipo === 'monstro' && acao === 'comArma') {
    if (!estado.arma) return bloquear('sem_arma', 'Equipe uma arma antes de atacar com ela.')
    const limite = limiteDaPilha(estado.pilha)
    if (limite === 1) {
      return bloquear('limite', 'Nenhum monstro tem força menor que 2. Troque de arma ou lute sem ela.')
    }
    if (limite != null && alvo.valor > limite) {
      return bloquear('limite', `Sua arma só enfrenta força até ${limite}. Este monstro tem força ${alvo.valor}.`)
    }
    efeito.dano = Math.max(0, alvo.valor - carta(estado.arma).valor)
    efeito.pilha.push(id)
  } else if (alvo.tipo === 'monstro' && acao === 'semArma') {
    efeito.dano = alvo.valor
    efeito.descartadas.push(id)
  } else {
    return bloquear('acao', 'Essa ação não vale para a carta escolhida.')
  }
  efeito.vida = Math.max(0, estado.vida + efeito.cura - efeito.dano)
  efeito.limite = limiteDaPilha(efeito.pilha)
  const ultima = estado.final && estado.sala.filter(Boolean).length === 1
  efeito.fase = efeito.vida === 0 ? 'derrota' : ultima ? 'vitoria' : 'jogando'
  efeito.bonus = bonusFinal(efeito.fase, efeito.vida, id)
  return { ok: true, efeito }
}

function abrirSala(estado, fugiu) {
  const herdada = estado.sala.find(Boolean) ?? null
  const sala = estado.sala.map(id => id ?? estado.monte.shift() ?? null)
  Object.assign(estado, {
    numero: estado.numero + 1, sala, final: sala.includes(null),
    resolvidas: 0, pocaoUsada: false, fugiu,
  })
  return { acao: 'abrirSala', numero: estado.numero, herdada, final: estado.final }
}

export function aplicar(estado, comando) {
  const resultado = previa(estado, comando)
  if (!resultado.ok) return resultado
  const { efeito } = resultado
  const novo = { ...estado, revisao: estado.revisao + 1, monte: [...estado.monte] }
  const eventos = [efeito]
  if (efeito.acao === 'avancar') {
    eventos.push(abrirSala(novo, false))
  } else if (efeito.acao === 'fugir') {
    novo.monte.push(...estado.sala)
    novo.sala = Array(4).fill(null)
    eventos.push(abrirSala(novo, true))
  } else {
    novo.sala = estado.sala.map(id => id === efeito.carta ? null : id)
    novo.resolvidas++
    novo.vida = efeito.vida
    novo.arma = efeito.arma
    novo.pilha = [...efeito.pilha]
    novo.descarte = [...estado.descarte, ...efeito.descartadas]
    novo.pocaoUsada ||= efeito.usouPocao
    novo.ultimo = { acao: efeito.acao, carta: efeito.carta, usouPocao: efeito.usouPocao }
    novo.fase = efeito.fase
    if (novo.fase !== 'jogando') {
      eventos.push({ acao: 'encerrar', fase: novo.fase, placar: placar(novo) })
    }
  }
  return { ok: true, estado: novo, eventos }
}

export function opcoes(estado, id) {
  if (!id || !estado.sala.includes(id) || salaConcluida(estado)) return []
  const tipo = carta(id).tipo
  const acoes = tipo === 'monstro' ? ['comArma', 'semArma']
    : tipo === 'arma' ? ['equipar']
    : estado.pocaoUsada ? ['beber', 'descartar'] : ['beber']
  return acoes.map(acao => {
    const comando = { revisao: estado.revisao, acao, carta: id }
    return { comando, ...previa(estado, comando) }
  })
}
