// @ts-check

/** @typedef {{name:string, kind:'land'|'sight'|'event'|'start'|'stop',
 * group?:number, price?:number, fee?:number[], build?:number[]}} TileRecord */
/** @typedef {TileRecord & {index:number, district:number}} Tile */

export const DISTRICTS = ['埠頭', '市場', '住宅街', '展望地区']
export const GROUPS = [
  ['珊瑚', '#c35f4d', '●'], ['琥珀', '#bd791a', '▲'],
  ['若葉', '#507c4d', '■'], ['潮風', '#317d8f', '◆'],
  ['藤', '#8161a3', '✚'], ['藍', '#405889', '✦'],
]
export const RULES = {
  cash: 1000, lap: 150, rollDisplay: 1280, walkStep: 220, colorBonus: 1.5, takeover: 1.5, sale: 0.5,
}
export const EVENTS = [
  { name: '寄港の祝儀', weight: 40, cash: 100 },
  { name: '波止場の修繕', weight: 40, cash: -100 },
  { name: '出目操作', weight: 20, cash: 0 },
]
export const CARD = '出目操作'
/** @param {string} name @param {number} group @param {number} price @returns {TileRecord} */
const land = (name, group, price) => ({
  name, kind: 'land', group, price,
  fee: [0.1, 0.25, 0.4, 0.6, 0.9].map(rate => Math.floor(price * rate)),
  build: [0.3, 0.45, 0.65, 0.9].map(rate => Math.round(price * rate)),
})
/** @param {string} name @param {number} price @param {number} fee @returns {TileRecord} */
const sight = (name, price, fee) => ({ name, kind: 'sight', price, fee: [fee], build: [] })
/** @param {string} name @returns {TileRecord} */
const event = name => ({ name, kind: 'event' })
/** @type {TileRecord[]} */
const tiles = [
  { name: '出航桟橋', kind: 'start' },
  land('潮見倉庫', 0, 200), land('魚網工房', 0, 120), event('船便ポスト'),
  land('帆布商店', 0, 160), land('荷揚げ場', 1, 140), sight('夕凪灯台', 150, 30), event('船員広場'),
  land('朝市通り', 1, 180), land('燻製小屋', 1, 140), event('市場掲示板'),
  land('香辛料店', 2, 200), land('青果横丁', 2, 160), sight('屋根付き市場', 180, 36),
  event('鐘楼前'), land('花壇通り', 2, 150),
  { name: '港の検査所', kind: 'stop' }, event('街角ポスト'), land('石段長屋', 3, 180),
  land('白壁の家', 3, 200), sight('海辺の庭園', 220, 44), land('風見工房', 3, 160),
  event('辻の広場'), land('坂の書店', 4, 130),
  land('丘の喫茶店', 4, 210), event('旅人の伝言板'), land('夕映え宿', 4, 230),
  land('岬のアトリエ', 5, 190), sight('潮風展望塔', 250, 50),
  land('坂上の時計店', 5, 170), event('岬の便り'), land('星見ホテル', 5, 250),
]
/** @type {Tile[]} */
export const MAP = tiles.map((tile, index) => ({ ...tile, index, district: Math.floor(index / 8) }))
export const STOP = MAP.findIndex(tile => tile.kind === 'stop')
export const PROPERTIES = MAP.filter(tile => 'price' in tile)
export const COLOR_SETS = GROUPS.map((_, group) => MAP.filter(tile => tile.group === group).map(tile => tile.index))
export const MONOPOLIES = [
  ...DISTRICTS.map((name, district) => ({
    name: name + '区', sets: [PROPERTIES.filter(tile => tile.district === district).map(tile => tile.index)],
  })),
  { name: '全観光地', sets: [MAP.filter(tile => tile.kind === 'sight').map(tile => tile.index)] },
]
