// Writes cluster.ooidget.json: an instrument cluster as Ooidget components. Run: node make.mjs. (components/ holds the same component as a file of its own, for tools that read folders.)
// One root widget (1280 x 480, a common cluster panel) whose layers read its state; the road is drawn from state by an
// svgExpr, so the host only feeds values (speed, distance, time) and the frame follows.
import { writeFileSync } from 'node:fs'

const W = 1280,
  H = 480
const ink = '#e9eef3',
  dim = '#8a96a3',
  faint = '#56616d',
  accent = '#4fd1c5',
  warn = '#ff5a5f'
const fill = (color) => [{ type: 'fill', color }]
const text = (t, box, size, extra = {}) => ({ text: t, box, size, color: ink, font: 'Inter', weight: 500, ...extra })

// The road: a perspective lane from the horizon, its dashes moving with s.trip (metres driven), and a car ahead
// whose distance follows s.gap. Drawn in the scene box's own coordinates (1000 x 330).
const road = `(() => {
  const w = 1000, h = 330, hx = 500, hy = 96;
  const lane = (x) => hx + (x - hx) * 1;
  let o = '<g transform="translate(140 34)"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4f4f5"/><stop offset="1" stop-color="#b9dcdf"/></linearGradient><linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7b9bb"/><stop offset="1" stop-color="#d3dcdd"/></linearGradient></defs><clipPath id="scene"><rect width="1000" height="330" rx="26"/></clipPath><g clip-path="url(#scene)"><rect width="1000" height="330" fill="url(#sky)"/>';
  // buildings either side: blocks that slide past as the trip grows
  for (let i = 0; i < 9; i++) {
    const k = ((i * 137 + s.trip * 0.9) % 900) / 900, depth = 1 - k, sc = 0.25 + k * 1.6;
    const bw = 70 * sc, bh = (80 + (i % 3) * 40) * sc, gx = 260 * sc + 40;
    const y = hy + 4 * sc - bh, a = (0.18 + k * 0.35).toFixed(2);
    o += '<rect x="' + (hx - gx - bw).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="#bfe3e6" opacity="' + a + '"/>';
    o += '<rect x="' + (hx + gx).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="#bfe3e6" opacity="' + a + '"/>';
  }
  o += '<path d="M' + hx + ' ' + hy + ' L1000 ' + h + ' L0 ' + h + ' Z" fill="url(#asphalt)"/>';
  o += '<path d="M' + (hx - 6) + ' ' + hy + ' L90 ' + h + '" stroke="#e8f4f5" stroke-width="3" opacity=".7"/>';
  o += '<path d="M' + (hx + 6) + ' ' + hy + ' L910 ' + h + '" stroke="#e8f4f5" stroke-width="3" opacity=".7"/>';
  // centre dashes: 12 per stretch, their phase from the trip
  for (let i = 0; i < 12; i++) {
    const k = ((i / 12) + (s.trip % 6) / 72) % 1, z0 = k * k, z1 = Math.min(1, (k + 0.035) * (k + 0.035));
    const y0 = hy + (h - hy) * z0, y1 = hy + (h - hy) * z1;
    o += '<path d="M' + hx + ' ' + y0.toFixed(1) + ' L' + hx + ' ' + y1.toFixed(1) + '" stroke="#ffffff" stroke-width="' + (1 + k * 7).toFixed(1) + '" opacity=".85"/>';
  }
  // the car ahead: smaller and higher the larger the gap
  if (s.gap > 0) {
    const k = Math.max(0.12, Math.min(1, 18 / s.gap)), cw = 230 * k, ch = 140 * k;
    const cx = hx + 70 * k, cy = hy + (h - hy) * (0.35 + 0.55 * k) - ch;
    o += '<g transform="translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')">';
    o += '<ellipse cx="0" cy="' + (ch * 0.98).toFixed(1) + '" rx="' + (cw * 0.55).toFixed(1) + '" ry="' + (ch * 0.08).toFixed(1) + '" fill="#000" opacity=".25"/>';
    o += '<rect x="' + (-cw / 2).toFixed(1) + '" y="' + (ch * 0.35).toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + (ch * 0.55).toFixed(1) + '" rx="' + (ch * 0.12).toFixed(1) + '" fill="#2b2f36"/>';
    o += '<path d="M' + (-cw * 0.38).toFixed(1) + ' ' + (ch * 0.38).toFixed(1) + ' L' + (-cw * 0.28).toFixed(1) + ' ' + (ch * 0.05).toFixed(1) + ' L' + (cw * 0.28).toFixed(1) + ' ' + (ch * 0.05).toFixed(1) + ' L' + (cw * 0.38).toFixed(1) + ' ' + (ch * 0.38).toFixed(1) + ' Z" fill="#1d2127"/>';
    o += '<rect x="' + (-cw * 0.42).toFixed(1) + '" y="' + (ch * 0.5).toFixed(1) + '" width="' + (cw * 0.22).toFixed(1) + '" height="' + (ch * 0.07).toFixed(1) + '" rx="2" fill="${warn}"' + (s.braking ? '' : ' opacity=".55"') + '/>';
    o += '<rect x="' + (cw * 0.2).toFixed(1) + '" y="' + (ch * 0.5).toFixed(1) + '" width="' + (cw * 0.22).toFixed(1) + '" height="' + (ch * 0.07).toFixed(1) + '" rx="2" fill="${warn}"' + (s.braking ? '' : ' opacity=".55"') + '/>';
    o += '</g>';
  }
  // the lane the assist holds: a soft band, while it is on
  if (s.assist) o += '<path d="M' + (hx - 20) + ' ' + hy + ' L' + (hx - 330) + ' ' + h + ' L' + (hx + 330) + ' ' + h + ' L' + (hx + 20) + ' ' + hy + ' Z" fill="${accent}" opacity=".10"/>';
  return o + '</g></g>';
})()`

const arrow =
  '<path d="M6 34 V16 a6 6 0 0 1 6 -6 H28" fill="none" stroke="#111" stroke-width="5" stroke-linecap="round"/><path d="M24 2 L34 10 L24 18 Z" fill="#111"/>'

const cluster = {
  spec: '0.1',
  about:
    'An instrument cluster: speed, navigation, media, driver assistance, gear, range. Original example for the Ooidget specification.',
  widget: {
    size: [W, H],
    role: 'group',
    label: "'Instrument cluster'",
    state: {
      speed: 0,
      limit: 90,
      gear: 'D',
      mode: 'NORMAL',
      time: '12:00',
      temp: 22,
      driver: 'Driver',
      battery: 50,
      range: 164,
      odo: 17321,
      trip: 0,
      gap: 30,
      braking: false,
      assist: true,
      nav: { dist: '1.5 km', street: 'Harbour Road', eta: '44 min', arrive: '12:44', left: '89 km' },
      track: 'Northern Lights',
      artist: 'The Tides',
      playing: true,
    },
    defs: '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dff3f4"/><stop offset="1" stop-color="#b7dadd"/></linearGradient><linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb4b6"/><stop offset="1" stop-color="#c9d3d4"/></linearGradient>',
    regions: { play: [452, 400, 44, 44], mode: [800, 396, 190, 52], assist: [560, 392, 200, 60] },
    layers: [
      // the panel and its glass
      {
        shape: 'rect',
        radius: 40,
        effects: [
          {
            type: 'fill',
            linear: {
              angle: 180,
              stops: [
                [0, '#11151a'],
                [1, '#07090c'],
              ],
            },
          },
          { type: 'stroke', width: 1, color: '#ffffff', opacity: 0.08 },
        ],
      },
      // the scene, framed
      { svgExpr: road },
      {
        shape: 'rect',
        box: [140, 34, 1000, 330],
        radius: 26,
        effects: [
          { type: 'stroke', width: 2, color: accent, opacity: 0.35 },
          { type: 'innerShadow', blur: 30, color: '#000000', opacity: 0.35 },
        ],
      },
      // status bar over the scene
      { shape: 'rect', box: [440, 34, 400, 32], radius: 12, effects: fill('#0b0e12') },
      text('s.time', [470, 34, 70, 32], 13, { color: ink }),
      text('`${s.temp}°`', [560, 34, 60, 32], 13, { color: ink }),
      text('s.driver', [630, 34, 110, 32], 13, { color: ink }),
      text("'5G'", [770, 34, 50, 32], 12, { color: dim, align: 'right' }),
      // navigation: the next turn, the street, the trip
      {
        shape: 'rect',
        box: [140, 70, 330, 74],
        radius: 14,
        effects: [{ type: 'fill', color: '#e9eef0', opacity: 0.88 }],
      },
      { svg: '<g transform="translate(160 86)">' + arrow + '</g>' },
      text('s.nav.dist', [214, 78, 240, 32], 22, { color: '#111', weight: 600 }),
      text('s.nav.street', [214, 108, 240, 26], 14, { color: '#30363d' }),
      {
        shape: 'rect',
        box: [140, 148, 330, 30],
        radius: 10,
        effects: [{ type: 'fill', color: '#ffffff', opacity: 0.92 }],
      },
      text('`⏱ ${s.nav.eta}    ⚑ ${s.nav.arrive}    ↦ ${s.nav.left}`', [156, 148, 310, 30], 13, {
        color: '#111',
        weight: 600,
      }),
      // speed
      text("'km/h'", [176, 196, 140, 30], 20, { color: '#111', weight: 500 }),
      text('Math.round(s.speed)', [150, 220, 300, 130], 124, { color: '#111', weight: 800 }),
      // over the limit: the number is ringed in red
      {
        shape: 'rect',
        box: [146, 226, 260, 118],
        radius: 18,
        effects: [{ type: 'stroke', width: 3, color: warn }],
        when: 's.speed > s.limit + 2',
      },
      // bottom bar: limit, media, assist, gear and mode, odometer, battery
      {
        shape: 'ellipse',
        box: [196, 404, 40, 40],
        effects: [
          { type: 'fill', color: '#ffffff' },
          { type: 'stroke', width: 5, color: warn, position: 'inside' },
        ],
      },
      text('s.limit', [196, 404, 40, 40], 15, { color: '#111', weight: 700, align: 'center' }),
      text("'limit'", [244, 404, 60, 40], 12, { color: dim }),
      {
        shape: 'rect',
        box: [392, 402, 46, 46],
        radius: 6,
        effects: [
          {
            type: 'fill',
            linear: {
              angle: 135,
              stops: [
                [0, '#4fd1c5'],
                [1, '#6b46c1'],
              ],
            },
          },
        ],
      },
      { svg: '<path transform="translate(452 400)" d="M14 10 L34 22 L14 34 Z" fill="#ffffff"/>', when: '!s.playing' },
      {
        svg: '<g transform="translate(452 400)"><rect x="13" y="10" width="7" height="24" rx="2" fill="#fff"/><rect x="26" y="10" width="7" height="24" rx="2" fill="#fff"/></g>',
        when: 's.playing',
      },
      text("'Now playing'", [502, 400, 120, 20], 11, { color: dim }),
      text('s.track', [502, 418, 150, 26], 15, { weight: 600 }),
      text("s.assist ? 'Lane assist' : 'Assist off'", [580, 404, 160, 40], 18, { weight: 600, align: 'center' }),
      { shape: 'rect', box: [604, 446, 112, 3], radius: 2, effects: fill(accent), when: 's.assist' },
      text('s.gear', [810, 396, 50, 52], 40, { weight: 800 }),
      text('s.mode', [866, 396, 130, 52], 18, { weight: 700 }),
      text("'Odo'", [1004, 404, 40, 40], 13, { color: dim }),
      text('`${Math.floor(s.odo)} km`', [1040, 404, 100, 40], 14, { weight: 600 }),
      { shape: 'rect', box: [1148, 412, 30, 24], radius: 5, effects: [{ type: 'stroke', width: 2, color: ink }] },
      {
        shape: 'rect',
        boxExpr: '[1152, 416, Math.max(1, 22 * s.battery / 100), 16]',
        radius: 2,
        effects: fill(accent),
      },
      text('`${Math.round(s.battery)}%`', [1184, 400, 70, 26], 16, { weight: 700 }),
      text('`${Math.round(s.range)} km`', [1184, 422, 70, 22], 12, { color: dim }),
    ],
    behaviour: `({
      click(s, ui) {
        if (ui.region === 'play') return { playing: !s.playing };
        if (ui.region === 'assist') return { assist: !s.assist };
        if (ui.region === 'mode') return { mode: s.mode === 'NORMAL' ? 'SPORT' : s.mode === 'SPORT' ? 'ECO' : 'NORMAL' };
      }
    })`,
  },
}

writeFileSync(
  new URL('./cluster.ooidget.json', import.meta.url),
  JSON.stringify({ spec: '0.1', root: 'cluster', components: { cluster } }, null, 1),
)
console.log('wrote cluster.ooidget.json')
