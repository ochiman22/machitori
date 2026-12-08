import { createGame } from './engine.mjs'
import { MAP } from '../data/harbor.mjs'

const KEY = 'machitori-local-v1'
const LAYOUT = 'harbor-stop-top'
const movedIndex = index => index === 15 ? 16 : index === 16 ? 15 : index

export function readSave(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY))
    if (saved?.version !== 1) return null
    const game = saved.game
    if (game?.phase !== 'roll' || game.extra || game.result
      || game.lots?.length !== MAP.length || game.players?.length !== 2
      || ![0, 1].includes(game.active)) return null
    if (!game.players.every(p => p && Number.isInteger(p.pos) && p.pos >= 0 && p.pos < MAP.length
      && Number.isFinite(p.cash) && p.cash >= 0 && Number.isInteger(p.cards) && p.cards >= 0 && p.cards <= 2)) return null
    if (saved.layout === undefined) {
      // The old map placed the inspection post immediately before the top corner.
      const oldStopLot = game.lots[15]
      game.lots[15] = game.lots[16]
      game.lots[16] = oldStopLot
      game.players.forEach(player => { player.pos = movedIndex(player.pos) })
      game.target = movedIndex(game.target)
      game.destination = movedIndex(game.destination)
    } else if (saved.layout !== LAYOUT) return null
    if (!game.lots.every((lot, i) => lot === null || ('price' in MAP[i] && [0, 1].includes(lot?.owner)
      && Number.isInteger(lot.level) && lot.level >= 0 && lot.level <= (MAP[i].kind === 'land' ? 4 : 0)))) return null
    const defaults = createGame()
    return Object.fromEntries(Object.keys(defaults).map(key => [key, game[key] ?? defaults[key]]))
  } catch {
    return null
  }
}

export function writeSave(storage, game) {
  try {
    if (game.result) storage.removeItem(KEY)
    else storage.setItem(KEY, JSON.stringify({ version: 1, layout: LAYOUT, game }))
    return true
  } catch {
    return false
  }
}
