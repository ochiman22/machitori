const stopAngles = [[90,0,0], [0,0,-90], [0,0,0], [180,0,0], [0,0,90], [-90,0,0]]
const durations = [850, 980]
export const ROLL_ANIMATION = Math.max(...durations)

const rotation = ([x,y,z]) => `rotateX(${x}deg) rotateY(${y}deg) rotateZ(${z}deg)`

export function animateDice(cubes, flights, faces, reveal) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const animations = []
  let revealed = false
  faces.forEach((face, i) => {
    const end = stopAngles[face - 1]
    const direction = i ? 1 : -1
    cubes[i].style.transform = rotation(end)
    cubes[i].dataset.top = face
    if (reduced.matches || typeof cubes[i].animate !== 'function') return
    const duration = durations[i]
    const tumble = end.map((angle, axis) => angle + direction * (axis ? 360 : 720))
    const pair = [
      cubes[i].animate([
        {transform:rotation([0,0,0]),offset:0},
        {transform:rotation(tumble.map((x,j)=>x*.82+(j===1?7:0))),offset:.64},
        {transform:rotation(tumble.map((x,j)=>x+(j===0?11:-4))),offset:.86},
        {transform:rotation(tumble),offset:1},
      ], {duration, easing:'cubic-bezier(.17,.43,.28,1)'}),
      flights[i].animate([
        {transform:`translate(calc(var(--travel) * ${direction}), ${i ? '16px' : '-22px'}) rotateZ(${direction*13}deg)`, opacity:1, offset:0},
        {transform:`translate(calc(var(--travel) * ${direction * .58}), calc(var(--edge) * -.72))`, opacity:1, offset:.23},
        {transform:'translateY(0)', offset:.50},
        {transform:'translateY(-10px)', offset:.64},
        {transform:'translateY(0)', offset:.77},
        {transform:'translateY(-3px)', offset:.87},
        {transform:'translateY(0)', offset:1},
      ], {duration, easing:'ease-out'}),
    ]
    for (const animation of pair) {
      animation.pause()
      animation.currentTime = 0
      animations.push([animation, duration])
    }
  })
  return {
    seek(elapsed) {
      for (const [animation, duration] of animations) {
        animation.currentTime = Math.min(elapsed, duration)
      }
      if ((reduced.matches || elapsed >= ROLL_ANIMATION) && !revealed) {
        revealed = true
        reveal(faces)
      }
    },
    clear() {
      for (const [animation] of animations) animation.cancel()
    },
  }
}
