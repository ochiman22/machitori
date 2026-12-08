import { MAP, GROUPS, DISTRICTS, CARD, RULES } from '../data/harbor.mjs'
import { createGame, tick, act, movementDuration, playerName, levelName, finances, owned, toll,
  threats, canSell, salePrice, takeoverPrice, buildPrice, AIM_RANGES, aimOdds } from '../game/engine.mjs'
import { readSave, writeSave } from '../game/storage.mjs'
import { board, die, mapBackground, marker as pawnMarker, portrait, buildingThumbnail, propertyIllustration, resultCharacter } from './art.mjs'
import { pawnFrames } from '../motion/board.mjs'
import { diceSkins, loadAssets, template } from './assets.mjs'
import { mountDice, ROLL_ANIMATION } from './dice-3d.mjs'
import { createSound } from './sound.mjs'

const app = document.querySelector('#app')
const fmt = n => n.toLocaleString('ja-JP')
const PLAYER_SLOTS = ['top-left', 'top-right', 'bottom-right', 'bottom-left']
const marker = id => id === 0 ? '●' : '◆'
const btn = (title, action, { primary = false, arg = '', disabled = false } = {}) =>
  template('button', {style: primary ? 'primary' : '', action, arg, disabled: disabled ? 'disabled' : '', title})
const row = (label, amount) => `<div class="amount"><span>${label}</span><strong>${fmt(amount)}</strong></div>`
let diceView = null
let aimHold = null
let pendingAim = -1
let reaction = null
let effects = {}
let lastStep = 0
const sound = createSound()
let audioMuted = false
let diceSkin = 'ivory'

function diceTray() {
  return '<div class="dice-tray" data-stage="rolling"></div>'
}

function showDice() {
  const tray = app.querySelector('.dice-tray')
  if (!tray) return
  const [a, b] = game.dice
  diceView = mountDice(tray, game.dice, diceSkin)
  if (diceView) return
  tray.innerHTML = `<div class="dice-fallback">
    <div class="dice-total" role="status" aria-label="出目 ${a} と ${b}、合計 ${a+b}">${a+b}</div>
    <div class="dice-pair">${die(a, diceSkin)}${die(b, diceSkin)}</div></div>`
}

let game = null
let screen = 'home'
let modal = null
let selected = -1
let fixed = 1
let stage = 0
let last = performance.now()
let storage
try { storage = window.localStorage } catch {}
let saveOK = Boolean(storage)
try {
  audioMuted = storage?.getItem('machitori-muted') === '1'
  diceSkin = storage?.getItem('machitori-dice-skin') ?? diceSkin
} catch {}
sound.mute(audioMuted)

function remember(key, value) {
  try { storage?.setItem(key, value) } catch {}
}

function recordEffects(before) {
  const now = performance.now()
  let mainCue
  before.forEach((previous,index) => {
    const next = game.lots[index]
    const kind = previous && !next ? 'sell' :
      next && next.level > (previous?.level ?? 0) ? 'build' :
      next && previous?.owner !== next.owner ? 'buy' : null
    if (!kind) return
    effects[index] = {kind,level:previous?.level ?? 0,start:now}
    mainCue ??= kind
  })
  if (mainCue) sound.play(mainCue)
}

function visibleEffects() {
  const now = performance.now()
  for (const [index,effect] of Object.entries(effects)) {
    if (now - effect.start > 820) delete effects[index]
  }
  if (motionPreference.matches) return {}
  return Object.fromEntries(Object.entries(effects).map(([i,e])=>[i,{...e,elapsed:Math.max(0,now-e.start)}]))
}

function save() { saveOK = writeSave(storage, game) }

function showHome() {
  sound.music(false)
  game = null
  selected = -1
  modal = null
  screen = 'home'
  render()
}

function start(continuing) {
  reaction = null
  effects = {}
  lastStep = 0
  game = continuing ? readSave(storage) : createGame()
  if (!game) return showHome()
  screen = 'game'
  sound.music(true)
  selected = -1
  modal = null
  last = performance.now()
  if (!continuing) save()
  render()
}

function renderHome() {
  const saved = readSave(storage)
  const setup = screen === 'setup'
  app.innerHTML = template('home', {
    inert: modal ? 'inert' : '',
    description: setup ? '夕凪港・1P 対 2P<br>独占するか、最後まで生き残れば勝利' : '1台で遊ぶ、港町の2人対戦。',
    actions: setup ? btn('対戦開始','start',{primary:true}) + btn('戻る','home') :
      (saved ? btn('続きから','resume',{primary:true}) : '') + btn('2人対戦','setup',{primary:!saved}),
    background: mapBackground(),
    board: board(null, -1, new Set(), []),
    modal: modal ? renderModal() : '',
  })
}

function renderResult() {
  const result = game.result
  app.innerHTML = template('result', {
    headline: result.winner < 0 ? '引き分け' : marker(result.winner) + ' ' + playerName(result.winner) + 'の勝利',
    reason: result.reason,
    characters: game.players.map((_, id) =>
      `<figure>${resultCharacter(id, result.winner < 0 ? 'idle' : result.winner === id ? 'win' : 'lose')}
      <figcaption>${marker(id)} ${playerName(id)}</figcaption></figure>`).join(''),
    rows: [['現金','cash'],['土地・建物','property'],['総資産','total']].map(([title,key]) =>
      `<tr><th scope="row">${title}</th>${game.players.map((_, id) => `<td>${fmt(finances(game,id)[key])}</td>`).join('')}</tr>`).join(''),
    actions: btn('もう一度','setup',{primary:true}) + btn('ホーム','home'),
  })
}

function info(i) {
  const tile = MAP[i]
  const lot = game.lots[i]
  return `<div class="meta">${tile.kind === 'land' ? GROUPS[tile.group][0] :
    ({sight:'観光地',event:'イベント',start:'スタート',stop:'足止め'})[tile.kind]}</div>` +
    (lot ? `<p class="owner p${lot.owner}">${marker(lot.owner)} ${playerName(lot.owner)} 所有${tile.kind === 'land' ? '・' + levelName(lot.level) : ''}</p>` : '') +
    ('price' in tile ? row(lot ? '通行料' : '土地代', lot ? toll(game,i) : tile.price) : '')
}

function propertyCard(index, level, details, actor = game.active) {
  return template('property', {
    illustration: propertyIllustration(index, level, actor),
    district: DISTRICTS[MAP[index].district],
    name: MAP[index].name,
    details,
  })
}

function renderActions() {
  const { phase, target } = game
  const player = game.players[game.active]
  const cash = player.cash
  const lot = game.lots[target]
  const pass = btn(game.extra ? '見送って追加投球' : '手番終了','skip')
  if (selected >= 0) {
    return propertyCard(selected, game.lots[selected]?.level ?? 0,
      `<div class="inspection">${info(selected)}${btn('閉じる','close-tile')}</div>`, null)
  }
  let content = ''
  if (phase === 'buy') {
    const cost = MAP[target].price
    content = propertyCard(target, 0,
      row('土地代', cost) + row('通行料', toll(game,target)) +
      (cash >= cost ? `<div class="property-balance">${row('購入後の現金', cash-cost)}</div>`
        : `<p class="urgent">現金が ${fmt(cost-cash)} 不足</p>`) +
      `<div class="choices property-actions">${btn('見送る','skip')}
        ${btn('購入 ' + fmt(cost),'buy',{primary:true,disabled:cash<cost})}</div>`)
  } else if (phase === 'takeover') {
    const cost = takeoverPrice(game,target)
    content = propertyCard(target, lot.level, `<p class="receipt">${game.message}</p>` + row('買取額',cost) +
      (cash >= cost ? `<div class="property-balance">${row('買取後の現金',cash-cost)}</div>`
        : `<p class="urgent">現金が ${fmt(cost-cash)} 不足</p>`) +
      `<div class="choices property-actions">${pass}
        ${btn('買取 ' + fmt(cost),'takeover',{primary:true,disabled:cash<cost})}</div>`)
  } else if (phase === 'build') {
    const level = stage > lot.level && stage <= game.cap ? stage : lot.level + 1
    const cost = buildPrice(game,target,level)
    const levels = Array.from({length:game.cap-lot.level}, (_, n) => lot.level+n+1)
    content = propertyCard(target, level, `<p class="build-current">現在：${levelName(lot.level)} ／ 通行料 ${fmt(toll(game,target))}</p>
    <div class="build-choices" aria-label="建設する段階">
      ${levels.map(i => `<button class="build-option" data-action="stage" data-arg="${i}" aria-pressed="${level === i}">
        ${buildingThumbnail(i)}<strong>${levelName(i)}</strong>
        <span>費用 ${fmt(buildPrice(game,target,i))}</span>
        <span>通行料 ${fmt(toll(game,target,i))}</span>
      </button>`).join('')}
    </div>` +
      (cash >= cost ? `<div class="property-balance">${row('建設後の現金',cash-cost)}</div>`
        : `<p class="urgent">現金が ${fmt(cost-cash)} 不足</p>`) +
      `<div class="choices property-actions">${pass}
        ${btn('建設 ' + fmt(cost),'build',{arg:level,primary:true,disabled:cost>cash})}</div>`, null)
  } else if (phase === 'start') {
    content = '<h2>建設する所有地</h2>' +
      owned(game,game.active).filter(t => t.kind === 'land' && game.lots[t.index].level < 4)
        .map(t => btn(t.name,'site',{arg:t.index})).join('') + pass
  } else if (phase === 'debt') {
    content = `<h2 class="urgent">⚠ 支払い不足</h2>${row('必要な支払い',game.debt.amount)}
      ${row('不足額',game.debt.amount-cash)}<p>売却する物件を選ぶか、安い物件から自動で売却できます。全物件を売っても足りなければ破産します。</p>` +
      sellList() + btn('自動で売却して清算','liquidate',{primary:true})
  } else if (phase === 'discard') {
    content = '<h2>捨てるカードを選択</h2><p>手札は2枚まで。</p><div class="stack">' +
      [0,1,2].map(i => btn(CARD + (i===2 ? '（新着）' : '（手札'+(i+1)+'）'),'discard',{arg:i})).join('') + '</div>'
  }
  return content + (content && canSell(game) && owned(game,game.active).length
    ? `<div class="options">${btn('所有地を売却','sell-list')}</div>` : '')
}

function sellList() {
  return `<div class="stack">${owned(game,game.active).map(t =>
    btn(t.name + ' ／ ' + fmt(salePrice(game,t.index)), 'confirm-sell', {arg:t.index})).join('') || '<p>売却できる所有地がありません。</p>'}</div>`
}

function renderModal() {
  let title, content
  const arg = modal.arg
  if (modal.kind === 'overwrite') {
    title = '中断した試合を消して、新しい対戦を始めますか？'
    content = btn('戻る','cancel') + btn('新しい対戦を始める','new',{primary:true})
  } else if (modal.kind === 'menu') {
    title = 'メニュー'
    const skins = diceSkins().map(([id, skin]) =>
      `<button data-action="dice-skin" data-arg="${id}" aria-pressed="${id===diceSkin}">${skin.label.replaceAll('&','&amp;').replaceAll('<','&lt;')}</button>`).join('')
    content = `<div class="settings-row"><strong>サイコロ</strong><div class="choices">${skins}</div></div>
      <div class="settings-row"><strong>音</strong>${btn(audioMuted?'音をオンにする':'音をオフにする','audio-toggle')}</div>
      <p>最後に確定した手番の次から再開できます。</p>` +
      btn('対戦に戻る','cancel') + btn('中断してホーム','home',{primary:true})
  } else if (modal.kind === 'hand') {
    title = '出目操作'
    content = '<p>片方のサイコロを固定する数字。もう片方は抽選します。</p>' +
      `<div class="choices dice-select">${[1,2,3,4,5,6].map(n =>
        `<button data-action="fixed" data-arg="${n}" aria-pressed="${fixed===n}">${n}</button>`).join('')}</div>` +
      btn('キャンセル','cancel') + btn(fixed + ' に固定して振る','fixed-roll',{primary:true})
  } else if (modal.kind === 'sell-list') {
    title = '所有地を売却'
    content = sellList() + btn('戻る','cancel')
  } else {
    const price = salePrice(game,arg)
    title = MAP[arg].name + 'を売却'
    content = row('売却額',price) + row('確定後の残高',game.players[game.active].cash + price) +
      '<p>建物が取り除かれ、空き地に戻ります。</p>' +
      btn('戻る','cancel') + btn('確定する','sell',{arg,primary:true})
  }
  return template('dialog', {title, content})
}

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')

function rollElapsed() {
  return movementDuration(game.steps) - game.delay
}

function currentPoses(walking = false) {
  const poses = ['idle', 'idle']
  if (reaction && performance.now() < reaction.until) poses[reaction.actor] = reaction.pose
  if (game.phase === 'debt') poses[game.active] = 'pay'
  if (walking) poses[game.active] = 'move'
  return poses
}

function react(actor, pose) {
  reaction = { actor, pose, until: performance.now() + 1100 }
}

function updatePawns() {
  const positions = game.players.map(player => player.pos)
  const walking = game.phase === 'move' && game.steps > 0 && !motionPreference.matches
    && rollElapsed() >= RULES.rollDisplay
  const distance = walking ? Math.min(game.steps, (rollElapsed() - RULES.rollDisplay) / RULES.walkStep) : 0
  const step = Math.floor(distance)
  if (walking && step > lastStep) { sound.play('step'); lastStep = step }
  const frames = pawnFrames(positions, walking ? game.active : -1, distance)
  const poses = currentPoses(walking && frames[game.active].index !== game.destination)
  for (const pawn of app.querySelectorAll('[data-pawn]')) {
    const id = Number(pawn.dataset.pawn)
    const { index, transform, direction } = frames[id]
    if (Number(pawn.dataset.position) !== index) pawn.dataset.position = index
    if (pawn.dataset.direction !== direction) pawn.dataset.direction = direction
    if (pawn.getAttribute('transform') !== transform) pawn.setAttribute('transform', transform)
    if (pawn.querySelector('[data-pose]')?.dataset.pose !== poses[id]) {
      pawn.innerHTML = pawnMarker(id, game.active === id, poses[id])
    }
  }
}

function updateDice() {
  const tray = app.querySelector('.dice-tray')
  if (!tray) return
  const elapsed = rollElapsed()
  const reduced = motionPreference.matches
  const stage = elapsed >= RULES.rollDisplay ? 'moving' : reduced || elapsed >= ROLL_ANIMATION ? 'revealed' : 'rolling'
  if (tray.dataset.stage !== stage) {
    tray.dataset.stage = stage
    if (stage === 'revealed') sound.play('dice')
  }
  if (stage !== 'moving') diceView?.seek(elapsed)
}

function gaugePosition(now) {
  const elapsed = Math.max(0, now - aimHold.started)
  const cycle = (elapsed / 870) % 2
  return cycle <= 1 ? cycle : 2 - cycle
}

function aimGauge(actor) {
  return `<section class="aim-gauge" aria-label="出目の狙い">
    <div class="gauge-head"><strong>狙いの成功率</strong><span>長押しして離す</span></div>
    <div class="gauge-track">
      ${AIM_RANGES.map(([lo,hi],i)=>`<button data-action="aim" data-arg="${i}"
        aria-label="${lo}から${hi}を狙う、${aimOdds(i,actor)}パーセント"><b>${lo}–${hi}</b><small>${aimOdds(i,actor)}%</small></button>`).join('')}
      <i class="gauge-pointer" hidden></i>
    </div>
  </section>`
}

function updateAimGauge(now) {
  if (!aimHold) return
  const pointer = app.querySelector('.gauge-pointer')
  if (!pointer) return
  const position = gaugePosition(now)
  pointer.hidden = false
  pointer.style.left = `${position*100}%`
  const zone = Math.min(2,Math.floor(position*3))
  for (const [i,button] of [...app.querySelectorAll('.gauge-track button')].entries()) {
    button.classList.toggle('aim-current',i === zone)
  }
}

function finishAim(event, cancelled = false) {
  if (aimHold?.pointer !== event.pointerId) return
  const {button,started} = aimHold
  const now = performance.now()
  const position = gaugePosition(now)
  aimHold = null
  if (cancelled || game?.phase !== 'roll' || modal) {
    if (!cancelled) return
    render()
    return
  }
  pendingAim = now-started >= 155 ? Math.min(2,Math.floor(position*3)) : -1
  button.click()
  pendingAim = -1
}

app.addEventListener('pointerdown', event => {
  const button = event.target.closest('[data-action="roll"]')
  if (!button || button.disabled || game?.phase !== 'roll' || game.players[game.active].stopped ||
      modal || aimHold || event.button !== 0 || motionPreference.matches) return
  sound.unlock()
  aimHold = {pointer:event.pointerId, started:performance.now(), button}
  button.setPointerCapture?.(event.pointerId)
  updateAimGauge(performance.now())
})
app.addEventListener('pointerup', event => finishAim(event))
app.addEventListener('pointercancel', event => finishAim(event,true))
app.addEventListener('lostpointercapture', event => finishAim(event,true))

function render() {
  diceView?.clear()
  diceView = null
  if (screen !== 'game') return renderHome()
  if (game.result) { sound.music(false); return renderResult() }
  const focus = document.activeElement?.dataset
  const focusKey = focus?.action !== undefined ? ['action', focus.action, focus.arg] :
    focus?.tile !== undefined ? ['tile',focus.tile] : null
  const scroll = app.querySelector('.decision')?.scrollTop ?? 0
  const allThreats = game.players.flatMap((_,id) => threats(game,id).filter(t=>t.missing.length).map(t=>({...t,id})))
  const marks = new Set(allThreats.flatMap(t=>t.missing))
  const shown = selected >= 0 ? selected : game.phase === 'move' ? -1 : game.players[game.active].pos
  const rolling = game.phase === 'move'
  const player = game.players[game.active]
  const actions = renderActions()
  const handReady = game.phase === 'roll' && player.cards > 0 && !game.used
  const callout = game.phase === 'roll' && player.stopped ? '検査所 · ゾロ目で脱出' :
    game.phase === 'roll' && game.extra ? 'ゾロ目、もう一度' : ''
  const players = game.players.map((p, id) => template('player', {
    id, active: id === game.active ? 'active' : '', slot: PLAYER_SLOTS[id], portrait: portrait(id),
    name: playerName(id), turn: id === game.active ? '<em>手番</em>' : '',
    cash: fmt(p.cash), assets: fmt(finances(game,id).total),
  })).join('')
  const status = (rolling ? '' : (game.dice.length ? game.dice.join(' ＋ ') + ' ／ ' : '') + game.message)
    + allThreats.map(t => `<div class="threat">${playerName(t.id)}が${t.name}の独占まであと1軒・${MAP[t.missing[0]].name}</div>`).join('')
    + (saveOK ? '' : '<div class="urgent">このブラウザでは試合を保存できません。</div>')
  const controls = (callout ? `<div class="roll-note">${callout}</div>` : '')
    + (game.phase === 'roll' && canSell(game) && owned(game,game.active).length ? btn('売却','sell-list') : '')
    + btn(`<span class="cards-icon" aria-hidden="true"></span>手札 <small>${player.cards}</small>`,'hand',{disabled:!handReady})
    + btn('振る','roll',{primary:true,disabled:game.phase !== 'roll'})
  app.innerHTML = template('match', {
    inert: modal ? 'inert' : '',
    background: mapBackground(),
    board: board(game, shown, marks, game.players.map(player => player.pos), currentPoses(), visibleEffects()),
    players,
    menu: btn('メニュー','menu',{disabled:rolling}),
    dice: rolling ? diceTray() : '',
    decision: actions ? `<aside class="decision ${selected >= 0 || ['buy','takeover','build'].includes(game.phase) ? 'decision-property' : ''} ${selected >= 0 ? 'inspecting' : ''}" aria-label="物件と取引"><div class="panel-body">${actions}</div></aside>` : '',
    statusvisibility: rolling && !allThreats.length && saveOK ? 'hidden' : '',
    status,
    gauge: game.phase === 'roll' && !player.stopped ? aimGauge(game.active) : '',
    controlvisibility: game.phase !== 'roll' && !rolling ? 'hidden' : '',
    controls,
    modal: modal ? renderModal() : '',
  })
  const panel = app.querySelector('.decision')
  if (panel) panel.scrollTop = scroll
  if (rolling) {
    showDice()
    updateDice()
    updatePawns()
  }
  if (focusKey) {
    const [key,val,arg] = focusKey
    const matches = [...app.querySelectorAll('[data-'+key+']')]
    matches.find(el => el.dataset[key]===val && (arg===undefined || el.dataset.arg===arg))?.focus({preventScroll:true})
  }
}

function advance(now) {
  updateAimGauge(now)
  const elapsed = Math.max(0,now-last)
  last = now
  if (screen !== 'game' || game.result || document.hidden) return
  const phase = game.phase
  const revision = game.revision
  const actor = game.active
  const cash = game.players[actor].cash
  const dice = game.dice
  const lapBonus = phase === 'move' && game.steps > 0 && game.players[actor].pos + game.steps >= MAP.length ? RULES.lap : 0
  const lotsBefore = phase === 'move' && elapsed >= game.delay ? game.lots.slice() : null
  tick(game, elapsed)
  if (lotsBefore) recordEffects(lotsBefore)
  const changed = phase !== game.phase || revision !== game.revision || dice !== game.dice
  if ((phase === 'move' && changed && game.players[actor].cash < cash + lapBonus) ||
      (phase === 'debt' && game.phase !== 'debt')) {
    react(actor, 'pay')
    sound.play('pay')
  }
  if (revision !== game.revision || game.result) save()
  if (game.result) sound.play('win')
  if (changed) {
    modal = null
    selected = -1
    stage = 0
    const panel = app.querySelector('.decision')
    if (panel) panel.scrollTop = 0
    render()
  } else {
    if (game.phase === 'move') updateDice()
    if (game.phase === 'move' || reaction) {
      updatePawns()
      if (reaction && performance.now() >= reaction.until) reaction = null
    }
  }
}

app.addEventListener('click', event => {
  const button = event.target.closest('[data-action]')
  const tile = event.target.closest('[data-tile]')
  if (!button && !tile) return
  sound.unlock()
  const prior = game && [game.phase,game.revision]
  advance(performance.now())
  if (prior && (prior[0] !== game?.phase || prior[1] !== game?.revision)) return
  if (tile && !modal && game && game.phase !== 'move') {
    selected = Number(tile.dataset.tile)
    render()
    const panel = app.querySelector('.decision')
    if (panel) panel.scrollTop = 0
    return
  }
  if (!button || button.disabled) return
  const { action } = button.dataset
  const arg = Number(button.dataset.arg)
  if (action === 'home') return showHome()
  if (action === 'setup') { screen = 'setup'; game = null }
  else if (action === 'resume') return start(true)
  else if (action === 'new') return start(false)
  else if (action === 'start') {
    if (readSave(storage)) modal = {kind:'overwrite'}
    else return start(false)
  } else if (action === 'cancel') modal = null
  else if (action === 'close-tile') selected = -1
  else if (action === 'stage') stage = arg
  else if (action === 'fixed') fixed = arg
  else if (action === 'audio-toggle') {
    audioMuted = !audioMuted
    sound.mute(audioMuted)
    remember('machitori-muted',audioMuted ? '1' : '0')
  } else if (action === 'dice-skin' && diceSkins().some(([id])=>id===button.dataset.arg)) {
    diceSkin = button.dataset.arg
    remember('machitori-dice-skin',diceSkin)
  }
  else if (['menu','hand','sell-list'].includes(action)) modal = {kind:action}
  else if (action.startsWith('confirm-')) modal = {kind:action.slice(8),arg}
  else {
    const revision = game.revision
    const phase = game.phase
    const actor = game.active
    const lotsBefore = game.lots.map(lot=>lot ? {...lot} : null)
    const gameAction = action === 'fixed-roll' ? 'roll' : action === 'roll' && pendingAim >= 0 ? 'aim' : action
    const gameArg = action === 'fixed-roll' ? fixed : gameAction === 'aim' && action === 'roll' ? pendingAim : arg
    if (act(game,gameAction,gameArg)) {
      recordEffects(lotsBefore)
      if (gameAction === 'roll' || gameAction === 'aim') { lastStep = 0; sound.play('roll') }
      if (game.result) sound.play('win')
      if (action === 'buy' || action === 'takeover') react(actor, 'purchase')
      if (action === 'build') react(actor, 'build')
      if (phase === 'debt' && game.phase !== 'debt') react(actor, 'pay')
      modal = null
      selected = -1
      if (phase !== game.phase) {
        stage = 0
        const panel = app.querySelector('.decision')
        if (panel) panel.scrollTop = 0
      }
      if (revision !== game.revision || game.result) save()
    }
  }
  render()
  if (modal && (action.startsWith('confirm-') || ['menu','hand','sell-list','start'].includes(action))) {
    app.querySelector('.dialog')?.focus()
  }
})

app.addEventListener('keydown', event => {
  const tile = event.target.closest('[data-tile]')
  if (tile && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    tile.dispatchEvent(new MouseEvent('click',{bubbles:true}))
  }
  if (event.key === 'Escape' && modal) {
    modal = null
    render()
  }
})
document.addEventListener('visibilitychange', () => {
  last = performance.now()
  sound.music(!document.hidden && screen === 'game' && Boolean(game && !game.result))
})
async function boot() {
  try {
    await loadAssets()
    if (!diceSkins().some(([id]) => id === diceSkin)) diceSkin = diceSkins()[0][0]
    render()
    requestAnimationFrame(frame)
  } catch (error) {
    console.error(error)
    app.textContent = 'ゲーム素材の読み込みに失敗しました。HTTPサーバー経由で開き、再読み込みしてください。'
  }
}

function frame(now) {
  advance(now)
  requestAnimationFrame(frame)
}

await boot()
