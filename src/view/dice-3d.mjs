import { diceTexture, template } from './assets.mjs'
import { animateDice } from '../motion/dice.mjs'
export { ROLL_ANIMATION } from '../motion/dice.mjs'

const faceRotations = [
  'rotateY(0deg)', 'rotateY(90deg)', 'rotateX(90deg)',
  'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)',
]
export function mountDice(stage, faces, skin = 'ivory') {
  const textures = faceRotations.map((_, i) => diceTexture(skin, i + 1))
  if (!textures.every(Boolean)) return null
  stage.innerHTML = template('dice', {cubes: faces.map((_, index) => `<div class="machitori-dice__landing" style="--offset:calc(var(--edge) * ${index ? .77 : -.77})" aria-hidden="true">
      <div class="machitori-dice__flight"><div class="machitori-dice__camera">
        <div class="machitori-dice__cube">
          ${textures.map((url, i) => `<span class="machitori-dice__face" data-face="${i+1}"
            style="background-image:url(&quot;${url}&quot;);transform:${faceRotations[i]} translateZ(var(--half-edge))"></span>`).join('')}
        </div></div></div></div>`).join('')})
  const result = stage.querySelector('.dice-total')
  const flights = [...stage.querySelectorAll('.machitori-dice__flight')]
  const cubes = [...stage.querySelectorAll('.machitori-dice__cube')]
  return animateDice(cubes, flights, faces, ([a, b]) => {
    result.setAttribute('aria-label', `出目 ${a} と ${b}、合計 ${a+b}`)
    result.textContent = String(a + b)
  })
}
