// The dither tile of effects.md (Dither): 64 x 64 blue noise by void-and-cluster (Ulichney 1993), each pixel its rank
// 0..4095 in the order the method fills the tile, published as rank >> 4, one byte a pixel, rows top to bottom.
//   node tools/dither-tile.mjs [--header <path>]   writes data/dither-tile.json; with --header also a C++ header of the bytes
// Deterministic: a fixed seed for the starting pattern, ties broken by the lowest index.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const N = 64,
  A = N * N,
  SIGMA = 1.5
const here = path.dirname(fileURLToPath(import.meta.url))

// the energy one pixel adds round it: a toroidal Gaussian
const kernel = new Float64Array(A)
for (let y = 0; y < N; ++y)
  for (let x = 0; x < N; ++x) {
    const dx = Math.min(x, N - x),
      dy = Math.min(y, N - y)
    kernel[y * N + x] = Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA * SIGMA))
  }
const addEnergy = (E, p, sign) => {
  const px = p % N,
    py = (p / N) | 0
  for (let y = 0; y < N; ++y) {
    const ky = ((y - py + N) % N) * N
    for (let x = 0; x < N; ++x) E[y * N + x] += sign * kernel[ky + ((x - px + N) % N)]
  }
}
const energyOf = (bits) => {
  const E = new Float64Array(A)
  for (let p = 0; p < A; ++p) if (bits[p]) addEnergy(E, p, 1)
  return E
}
// the tightest cluster: the set pixel of most energy; the largest void: the unset pixel of least
const tightest = (bits, E, want) => {
  let best = -1
  for (let p = 0; p < A; ++p) if (bits[p] === want && (best < 0 || E[p] > E[best])) best = p
  return best
}
const largest = (bits, E, want) => {
  let best = -1
  for (let p = 0; p < A; ++p) if (bits[p] === want && (best < 0 || E[p] < E[best])) best = p
  return best
}

// the starting pattern: a tenth of the pixels from a fixed sequence, then relaxed until the tightest cluster is the largest void
let s = 0x2545f491
const rnd = () => {
  s ^= s << 13
  s >>>= 0
  s ^= s >>> 17
  s ^= s << 5
  s >>>= 0
  return s / 4294967296
}
const start = new Uint8Array(A)
let ones = 0
while (ones < A / 10) {
  const p = Math.floor(rnd() * A)
  if (!start[p]) {
    start[p] = 1
    ++ones
  }
}
{
  const E = energyOf(start)
  for (;;) {
    const c = tightest(start, E, 1)
    start[c] = 0
    addEnergy(E, c, -1)
    const v = largest(start, E, 0)
    if (v === c) {
      start[c] = 1
      addEnergy(E, c, 1)
      break
    }
    start[v] = 1
    addEnergy(E, v, 1)
  }
}

const rank = new Int32Array(A).fill(-1)
{
  // (phase 1: the starting pattern's pixels ranked down, tightest cluster first)
  const bits = start.slice(),
    E = energyOf(bits)
  for (let r = ones - 1; r >= 0; --r) {
    const c = tightest(bits, E, 1)
    bits[c] = 0
    addEnergy(E, c, -1)
    rank[c] = r
  }
}
{
  // (phase 2 to half full, then phase 3 to full: each next rank the largest void, its energy that of the set pixels to half
  // way, then that of the unset ones - so the second half's pattern is blue noise too)
  const bits = start.slice()
  let E = energyOf(bits)
  for (let r = ones; r < A / 2; ++r) {
    const v = largest(bits, E, 0)
    bits[v] = 1
    addEnergy(E, v, 1)
    rank[v] = r
  }
  const inv = new Uint8Array(A)
  for (let p = 0; p < A; ++p) inv[p] = bits[p] ? 0 : 1
  E = energyOf(inv)
  for (let r = A / 2; r < A; ++r) {
    const c = tightest(inv, E, 1)
    inv[c] = 0
    addEnergy(E, c, -1)
    rank[c] = r
  }
}
if (rank.some((r) => r < 0)) throw new Error('a pixel was not ranked')

const bytes = Array.from(rank, (r) => r >> 4)
const hex = Buffer.from(bytes).toString('hex')
const data = {
  about:
    'The dither tile of the Effects page: 64 x 64, one byte a pixel, rows top to bottom; the byte b gives the uniform value u = (b + 0.5) / 256 and the noise n = u < 0.5 ? sqrt(2u) - 1 : 1 - sqrt(2 - 2u).',
  size: N,
  hex,
}
const out = path.join(here, '..', 'data', 'dither-tile.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, JSON.stringify(data, null, 1) + '\n')
console.log(`wrote ${out}: first bytes ${bytes.slice(0, 8).join(' ')}`)

const k = process.argv.indexOf('--header')
if (k > 0) {
  const rows = []
  for (let y = 0; y < N; ++y) rows.push('    ' + bytes.slice(y * N, y * N + N).join(',') + ',')
  fs.writeFileSync(
    process.argv[k + 1],
    '#pragma once\n// The dither tile of effects.md, as the spec publishes it (conformance/data/dither-tile.json, made by\n// conformance/tools/dither-tile.mjs): 64 x 64 bytes, rows top to bottom. Generated: not edited by hand.\n#include <cstdint>\n\nnamespace ooidget_ui::dither {\ninline constexpr int kTile = 64;\ninline constexpr uint8_t kTileBytes[kTile * kTile] = {\n' +
      rows.join('\n') +
      '\n};\n}\n',
  )
  console.log(`wrote ${process.argv[k + 1]}`)
}
