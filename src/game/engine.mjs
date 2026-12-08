// @ts-check
import { MAP, PROPERTIES, COLOR_SETS, MONOPOLIES, STOP, RULES, EVENTS } from '../data/harbor.mjs'

/** @typedef {{cash:number, pos:number, cards:number, stopped:boolean, out:boolean}} Player */
/** @typedef {{owner:number, level:number}} Property */
/** @typedef {'roll'|'move'|'buy'|'takeover'|'build'|'start'|'debt'|'discard'|'over'} Phase */
/** @typedef {{winner:number, reason:string}} Result */
/** @typedef {{players:Player[], lots:(Property|null)[], active:number, phase:Phase, doubles:number, extra:boolean, used:boolean,
 * target:number, cap:number, debt:{amount:number, to:number, next:'land'|'done'}|null, delay:number,
 * dice:number[], destination:number, steps:number, triple:boolean, failed:boolean, message:string,
 * result:Result|null, revision:number}} Game */

export const playerName = (/** @type {number} */ id) => (id + 1) + 'P'
export const money = (/** @type {number} */ amount) => Math.floor(amount)
export const levelName = (/** @type {number} */ level) => level === 4 ? '複合街区' : level + '棟'

/** @returns {Game} */
export function createGame(random = Math.random) {
  return {
    players: Array.from({ length: 2 }, () => ({ cash: RULES.cash, pos: 0, cards: 1, stopped: false, out: false })),
    lots: MAP.map(() => null), active: Number(random() >= 0.5),
    phase: 'roll', doubles: 0, extra: false, used: false,
    target: -1, cap: 0, debt: null, delay: 0, dice: [], destination: 0, steps: 0, triple: false,
    failed: false, message: 'サイコロを振って出航', result: null, revision: 0,
  }
}

/** @param {Game} game */
export function owned(game, /** @type {number} */ id) {
  return PROPERTIES.filter(tile => game.lots[tile.index]?.owner === id)
}

/** @param {Game} game */
export function value(game, /** @type {number} */ index, level = game.lots[index]?.level ?? 0) {
  const tile = MAP[index]
  return (tile.price ?? 0) + (tile.build ?? []).slice(0, level).reduce((sum, n) => sum + n, 0)
}

/** @param {Game} game */
export function toll(game, /** @type {number} */ index, level = game.lots[index]?.level ?? 0) {
  const tile = MAP[index]
  const lot = game.lots[index]
  const group = tile.group === undefined ? [] : COLOR_SETS[tile.group]
  const bonus = lot && group.length && group.every(i => game.lots[i]?.owner === lot.owner)
  return money((tile.fee?.[level] ?? 0) * (bonus ? RULES.colorBonus : 1))
}

/** @param {Game} game */
export function finances(game, /** @type {number} */ id) {
  const cash = game.players[id].cash
  const property = owned(game, id).reduce((sum, tile) => sum + value(game, tile.index), 0)
  return { cash, property, total: cash + property }
}

/** @param {Game} game */
export function threats(game, /** @type {number} */ id) {
  const result = []
  const sets = MONOPOLIES.flatMap(entry => entry.sets.map(set => ({ name: entry.name, set })))
  for (const { name, set } of sets) {
    const missing = set.filter(i => game.lots[i]?.owner !== id)
    if (missing.length <= 1) result.push({ name, missing })
  }
  const missingColors = COLOR_SETS.map(set => set.filter(i => game.lots[i]?.owner !== id))
  const complete = missingColors.filter(set => !set.length).length
  if (complete >= 3) result.push({ name: '色グループ3組', missing: [] })
  else if (complete === 2) {
    for (const missing of missingColors.filter(set => set.length === 1)) {
      result.push({ name: '色グループ3組', missing })
    }
  }
  return result
}

/** @param {Game} game */
function finish(game, /** @type {number} */ winner, /** @type {string} */ reason) {
  game.result = { winner, reason }
  game.phase = 'over'
}

/** @param {Game} game */
function endTurn(game) {
  game.active = 1 - game.active
  game.phase = 'roll'
  game.doubles = 0
  game.extra = false
  game.used = false
  game.target = -1
  game.revision++
}

/** @param {Game} game */
function afterLanding(game) {
  if (game.extra) {
    game.phase = 'roll'
    game.message += ' ／ ゾロ目、もう一度'
  } else {
    endTurn(game)
  }
}

/** @param {Game} game */
function skipUnavailable(game) {
  const phase = game.phase
  const lots = owned(game, game.active)
  const cash = game.players[game.active].cash
  const { target } = game
  if (phase === 'start' && !lots.some(tile => tile.kind === 'land' && game.lots[tile.index]?.level !== 4)) {
    afterLanding(game)
  } else if (!lots.length && ((phase === 'buy' && cash < (MAP[target].price ?? 0)) ||
    (phase === 'takeover' && cash < takeoverPrice(game, target)))) {
    game.message += ' ／ 現金不足のため見送り'
    afterLanding(game)
  }
}

/** @param {Game} game */
export const salePrice = (game, /** @type {number} */ index) => money(value(game, index) * RULES.sale)
/** @param {Game} game */
export const takeoverPrice = (game, /** @type {number} */ index) => money(value(game, index) * RULES.takeover)
/** @param {Game} game */
export const buildPrice = (game, /** @type {number} */ index, /** @type {number} */ level) => value(game, index, level) - value(game, index)

/** @param {Game} game */
export function canSell(game) {
  return ['roll', 'buy', 'takeover', 'build', 'start'].includes(game.phase)
}

/** @param {Game} game */
function sell(game, /** @type {number} */ index) {
  game.players[game.active].cash += salePrice(game, index)
  game.lots[index] = null
}

/** @param {Game} game */
function build(game, /** @type {number} */ index) {
  const lot = game.lots[index]
  if (!lot || lot.owner !== game.active || MAP[index].kind !== 'land' || lot.level === 4) {
    return afterLanding(game)
  }
  game.target = index
  game.cap = lot.level === 3 ? 4 : 3
  game.phase = 'build'
}

/** @param {Game} game */
function pay(game, /** @type {number} */ amount, /** @type {number} */ to, /** @type {'land'|'done'} */ next) {
  game.debt = { amount, to, next }
  if (game.players[game.active].cash >= amount) return settleDebt(game)
  game.phase = 'debt'
  if (!owned(game, game.active).length) autoSell(game)
}

/** @param {Game} game */
function settleDebt(game) {
  const debt = game.debt
  if (!debt) return
  const player = game.players[game.active]
  player.cash -= debt.amount
  if (debt.to >= 0) game.players[debt.to].cash += debt.amount
  game.debt = null
  if (debt.next === 'land') {
    game.message = '通行料 ' + debt.amount + ' を支払い'
    if (game.lots[game.target]?.level === 4) {
      game.message += ' ／ 複合街区は買取不可'
      return afterLanding(game)
    }
    game.phase = 'takeover'
  } else {
    afterLanding(game)
  }
}

/** @param {Game} game */
function autoSell(game) {
  const debt = game.debt
  if (!debt) return
  const player = game.players[game.active]
  for (const tile of owned(game, game.active).sort((a, b) => salePrice(game, a.index) - salePrice(game, b.index))) {
    if (player.cash >= debt.amount) break
    sell(game, tile.index)
  }
  if (player.cash >= debt.amount) return settleDebt(game)
  player.cash = 0
  player.cards = 0
  player.out = true
  game.debt = null
  finish(game, 1 - game.active, playerName(game.active) + 'の破産')
}

/** @param {Game} game */
function arrive(game, random = Math.random) {
  const player = game.players[game.active]
  if (game.failed) {
    game.message = '脱出失敗。この手番はお休み'
    return afterLanding(game)
  }
  if (!game.triple && player.pos + game.steps >= MAP.length) player.cash += RULES.lap
  player.pos = game.destination
  game.target = player.pos
  const tile = MAP[player.pos]
  game.message = tile.name + 'に到着'
  if (tile.kind === 'stop') {
    player.stopped = true
    game.extra = false
    game.message = game.triple ? '3連続ゾロ目で足止め' : '検査所で足止め'
    return afterLanding(game)
  }
  if (tile.kind === 'start') {
    game.message = '出航桟橋に到着 ／ 周回収入 +' + RULES.lap
    if (owned(game, game.active).some(t => t.kind === 'land' && game.lots[t.index]?.level !== 4)) {
      game.phase = 'start'
      return
    }
    return afterLanding(game)
  }
  if (tile.kind === 'event') {
    let pick = random() * 100
    const event = EVENTS.find(entry => (pick -= entry.weight) < 0) ?? EVENTS[2]
    game.message = event.name + (event.cash ? ' ／ ' + (event.cash > 0 ? '+' : '−') + Math.abs(event.cash) : 'カードを獲得')
    if (event.cash < 0) return pay(game, -event.cash, -1, 'done')
    if (event.cash > 0) player.cash += event.cash
    else if (player.cards === 2) {
      game.phase = 'discard'
      return
    } else player.cards++
    return afterLanding(game)
  }
  const lot = game.lots[player.pos]
  if (!lot) game.phase = 'buy'
  else if (lot.owner === game.active) build(game, player.pos)
  else pay(game, toll(game, player.pos), lot.owner, 'land')
}

/** @param {number} steps */
export function movementDuration(steps) {
  return RULES.rollDisplay + steps * RULES.walkStep
}

export const AIM_RANGES = [[2,5],[6,8],[9,12]]
const aimProfiles = [[2.1,1.65,1.4],[1.4,1.65,2.1]]
const orderedDice = Array.from({length:36},(_,i)=>[1+Math.floor(i/6),1+i%6])

function aimWeight(pair, aim, player) {
  const [lo,hi] = AIM_RANGES[aim]
  const total = pair[0] + pair[1]
  return total >= lo && total <= hi ? (aimProfiles[player] ?? aimProfiles[0])[aim] : 1
}

export function aimOdds(aim, player) {
  const [lo,hi] = AIM_RANGES[aim]
  const preferred = orderedDice.filter(pair => pair[0]+pair[1]>=lo && pair[0]+pair[1]<=hi)
  const boosted = preferred.length * (aimProfiles[player] ?? aimProfiles[0])[aim]
  return Math.round(100 * boosted / (orderedDice.length - preferred.length + boosted))
}

function aimedDice(aim, player, random) {
  const weights = orderedDice.map(pair=>aimWeight(pair,aim,player))
  let draw = random() * weights.reduce((sum,weight)=>sum+weight,0)
  return orderedDice[weights.findIndex(weight=>(draw-=weight)<0)] ?? orderedDice.at(-1)
}

/** @param {Game} game */
function roll(game, /** @type {number} */ fixed, random = Math.random, aim = -1) {
  const player = game.players[game.active]
  const escape = player.stopped
  player.stopped = false
  if (fixed) {
    player.cards--
    game.used = true
  }
  const die = () => 1 + Math.floor(random() * 6)
  const [a,b] = aim >= 0 && !escape && !fixed ? aimedDice(aim,game.active,random) : [fixed || die(),die()]
  game.dice = [a, b]
  const double = a === b
  if (!escape && double) game.doubles++
  game.triple = game.doubles === 3
  game.failed = escape && !double
  game.extra = !escape && double && !game.triple
  game.steps = game.failed || game.triple ? 0 : a + b
  game.destination = game.triple ? STOP : (player.pos + game.steps) % MAP.length
  game.message = escape && double ? '脱出成功' : 'サイコロを投球'
  game.phase = 'move'
  game.delay = movementDuration(game.steps)
}

/** @param {Game} game @param {number} cost @param {number} index */
function acquire(game, cost, index) {
  const lot = game.lots[index]
  game.players[game.active].cash -= cost
  if (lot) game.players[lot.owner].cash += cost
  game.lots[index] = { owner: game.active, level: lot?.level ?? 0 }
  const win = threats(game, game.active).find(threat => !threat.missing.length)
  if (win) return finish(game, game.active, win.name + 'の独占')
  game.message += ' ／ ' + (lot ? '買取 ' : '購入 ') + cost
  build(game, index)
}

/** @param {Game} game @param {string} action */
export function act(game, action, arg = 0, random = Math.random) {
  if (game.result || game.phase === 'move') return false
  const player = game.players[game.active]
  const index = game.target
  const lot = game.lots[index]
  if (action === 'sell' && game.lots[arg]?.owner === game.active && (game.phase === 'debt' || canSell(game))) {
    sell(game, arg)
    game.message += ' ／ ' + MAP[arg].name + 'を売却'
    if (game.debt && player.cash >= game.debt.amount) settleDebt(game)
    else if (game.phase === 'build' && arg === index) afterLanding(game)
    skipUnavailable(game)
    return true
  }
  if (action === 'discard' && game.phase === 'discard' && Number.isInteger(arg) && arg >= 0 && arg < 3) {
    game.message = '出目操作カードを1枚捨てた'
    afterLanding(game)
    return true
  }
  if (action === 'liquidate' && game.phase === 'debt') {
    autoSell(game)
    skipUnavailable(game)
    return true
  }
  if (action === 'aim' && game.phase === 'roll' && !player.stopped &&
      Number.isInteger(arg) && arg >= 0 && arg < AIM_RANGES.length) {
    roll(game,0,random,arg)
    return true
  }
  if (action === 'roll' && game.phase === 'roll'
      && (arg === 0 || (Number.isInteger(arg) && arg >= 1 && arg <= 6 && !game.used && player.cards))) {
    roll(game, arg, random)
    return true
  }
  if (action === 'skip' && ['buy', 'takeover', 'build', 'start'].includes(game.phase)) {
    afterLanding(game)
    return true
  }
  const price = MAP[index]?.price
  if (action === 'buy' && game.phase === 'buy' && price !== undefined && player.cash >= price) {
    acquire(game, price, index)
    return true
  }
  if (action === 'takeover' && game.phase === 'takeover' && lot && lot.level < 4 && player.cash >= takeoverPrice(game, index)) {
    acquire(game, takeoverPrice(game, index), index)
    return true
  }
  if (action === 'site' && game.phase === 'start' && MAP[arg]?.kind === 'land' && game.lots[arg]?.owner === game.active) {
    build(game, arg)
    return true
  }
  if (action === 'build' && game.phase === 'build' && lot && Number.isInteger(arg) && arg > lot.level && arg <= game.cap) {
    const cost = buildPrice(game, index, arg)
    if (player.cash < cost) return false
    player.cash -= cost
    lot.level = arg
    game.message = MAP[index].name + 'を' + levelName(arg) + 'に建設'
    afterLanding(game)
    return true
  }
  return false
}

/** @param {Game} game */
export function tick(game, /** @type {number} */ elapsed, random = Math.random) {
  if (game.phase !== 'move' || game.result || elapsed <= 0) return
  game.delay = Math.max(0, game.delay - elapsed)
  if (game.delay !== 0) return
  arrive(game, random)
  skipUnavailable(game)
}
