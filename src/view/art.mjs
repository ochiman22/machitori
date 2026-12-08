import { MAP } from '../data/harbor.mjs'
import { assetPath, diceTexture, playerCharacter } from './assets.mjs'
import { pawnFrames, point, edge, cellOutline, cornerOutline } from '../motion/board.mjs'

export function mapBackground() {
  const source = assetPath('board', 'background')
  return source ? `<img class="harbor-background" src="${source}" alt="">` : ''
}

function sprite(source, x, y, width, height, align = 'xMidYMax meet') {
  return source ? `<image href="${source}" x="${x}" y="${y}" width="${width}" height="${height}"
    preserveAspectRatio="${align}" pointer-events="none"/>` : ''
}

const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`
const ellipse = (cx,cy,rx,ry,fill) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`
const at = (x,y,content,scale=1) => `<g transform="translate(${x} ${y}) scale(${scale})">${content}</g>`
const lotRims = ['#a6584e', '#99742e', '#56744c', '#34766a', '#7d6498', '#3d7399']
const specialNames = { event: 'イベント', sight: '観光地', stop: '足止め', start: 'START' }

export function portrait(id) {
  const characterId = playerCharacter(id)
  const source = assetPath('characters', characterId, 'poses', 'portrait')
    ?? assetPath('characters', characterId, 'poses', 'standing')
  return source ? `<svg viewBox="-38 -76 76 76" aria-hidden="true">${sprite(source, -38, -76, 76, 78, 'xMidYMin meet')}</svg>`
    : `<span aria-hidden="true">${id + 1}P</span>`
}

function pawnFigure(id, pose) {
  const characterId = playerCharacter(id)
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const preferred = reduced ? undefined : assetPath('characters', characterId, 'poses', pose)
  const source = preferred ?? assetPath('characters', characterId, 'poses', 'standing')
  const animation = pose === 'idle' && !preferred ? ' pawn-idle' :
    ['purchase', 'build', 'pay', 'win', 'lose'].includes(pose) ? ' pawn-reaction' : ''
  const drawing = source ? sprite(source, -40, -83, 80, 91) : ellipse(0,-10,11,17,id ? '#437b79' : '#ab5848')
  return `<g class="pawn-figure${animation}" data-pose="${pose}">${drawing}</g>`
}

export function resultCharacter(id, pose) {
  return `<svg viewBox="-42 -80 84 100" aria-hidden="true">${pawnFigure(id, pose)}</svg>`
}

export function marker(id, active, pose) {
  const edge = id ? '#8ec3d1' : '#dba482'
  return ellipse(0,14,25,8,'#0c1c25a0') +
    `<ellipse cx="0" cy="8" rx="23" ry="8" fill="#26343d" stroke="${edge}" stroke-width="${active ? 3 : 1.5}"/>` +
    pawnFigure(id, pose)
}

export function propertyIllustration(index, level = 0, actor = null) {
  const tile = MAP[index]
  const source = tile.kind === 'sight' ? assetPath('board', 'sight') : undefined
  const detail = source ? sprite(source, -43, -85, 86, 88)
    : level > 0 ? at(0,5,buildingArt(level),1.03) : ''
  const label = tile.kind === 'sight' ? '観光地' : level ? level + '段階の建物' : '空き地'
  const characterArt = actor === null ? '' : at(-54, 40, pawnFigure(actor, 'standing'), 1.25)
  const lotArt = sprite(assetPath('board', 'property'), -85, -42, 170, 101) + detail
  return `<div class="property-illustration">${mapBackground()}
    <svg viewBox="-112 -82 228 154" role="img" aria-label="${label}">
      ${at(actor === null ? 0 : 21, 17, lotArt, actor === null ? .98 : .8)}
      ${characterArt}
    </svg><span class="property-stage-label">${label}</span></div>`
}

function buildingArt(level) {
  return sprite(assetPath('buildings', level), -64, -95, 128, 104)
}

export function buildingThumbnail(level) {
  return `<svg class="building-thumb" viewBox="-66 -98 132 110" aria-hidden="true">${buildingArt(level)}</svg>`
}

export function pawns(game, positions, poses = []) {
  return pawnFrames(positions).map(({index,transform}, id) => ({id,index,transform}))
    .sort((first,second)=>Number(first.id === game?.active)-Number(second.id === game?.active))
    .map(({id,index,transform}) => {
      const active = id === game?.active
      const className = !game ? '' : active ? 'pawn-active' : 'pawn-inactive'
      return `<g class="${className}" data-pawn="${id}" data-position="${index}" transform="${transform}">
        ${marker(id, active, poses[id] ?? 'idle')}</g>`
    }).join('')
}

function propertyEffects(index, effect) {
  if (!effect) return ''
  const time = `--fx-delay:${-effect.elapsed}ms`
  const dust = Array.from({length:7},(_,i)=> {
    const x = (i-3)*10
    return `<circle class="lot-dust" cx="${x}" cy="2" r="${3+i%3}" style="--shift:${x*1.8}px;--lift:${-13+(i%3)*-6}px;--wait:${i*18+effect.elapsed*-1}ms"/>`
  }).join('')
  if (effect.kind !== 'sell') return `<g class="lot-effect lot-create" style="${time}">
    <ellipse class="lot-pulse" cy="1" rx="39" ry="16"/>${dust}</g>`
  const scraps = effect.level > 0 ? [
    ['left',-65,44,-23,-14], ['center',-21,43,3,9], ['right',22,43,26,17],
  ].map(([id,x,width,drift,angle]) => {
    const clip = `sell-${index}-${id}`
    return `<defs><clipPath id="${clip}"><rect x="${x}" y="-97" width="${width}" height="109"/></clipPath></defs>
      <g class="lot-fragment" style="--drift:${drift}px;--angle:${angle}deg"><g clip-path="url(#${clip})">${buildingArt(effect.level)}</g></g>`
  }).join('') : ''
  return `<g class="lot-effect lot-sale" style="${time}">${scraps}${dust}</g>`
}

export function board(game, selected, marks, positions, poses = [], effects = {}) {
  const tiles = [...MAP].sort((a,b)=>point(a.index)[1]-point(b.index)[1]).map(tile => {
    const {index} = tile
    const lot = game?.lots[index]
    const [x,y] = point(index)
    const glow = index === selected ? '#eaa054' : marks.has(index) ? '#c87948' : null
    const corner = index % edge === 0
    const shape = corner ? cornerOutline(index) : cellOutline
    const label = specialNames[tile.kind]
    const number = `<text class="plot-number" y="${label ? 23 : 4}" text-anchor="middle">${label ?? String(index + 1).padStart(2,'0')}</text>`
    const decoration = label
      ? sprite(assetPath('board', tile.kind), -18, -24, 36, 34, 'xMidYMid meet')
      : `<rect x="-15" y="11" width="30" height="6" rx="2" fill="${lotRims[tile.group]}"/>`
    const owner = lot ? path(shape, 'none', `class="tile-owner" transform="scale(.88)" stroke="${lot.owner ? '#135779' : '#913c36'}" stroke-width="2.8" ${lot.owner ? 'stroke-dasharray="6 4"' : ''}`) : ''
    const tileArt = assetPath('board', corner ? 'corner' : 'tile')
    const markup = sprite(tileArt, -88, -46, 176, 102, 'none') +
      path(shape, tileArt ? 'transparent' : '#f4ead6', `class="tile-face${corner ? ' corner-cap' : ''}"`) +
      `<g pointer-events="none">${decoration}${number}${owner}</g>` +
      (glow ? path(shape,'none',`transform="scale(.91)" pointer-events="none" stroke="${glow}" stroke-width="4"`) : '')
    return `<g class="tile" data-tile="${index}" tabindex="0" role="button" aria-label="${index+1} ${tile.name}${lot ? `、${lot.owner+1}P所有` : ''}"><title>${tile.name}</title>${at(x,y,markup)}</g>`
  }).join('')

  const structures = [...MAP].sort((a,b)=>point(a.index)[1]-point(b.index)[1]).map(tile => {
    const {index} = tile
    const [x,y] = point(index)
    const level = game?.lots[index]?.level ?? 0
    const fx = effects[index]
    const art = level > 0 ? `<g class="${fx?.kind === 'build' ? 'lot-building lot-rise' : 'lot-building'}" style="--fx-delay:${-(fx?.elapsed ?? 0)}ms">
      <ellipse cx="0" cy="3" rx="38" ry="10" fill="#193b6040"/>${buildingArt(level)}</g>` : ''
    return at(x,y,art + propertyEffects(index,fx))
  }).join('')
  return `<svg class="board" viewBox="0 -42 1600 912" aria-label="夕凪港の32マス">
    ${sprite(assetPath('board', 'surface'), 0, -42, 1600, 912, 'none')}
    ${tiles}
    <g class="board-structures" pointer-events="none">${structures}</g>
    <g class="pawns" pointer-events="none">${pawns(game,positions,poses)}</g></svg>`
}

export function die(face, skin) {
  const texture = diceTexture(skin, face)
  return texture ? `<svg viewBox="0 0 100 100" class="die" aria-hidden="true">${sprite(texture, 0, 0, 100, 100)}</svg>`
    : `<span class="die" aria-hidden="true">${face}</span>`
}
