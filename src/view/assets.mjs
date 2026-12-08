const assetRoot = new URL('../../assets/', import.meta.url)
const manifestUrl = new URL('manifest.json', assetRoot)
let theme = {}
const images = new Map()
const templates = new Map()

// Theme files are trusted project files shipped alongside the game.
function resolveAsset(base, file) {
  const url = new URL(file, base)
  if (!url.href.startsWith(assetRoot.href)) throw new Error('Asset outside assets/')
  return url
}

async function fetchAsset(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Asset unavailable: ' + url.pathname)
  return response
}

export async function loadAssets() {
  const config = await (await fetchAsset(manifestUrl)).json()
  const themeUrl = resolveAsset(assetRoot, config.theme)
  theme = await (await fetchAsset(themeUrl)).json()
  const base = new URL('.', themeUrl)
  const files = [
    ...Object.values(theme.board),
    ...Object.values(theme.buildings),
    ...Object.values(theme.characters).flatMap(character => Object.values(character.poses)),
    ...Object.values(theme.diceSkins).flatMap(skin => skin.faces),
  ].filter(Boolean)
  await Promise.all([
    ...Object.entries(theme.templates).map(async ([id, file]) => {
      const response = await fetchAsset(resolveAsset(base, file))
      templates.set(id, await response.text())
    }),
    ...theme.styles.map(async file => {
      const url = resolveAsset(base, file)
      await new Promise((resolve, reject) => {
        const link = document.createElement('link')
        link.rel = 'stylesheet'
        link.href = url.href
        link.onload = resolve
        link.onerror = () => reject(new Error('Stylesheet unavailable: ' + url.pathname))
        document.head.append(link)
      })
    }),
    ...[...new Set(files)].map(async file => {
      const url = resolveAsset(base, file)
      const image = new Image()
      image.src = url.href
      try {
        await image.decode()
        images.set(file, url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;'))
      } catch {
        console.warn('Image unavailable:', url.pathname)
      }
    }),
  ])
}

export function template(name, fields) {
  return templates.get(name).replace(/\{\{([a-z]+)\}\}/g, (_, key) => fields[key] ?? '')
}

export function assetPath(group, ...keys) {
  const file = keys.reduce((entry, key) => entry?.[key], theme[group])
  return images.get(file)
}

export function playerCharacter(playerId) {
  return theme.players?.[playerId]
}

export function diceSkins() {
  return Object.entries(theme.diceSkins ?? {})
}

export function diceTexture(id, face) {
  return assetPath('diceSkins', id, 'faces', face - 1)
}
