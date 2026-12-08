import { MAP } from '../data/harbor.mjs'

const GRID_SIZE = 9
export const edge = GRID_SIZE - 1
const range = Array.from({length: edge}, (_, i) => i)
const perimeter = [
  ...range.map(i => [edge-i, edge]),
  ...range.map(i => [0, edge-i]),
  ...range.map(i => [i, 0]),
  ...range.map(i => [edge, i]),
]
const project = (x, y) => [800 + (x-y)*80, 112 + (x+y)*42]
export const point = index => project(...perimeter[index])

const rectangle = (first, last) => [[first,first],[last,first],[last,last],[first,last]]
const polygon = points => `M${points.join('L')}Z`
const center = project(0,0)
function localProject(points) {
  return points.map(([x,y])=>{
    const [px,py] = project(x,y)
    return [px-center[0],py-center[1]]
  })
}

export const cellOutline = polygon(localProject(rectangle(-.498,.498)))

function pawnAnchor(positions, id) {
  const index = positions[id]
  const [x, y] = point(index)
  const offset = positions[0] === positions[1] ? (id ? 35 : -35) : 0
  return [x + offset, y]
}

export function pawnFrames(positions, active = -1, distance = 0) {
  const wholeSteps = Math.floor(distance)
  const from = positions.map((index, id) => (index + (id === active ? wholeSteps : 0)) % MAP.length)
  const to = from.map((index, id) => (index + (id === active ? 1 : 0)) % MAP.length)
  // Pause briefly on each square, then ease into the next leg.
  const fraction = Math.min(1, (distance - wholeSteps) / .81)
  const progress = fraction * fraction * (3 - 2 * fraction)
  return from.map((index, id) => {
    const [x, y] = pawnAnchor(from, id)
    const [nextX, nextY] = pawnAnchor(to, id)
    return {
      index: fraction === 1 ? to[id] : index,
      direction: nextX < x ? 'left' : 'right',
      transform: `translate(${x + (nextX - x) * progress} ${y + (nextY - y) * progress}) scale(1.64) translate(0 -12)`,
    }
  })
}

export function cornerOutline(index) {
  const [x,y] = perimeter[index]
  const left = x === 0 ? -.60 : -.498
  const right = x === edge ? .60 : .498
  const top = y === 0 ? -.60 : -.498
  const bottom = y === edge ? .60 : .498
  return polygon(localProject([[left,top],[right,top],[right,bottom],[left,bottom]]))
}

