import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAP, RULES, EVENTS, STOP, COLOR_SETS, PROPERTIES, MONOPOLIES } from '../src/data/harbor.mjs'
import { createGame, act, tick, value, finances, toll, threats, AIM_RANGES, aimOdds } from '../src/game/engine.mjs'
import { readSave, writeSave } from '../src/game/storage.mjs'
import { board } from '../src/view/art.mjs'

const initial = () => createGame(() => 0)
const random = (...rolls) => () => {
  assert.ok(rolls.length, 'unexpected random draw')
  return rolls.shift()
}
const arrive = (game, a, b, event = 0) => {
  assert.equal(act(game,'roll',0,random((a-.5)/6,(b-.5)/6)), true)
  tick(game,game.delay,random(event))
}
const setupLanding = (game, tile, a = 1, b = 2, event = 0) => {
  game.players[game.active].pos = (tile - a - b + MAP.length) % MAP.length
  arrive(game,a,b,event)
}
const lot = (owner = 0, level = 0) => ({owner,level})

test('map counts, price tiers, event weights and board hit targets', () => {
  assert.equal(MAP.length,32)
  assert.equal(STOP,16)
  assert.deepEqual(['land','sight','event','start','stop'].map(k=>MAP.filter(t=>t.kind===k).length),[18,4,8,1,1])
  assert.deepEqual([0,1,2,3].map(d=>PROPERTIES.filter(t=>t.district===d).length),[5,6,5,6])
  assert.ok(COLOR_SETS.every(set=>set.length===3))
  assert.ok(COLOR_SETS.some(set=>new Set(set.map(i=>MAP[i].district)).size>1))
  assert.deepEqual(MAP[1].build,[60,90,130,180])
  assert.deepEqual(MAP[1].fee,[20,50,80,120,180])
  assert.equal(EVENTS.reduce((sum,event)=>sum+event.weight,0),100)
  const svg = board(initial(),1,new Set([2]),[0,0])
  assert.equal([...svg.matchAll(/data-tile="(\d+)"/g)].length,32)
  assert.equal([...svg.matchAll(/class="tile-face corner-cap"/g)].length,4)
})
test('first player is random; doubles require extra rolls and third goes to inspection', () => {
  assert.equal(createGame(()=>.9).active,1)
  const game=initial()
  arrive(game,1,1)
  assert.equal(game.phase,'buy')
  act(game,'skip')
  assert.equal(game.active,0)
  assert.equal(game.extra,true)
  assert.equal(act(game,'skip'),false)
  arrive(game,1,1)
  act(game,'skip')
  arrive(game,2,2)
  assert.equal(game.players[0].pos,STOP)
  assert.equal(game.players[0].stopped,true)
  assert.equal(game.active,1)
})
test('inspection escape, one missed turn, and start construction', () => {
  const game=initial()
  game.players[0].stopped=true
  game.players[0].pos=STOP
  arrive(game,1,2)
  assert.equal(game.active,1)
  assert.equal(game.players[0].stopped,false)
  assert.equal(game.players[0].pos,STOP)
  const escape=initial()
  escape.players[0].stopped=true
  escape.players[0].pos=STOP
  arrive(escape,1,1,0)
  assert.equal(escape.players[0].pos,STOP+2)
  assert.equal(escape.extra,false)
  const start=initial()
  start.lots[1]=lot()
  setupLanding(start,0)
  assert.equal(start.players[0].cash,1150)
  assert.equal(start.phase,'start')
  act(start,'site',1)
  assert.equal(start.phase,'build')
  assert.equal(start.target,1)
})
test('buy then build, color toll and total assets', () => {
  const game=initial()
  setupLanding(game,1)
  const cash=game.players[0].cash
  assert.equal(act(game,'buy'),true)
  assert.equal(toll(game,1),20)
  assert.equal(act(game,'buy'),false)
  assert.equal(act(game,'build',4),false)
  assert.equal(act(game,'build',3),true)
  assert.equal(game.players[0].cash,cash-480)
  assert.equal(value(game,1),480)
  assert.equal(finances(game,0).total,cash)
  for (const i of COLOR_SETS[0]) game.lots[i] ??= lot()
  assert.equal(toll(game,1),180)
})
test('takeover settles toll first, preserves buildings, and locks complex', () => {
  for (const level of [2,3,4]) {
    const game=initial()
    game.lots[1]=lot(1,level)
    game.players[0].cash=3000
    const fee=toll(game,1)
    const bid=Math.floor(value(game,1)*1.5)
    setupLanding(game,1)
    assert.equal(game.players[1].cash,1000+fee)
    if (level===4) {
      assert.match(game.message,/買取不可/)
      assert.equal(act(game,'takeover'),false)
      continue
    }
    assert.equal(act(game,'takeover'),true)
    assert.equal(game.players[1].cash,1000+fee+bid)
    assert.deepEqual(game.lots[1],lot(0,level))
    assert.equal(game.cap,level===3 ? 4 : 3)
  }
})
test('manual liquidation and smallest-first liquidation settle toll exactly once', () => {
  for (const manual of [true,false]) {
    const game=initial()
    game.lots[18]=lot(1,3)
    game.lots[5]=lot()
    game.lots[23]=lot()
    game.lots[31]=lot()
    game.players[0].cash=0
    setupLanding(game,18)
    assert.equal(game.phase,'debt')
    tick(game, 1_000_000)
    assert.equal(game.phase,'debt')
    if (manual) { act(game,'sell',23); act(game,'sell',5) }
    else assert.equal(act(game,'liquidate'),true)
    assert.equal(game.lots[23],null)
    assert.equal(game.lots[5],null)
    assert.deepEqual(game.lots[31],lot())
    assert.equal(game.players[1].cash,1000+toll(game,18))
  }
})
test('bankruptcy resets properties and stops further actions', () => {
  const game=initial()
  game.lots[18]=lot(1,4)
  game.lots[2]=lot()
  game.players[0].cash=0
  setupLanding(game,18)
  assert.equal(act(game,'liquidate'),true)
  assert.equal(game.lots[2],null)
  assert.equal(game.result.winner,1)
  assert.match(game.result.reason,/破産/)
  assert.equal(act(game,'roll'),false)
})
test('monopoly wins for district, sights and three colors and reports the last tile',()=>{
  const targets=[MONOPOLIES[0].sets[0], MONOPOLIES[4].sets[0],COLOR_SETS.slice(0,3).flat()]
  for(const set of targets){
    const game=initial()
    const last=set.at(-1)
    for(const i of set.slice(0,-1))game.lots[i]=lot()
    assert.ok(threats(game,0).some(t=>t.missing.includes(last)))
    setupLanding(game,last)
    act(game,'buy')
    assert.equal(game.result.winner,0)
    assert.match(game.result.reason,/独占/)
  }
})
test('events and cards, including forced discard and one use per turn', () => {
  const game=initial()
  setupLanding(game,10,1,2,0)
  assert.equal(game.players[0].cash,1100)
  setupLanding(game,14,1,2,.55)
  assert.equal(game.players[1].cash,900)
  game.players[0].cards=2
  setupLanding(game,10,1,1,.85)
  assert.equal(game.phase,'discard')
  assert.equal(act(game,'discard',3),false)
  assert.equal(act(game,'discard',1),true)
  assert.equal(game.players[0].cards,2)
  assert.equal(act(game,'roll',1,random(0)),true)
  tick(game,game.delay)
  assert.equal(game.players[0].cards,1)
  act(game,'skip')
  assert.equal(game.phase,'roll')
  assert.equal(act(game,'roll',2),false)
})
test('only movement uses elapsed time; offers and rolls wait indefinitely', () => {
  const game = initial()
  tick(game, 24*60*60*1000)
  assert.equal(game.phase, 'roll')
  assert.deepEqual(game.dice, [])
  setupLanding(game,1)
  const before = structuredClone(game)
  tick(game, 24*60*60*1000)
  assert.deepEqual(game, before)
  assert.equal(act(game, 'buy'), true)
})
test('playing more than 20 rounds never ends a draw or total-asset victory', () => {
  const game = initial()
  for (let i = 0; i < 55; i++) {
    arrive(game, 1, 2)
    if (game.phase === 'buy') act(game, 'skip')
  }
  assert.equal(game.result, null)
  assert.ok(game.revision > 40)
})
test('saved next turn restores exactly; finished match clears slot', () => {
  const data=new Map()
  const storage={getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v),removeItem:key=>data.delete(key)}
  const game=initial()
  setupLanding(game,1)
  act(game,'buy')
  act(game,'build',1)
  assert.equal(writeSave(storage,game),true)
  assert.deepEqual(readSave(storage),game)
  assert.equal(readSave(storage).active,1)
  const [key] = data.keys()
  const legacy = JSON.parse(data.get(key))
  Object.assign(legacy.game, { match: 5, turn: 3, turns: 39, round: 19 })
  data.set(key,JSON.stringify(legacy))
  assert.deepEqual(readSave(storage),game)
  const ending=initial()
  ending.lots[18]=lot(1,4)
  ending.players[0].cash=0
  setupLanding(ending,18)
  assert.equal(ending.result.winner,1)
  writeSave(storage,ending)
  assert.equal(readSave(storage),null)
})

test('a walk crossing START settles the bonus and destination toll once on arrival', () => {
  const game = initial()
  game.players[0].pos = 30
  game.lots[31] = lot(1)
  game.lots[2] = lot(1)
  assert.equal(act(game, 'roll', 0, random(0, .4)), true) // 1 + 3 reaches tile 2.
  tick(game, game.delay - 1)
  assert.equal(game.players[0].pos, 30)
  assert.equal(game.players[0].cash, RULES.cash)
  assert.equal(game.players[1].cash, RULES.cash)
  tick(game, 1)
  assert.equal(game.players[0].pos, 2)
  assert.equal(game.players[0].cash, RULES.cash + RULES.lap - toll(game, 2))
  assert.equal(game.players[1].cash, RULES.cash + toll(game, 2))
  assert.equal(game.phase, 'takeover')
})

test('dice aim biases the selected band without guaranteeing it; profile and guards apply', () => {
  assert.deepEqual(AIM_RANGES, [[2,5],[6,8],[9,12]])
  assert.ok(aimOdds(0,0) > aimOdds(0,1))
  assert.ok(aimOdds(2,1) > aimOdds(2,0))
  for (const player of [0,1]) for (const band of [0,1,2]) {
    const [lo,hi]=AIM_RANGES[band]
    let hits=0
    for(let n=0;n<1000;n++){
      const g=initial();g.active=player
      assert.equal(act(g,'aim',band,()=> (n+.5)/1000),true)
      const sum=g.dice[0]+g.dice[1]
      if(sum>=lo && sum<=hi) hits++
      assert.equal(g.players[player].cards,1)
    }
    assert.ok(Math.abs(hits/10-aimOdds(band,player))<1)
  }
  const g=initial()
  assert.equal(act(g,'aim',3),false)
  g.players[0].stopped=true
  assert.equal(act(g,'aim',1),false)
})
test('legacy middle tiles migrate once, preserving ownership and the stopped player', () => {
  const g=initial(), data=new Map()
  const storage={getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)}
  g.players[0].pos=15;g.players[0].stopped=true
  g.players[1].pos=16;g.lots[16]=lot(1,2);g.destination=16
  storage.setItem('machitori-local-v1',JSON.stringify({version:1,game:g}))
  const migrated=readSave(storage)
  assert.equal(migrated.players[0].pos,16)
  assert.equal(migrated.players[1].pos,15)
  assert.equal(migrated.players[0].stopped,true)
  assert.equal(migrated.destination,15)
  assert.equal(migrated.lots[16],null)
  assert.deepEqual(migrated.lots[15],lot(1,2))
  assert.equal(writeSave(storage,migrated),true)
  assert.deepEqual(readSave(storage),migrated)
})
