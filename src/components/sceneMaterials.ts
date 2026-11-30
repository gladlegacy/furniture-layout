import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

function canvas(size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const node = document.createElement('canvas')
  node.width = size
  node.height = size
  const ctx = node.getContext('2d')
  if (ctx) paint(ctx, size)
  const texture = new CanvasTexture(node)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function noise(ctx: CanvasRenderingContext2D, size: number, alpha: number) {
  const data = ctx.getImageData(0, 0, size, size)
  const pixels = data.data
  for (let i = 0; i < pixels.length; i += 4) {
    const n = (Math.random() - 0.5) * alpha
    pixels[i] = Math.max(0, Math.min(255, pixels[i]! + n))
    pixels[i + 1] = Math.max(0, Math.min(255, pixels[i + 1]! + n))
    pixels[i + 2] = Math.max(0, Math.min(255, pixels[i + 2]! + n))
  }
  ctx.putImageData(data, 0, 0)
}

const woodFloor = canvas(512, (ctx, size) => {
  const plank = 64
  const tones = ['#c9a06c', '#d4ad7a', '#c19662', '#dcb887', '#b98d58']
  for (let y = 0, row = 0; y < size; y += plank, row++) {
    ctx.fillStyle = tones[row % tones.length]!
    ctx.fillRect(0, y, size, plank - 1)
    ctx.fillStyle = 'rgba(90, 55, 25, 0.18)'
    ctx.fillRect(0, y + plank - 2, size, 2)
    const shift = (row % 2) * 96
    for (let x = shift; x < size + 128; x += 168) {
      ctx.fillRect(x, y, 1.5, plank)
    }
  }
  noise(ctx, size, 14)
})

const oak = canvas(256, (ctx, size) => {
  ctx.fillStyle = '#c4a06a'
  ctx.fillRect(0, 0, size, size)
  for (let x = 0; x < size; x += 7) {
    ctx.fillStyle = x % 21 === 0 ? 'rgba(90, 50, 18, 0.16)' : 'rgba(255, 230, 190, 0.1)'
    ctx.fillRect(x, 0, 3, size)
  }
  noise(ctx, size, 10)
})

const tile = canvas(256, (ctx, size) => {
  ctx.fillStyle = '#d8ddd8'
  ctx.fillRect(0, 0, size, size)
  const step = 64
  ctx.strokeStyle = '#b7beb8'
  ctx.lineWidth = 3
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      ctx.fillStyle = (x + y) % (step * 2) === 0 ? '#e7ece8' : '#dfe4e0'
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4)
    }
  }
  noise(ctx, size, 8)
})

const plaster = canvas(128, (ctx, size) => {
  ctx.fillStyle = '#f3efe6'
  ctx.fillRect(0, 0, size, size)
  noise(ctx, size, 7)
})

const fabric = canvas(128, (ctx, size) => {
  ctx.fillStyle = '#d8ddd4'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1)
  noise(ctx, size, 9)
})

export function woodFloorMap(repeatX: number, repeatY: number) {
  const map = woodFloor.clone()
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(Math.max(1.2, repeatX), Math.max(1.2, repeatY))
  map.needsUpdate = true
  return map
}

export function tileFloorMap(repeatX: number, repeatY: number) {
  const map = tile.clone()
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(Math.max(1.4, repeatX), Math.max(1.4, repeatY))
  map.needsUpdate = true
  return map
}

export function oakMap() {
  return oak
}

export function plasterMap() {
  return plaster
}

export function fabricMap() {
  return fabric
}

const grass = canvas(256, (ctx, size) => {
  ctx.fillStyle = '#4f7a3c'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    ctx.fillStyle = i % 3 === 0 ? '#6a9450' : i % 3 === 1 ? '#3d6230' : '#587e42'
    ctx.fillRect(x, y, 1.6, 3.4)
  }
  noise(ctx, size, 12)
})

const asphalt = canvas(256, (ctx, size) => {
  ctx.fillStyle = '#6d6a66'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.fillRect(size * 0.48, 0, 6, size)
  noise(ctx, size, 16)
})

const pavement = canvas(256, (ctx, size) => {
  ctx.fillStyle = '#c5c0b6'
  ctx.fillRect(0, 0, size, size)
  const step = 64
  ctx.strokeStyle = 'rgba(90, 86, 78, 0.22)'
  ctx.lineWidth = 2
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2)
    }
  }
  noise(ctx, size, 10)
})

export function grassMap(repeatX: number, repeatY: number) {
  const map = grass.clone()
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(Math.max(4, repeatX), Math.max(4, repeatY))
  map.needsUpdate = true
  return map
}

export function asphaltMap(repeatX: number, repeatY: number) {
  const map = asphalt.clone()
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(Math.max(2, repeatX), Math.max(2, repeatY))
  map.needsUpdate = true
  return map
}

const facade = canvas(256, (ctx, size) => {
  ctx.fillStyle = '#d4cdc2'
  ctx.fillRect(0, 0, size, size)
  for (let y = 18; y < size - 8; y += 42) {
    for (let x = 10; x < size - 8; x += 32) {
      ctx.fillStyle = '#7e96a6'
      ctx.fillRect(x, y, 16, 22)
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.fillRect(x, y, 16, 7)
    }
  }
  noise(ctx, size, 8)
})

export function facadeMap(repeatX: number, repeatY: number) {
  const map = facade.clone()
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(Math.max(1.2, repeatX), Math.max(1.6, repeatY))
  map.needsUpdate = true
  return map
}

export function pavementMap(repeatX: number, repeatY: number) {
  const map = pavement.clone()
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.repeat.set(Math.max(2, repeatX), Math.max(2, repeatY))
  map.needsUpdate = true
  return map
}

export const WALL_PAINT = '#f4f0e8'
export const SKIRT = '#8d7354'
export const GLASS = '#9eb8c4'
export const CHROME = '#c9ced3'
export const CERAMIC = '#f4f7f6'
export const WATER = '#7ea8b4'
