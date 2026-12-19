const catalogo = new Map()
const valores = [...'23456789', '10', ...'JQKA']
for (const [naipe, tipo] of Object.entries({ '♣': 'monstro', '♠': 'monstro', '♦': 'arma', '♥': 'pocao' })) {
  const faces = tipo === 'monstro' ? valores : valores.slice(0, 9)
  faces.forEach((face, i) => {
    const id = face + naipe
    catalogo.set(id, Object.freeze({ id, tipo, valor: i + 2, naipe, face }))
  })
}

export function carta(id) {
  return catalogo.get(id)
}

export function validarOrdem(ordem) {
  if (!Array.isArray(ordem) || ordem.length !== catalogo.size ||
      new Set(ordem).size !== catalogo.size || ![...ordem].every(id => catalogo.has(id))) {
    throw new TypeError('A partida exige as 44 cartas de Scoundrel, sem repetições.')
  }
}

export function baralho(entrada = [...catalogo.keys()]) {
  const ordem = entrada.filter(id => id !== '🃏' && !/^[JQKA][♦♥]$/u.test(id))
  validarOrdem(ordem)
  return ordem
}

export function embaralhar(aleatorio = Math.random) {
  const ordem = baralho()
  for (let i = ordem.length - 1; i > 0; i--) {
    const sorteio = aleatorio()
    if (!Number.isFinite(sorteio) || sorteio < 0 || sorteio >= 1) throw new RangeError('Sorteio fora do intervalo [0, 1).')
    const j = Math.floor(sorteio * (i + 1))
    ;[ordem[i], ordem[j]] = [ordem[j], ordem[i]]
  }
  return ordem
}
