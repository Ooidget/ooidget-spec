// Writes the Acid test's components: acid.json (the page: title, score, the tiles of the language tests, and 24
// picture checks) and the small components the checks use. Run: node make.mjs
//
// A picture check draws red where the feature under test must then draw green: wherever red shows, the runtime is
// wrong. Checks are laid out 4 to a row, 44 units square, 56 apart.
import { writeFileSync } from 'node:fs'

const W = 560,
  H = 520,
  G = '#2fb36b',
  R = '#e5484d'
const fill = (color) => [{ type: 'fill', color }]
const write = (name, c) => writeFileSync(new URL(`./${name}.json`, import.meta.url), JSON.stringify(c, null, 1) + '\n')

// the small components checks use
write('tile', {
  about: "A green square: what a check's feature draws.",
  widget: { size: [44, 44], layers: [{ shape: 'rect', effects: fill(G) }] },
})
write('dot', {
  about: 'A small green square, scaled up by a use layer.',
  widget: { size: [11, 11], layers: [{ shape: 'rect', effects: fill(G) }] },
})
write('half', {
  about: 'Half a check: a green strip.',
  widget: { size: [22, 44], layers: [{ shape: 'rect', effects: fill(G) }] },
})
write('lamp', {
  about: 'Green while on: bound to its parent.',
  widget: { size: [44, 44], state: { on: false }, layers: [{ shape: 'rect', effects: fill(G), when: 's.on' }] },
})
write('row2', {
  about: 'Two halves in a flex row.',
  widget: { size: [44, 44], layout: { dir: 'row' }, children: [{ use: 'half' }, { use: 'half' }] },
})
write('grow2', {
  about: 'Two items sharing a row by flex, from no width.',
  widget: {
    size: [44, 44],
    layout: { dir: 'row' },
    children: [
      { use: 'half', basis: 0, flex: 1 },
      { use: 'half', basis: 0, flex: 1 },
    ],
  },
})
write('col2', {
  about: 'Two halves in a flex column, each as tall as half.',
  widget: {
    size: [44, 44],
    layout: { dir: 'column' },
    children: [
      { use: 'half', basis: 22 },
      { use: 'half', basis: 22 },
    ],
  },
})
write('each2', {
  about: 'One half per item of its list.',
  widget: {
    size: [44, 44],
    state: { items: [1, 2] },
    layout: { dir: 'row' },
    children: [{ use: 'half', each: 'items' }],
  },
})

// the picture: cell i's box
const cell = (i) => [292 + (i % 4) * 56, 76 + Math.floor(i / 4) * 64]
const checks = []
const children = []
const labels = []
let count = 0
const check = (label, layers = [], child = null, seam = null) => {
  const i = count++
  const [x, y] = cell(i)
  // The red under the check is inset by a unit: drawn exactly under the green, its antialiased edges would bleed
  // through as a thin red line wherever an edge falls between pixels. For the same reason it leaves out a strip two
  // units wide where two halves of the check meet (seam: "v" between a left and a right half, "h" a top and a bottom).
  const unders =
    seam === 'v'
      ? [
          [x + 1, y + 1, 20, 42],
          [x + 23, y + 1, 20, 42],
        ]
      : seam === 'h'
        ? [
            [x + 1, y + 1, 42, 20],
            [x + 1, y + 23, 42, 20],
          ]
        : [[x + 1, y + 1, 42, 42]]
  for (const box of unders) checks.push({ shape: 'rect', box, effects: fill(R), name: `check ${i + 1}: under` })
  for (const l of layers) checks.push({ ...l, name: `check ${i + 1}: ${label}` })
  if (child) children.push({ ...child, x, y })
  labels.push({ text: `'${i + 1}'`, box: [x, y + 46, 44, 12], size: 9, color: '#8a96a3', align: 'center' })
  return [x, y]
}
const at = () => cell(count)

// frames: anchored as CSS absolute positioning
{
  const [x, y] = at()
  check('frame, four edges', [{ shape: 'rect', frame: { l: x, t: y, r: W - x - 44, b: H - y - 44 }, effects: fill(G) }])
}
{
  const [x, y] = at()
  check('frame, left top width height', [{ shape: 'rect', frame: { l: x, t: y, w: 44, h: 44 }, effects: fill(G) }])
}
{
  const [x, y] = at()
  check('frame, right bottom', [
    { shape: 'rect', frame: { r: W - x - 44, b: H - y - 44, w: 44, h: 44 }, effects: fill(G) },
  ])
}
{
  const [x, y] = at()
  check('a box', [{ shape: 'rect', box: [x, y, 44, 44], effects: fill(G) }])
}
{
  const [x, y] = at()
  check('a computed box', [{ shape: 'rect', boxExpr: `[${x}, ${y}, 44, 44]`, effects: fill(G) }])
}
{
  const [x, y] = at()
  check('a style', [{ style: 'ok', box: [x, y, 44, 44] }])
}
// conditions and values
{
  const [x, y] = at()
  check('when false hides', [
    { shape: 'rect', box: [x, y, 44, 44], effects: fill(G) },
    { shape: 'rect', box: [x, y, 44, 44], effects: fill(R), when: '1 > 2' },
  ])
}
{
  const [x, y] = at()
  check('opacity from state', [
    { shape: 'rect', box: [x, y, 44, 44], effects: fill(G) },
    { shape: 'rect', box: [x, y, 44, 44], effects: fill(R), opacityExpr: 's.zero' },
  ])
}
{
  const [x, y] = at()
  check('a function by name', [{ shape: 'rect', box: [x, y, 44, 44], effects: fill(G), when: { fn: 'yes' } }])
}
{
  const [x, y] = at()
  check('a block', [
    { shape: 'rect', box: [x, y, 44, 44], effects: fill(G), when: 'let a = 2\nlet b = 3\na * b === 6' },
  ])
}
{
  const [x, y] = at()
  check('an SVG fragment in its box', [{ svg: `<rect width="44" height="44" fill="${G}"/>`, box: [x, y, 44, 44] }])
}
{
  const [x, y] = at()
  check('a fallback layer', [
    { hologram: 'unknown', box: [x, y, 44, 44], fallback: { shape: 'rect', effects: fill(G) } },
  ])
}
// composition
check('a child at x, y', [], { use: 'tile' })
{
  const [x, y] = at()
  check('a child by frame', [], null)
  children.push({ use: 'tile', frame: { l: x, t: y, w: 44, h: 44 } })
}
{
  const [x, y] = at()
  check('a use layer, scaled', [{ use: 'dot', box: [x, y, 44, 44] }])
}
check('a flex row', [], { use: 'row2' }, 'v')
check('flex shares', [], { use: 'grow2' }, 'v')
check('a flex column', [], { use: 'col2' }, 'h')
check('repeated children', [], { use: 'each2' }, 'v')
check('a child bound to its parent', [], { use: 'lamp', bind: { on: 'lit' } })
// the sandbox: red shows when code can reach what it must not
for (const [label, cond] of [
  ['no eval', "(() => { try { eval('1'); return true } catch (e) { return false } })()"],
  ['no Function', "(() => { try { (() => {}).constructor('return 1')(); return true } catch (e) { return false } })()"],
  ['no randomness', "typeof Math.random !== 'undefined'"],
  ['no clock', "typeof Date.now !== 'undefined'"],
]) {
  const [x, y] = at()
  check(label, [
    { shape: 'rect', box: [x, y, 44, 44], effects: fill(G) },
    { shape: 'rect', box: [x, y, 44, 44], effects: fill(R), when: cond },
  ])
}

write('acid', {
  spec: '0.1',
  about:
    'The Ooidget Acid test: the score of the language tests, their tiles, and picture checks where red shows only when a runtime is wrong.',
  widget: {
    size: [W, H],
    role: 'img',
    label: '`Ooidget Acid: ${s.title}`',
    state: { lit: true, zero: 0, title: 'Acid' },
    layers: [
      {
        shape: 'rect',
        radius: 14,
        effects: [
          { type: 'fill', color: '#121519' },
          { type: 'stroke', width: 1, color: '#ffffff', opacity: 0.08 },
        ],
      },
      { text: "'Ooidget Acid'", box: [24, 18, 260, 30], size: 22, weight: 700, color: '#e9eef3' },
      { text: { fn: 'score' }, box: [W - 184, 18, 160, 30], size: 22, weight: 700, color: '#2fb36b', align: 'right' },
      { text: "'Language tests'", box: [24, 52, 240, 16], size: 11, color: '#8a96a3' },
      { svgExpr: { fn: 'grid' }, box: [24, 76, 220, 176] },
      { text: "'Rendering checks'", box: [292, 52, 240, 16], size: 11, color: '#8a96a3' },
      ...checks,
      ...labels,
      { text: { fn: 'failing' }, box: [24, H - 40, W - 48, 20], size: 10, color: '#e5484d' },
    ],
    children,
  },
})
// the style check 6 names
writeFileSync(
  new URL('./styles.json', import.meta.url),
  JSON.stringify({ ok: { radius: 0, effects: fill(G) } }, null, 1) + '\n',
)
console.log(`acid.json: ${checks.length} layers, ${children.length} children, ${labels.length} checks`)
