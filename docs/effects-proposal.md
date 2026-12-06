# Proposal: layer effects

Status: **superseded.** Its normative parts are in the published pages: [Effects](https://ooidget.org/spec/effects)
(`ooidget-website/routes/spec/effects.md`), with [Layers](https://ooidget.org/spec/layers), [Expressions](https://ooidget.org/spec/expressions)
and [Styles and tokens](https://ooidget.org/spec/styles-tokens). Where this proposal and those pages differ, the pages hold. Kept
for the record of the design; its status when written follows.

Was: proposal, design only. Nothing here is normative until it is moved into the published pages
(`ooidget-website/routes/spec/effects.md`, `layers.md`, `expressions.md`, `styles-tokens.md`). Sections marked
*Informative* (the native notes, the implementation plan) are not candidates for the spec text and may name
implementations; everything else is written to go into the spec as is, and so names only standards.

## 1. Goals

- Image-editor quality layer effects on any shape: gradients, dither and grain, bevel and emboss, inner and outer
  borders, rounded and smooth corners, glows, inner and drop shadows, colour and blend modes, and backdrop effects such
  as glass.
- Every effect is a description, not pixels: a closed set of members whose rendering is defined in terms of SVG 2
  painting, the Filter Effects Module Level 1 primitives and CSS. A conforming web runtime renders it with SVG and CSS
  alone; a native runtime renders the same description with its 2D backend.
- Every number, colour and angle can be a token reference or an expression, and an expression can read tokens.
- A frame of a typical control panel (a few hundred shapes, a few dozen effects) stays well inside one 120 Hz frame.
  Expensive effects are bounded, cached and declared expensive, never silently slow.

## 2. Where we are (Informative)

What the spec says today (`effects.md`): `fill` (colour, `linear`, `radial`, `conic`, colour function), `stroke`
(`color`, `width`, `position`, `dash`), `dropShadow`, `innerShadow`, `blur`; the SVG subset allows filters with
`feGaussianBlur`, `feOffset`, `feFlood`, `feComposite`, `feMerge`, `feColorMatrix`, `feBlend`. Any member may be
computed through `nameExpr` (`layers.md`, Computed properties). Tokens are referenced as `"{group.token}"` wherever a
Color, number or string is accepted, and expressions read them as `env.tokens["group.token"]`.

What the core already does beyond the text (read from `ooidget-native`):

- `outerGlow` and `innerGlow` (`SvgWrite.cpp`, `OoidgetHost.cpp`, golden tests). On the web they are a shadow with
  `x = y = 0`: an outline grown by `spread`, blurred with `feGaussianBlur` whose region is the shape plus 3σ;
  the inner forms are the even-odd "everything outside the hole" path, blurred and clipped to the shape.
- `repeat` on `linear` and `radial` (SVG `spreadMethod="repeat"`), gradients on strokes, `conic` through a clipped
  CSS `conic-gradient()` in `foreignObject`, `field` fills as an image the runtime computes.
- A rotated layer keeps its light: shadow offsets are turned back (`svgEffectTurned`), gradients get an inverse
  `gradientTransform`. This proposal keeps that rule for every lit effect (bevel, emboss, glass highlights).
- The native canvas already dithers one thing: wide faint glows are computed per device pixel in float and dithered
  with a triangular (TPDF) noise of 1 level (`Canvas.cpp`, near line 999). Gradients are not dithered.
- `TokenResolve.h` turns DTCG `shadow` tokens into `dropShadow` effects and evaluates dimension arithmetic.

So the work is mostly to make the spec say what the core does, then add four things: dither and grain, bevel,
backdrop effects, and tokens inside expressions.

## 3. Common rules for every effect

### 3.1 Members shared by all effects

| Member | Type | Default | Meaning |
|---|---|---|---|
| `type` | string | required | The effect. |
| `opacity` | number 0..1 | `1` | Multiplies the effect's alpha. |
| `blend` | string | `"normal"` | How the effect composites onto what is below it inside the layer: one of the `<blend-mode>` keywords of Compositing and Blending Level 1 (`normal`, `multiply`, `screen`, `overlay`, `darken`, `lighten`, `color-dodge`, `color-burn`, `hard-light`, `soft-light`, `difference`, `exclusion`, `hue`, `saturation`, `color`, `luminosity`) or `plus-lighter`. |
| `when` | Expression&lt;boolean&gt; | | The effect is painted only while this is true. Saves an `opacityExpr: "x ? 1 : 0"` and lets the runtime skip its filter entirely. |
| `enabled` | boolean | `true` | A static switch for editors (an image editor's eye icon). |

Web: `blend` is the SVG/CSS `mix-blend-mode` property on the effect's element, inside a group with
`isolation: isolate` so it blends with the layer's earlier effects only, not with the page. Native: the same
separable and non-separable formulas from Compositing and Blending Level 1; they are exact closed forms, so native and
web agree within one level per channel.

### 3.2 Every value is computable

Every member of an effect, of a gradient and of a stop may be written three ways, as `layers.md` already allows:

```json
{ "type": "innerShadow", "blur": 6 }
{ "type": "innerShadow", "blur": "{effects.inset.blur}" }
{ "type": "innerShadow", "blurExpr": "token('effects.inset.blur') * (ui.down ? 0.5 : 1)" }
```

A gradient may also be computed as a whole (`linearExpr`), and so may a stop list (`stopsExpr`). The result is
converted to the member's type (`expressions.md`, Results and errors). Nothing in this proposal is reachable only
through JSON: every member is a plain value that an editor shows as a control.

### 3.3 Tokens inside expressions

Today an expression reads a token as `env.tokens["group.token"]`, which works but is long and returns the raw value
(a DTCG dimension may be `"4px"` or `{ "value": 4, "unit": "px" }`). Proposed, added to Globals in `expressions.md`:

| Function | Result |
|---|---|
| `token(name)` | The resolved value of the token `name` (dotted), converted by its `$type`: `dimension` and `number` to a number in design units (`rem` times the host's root size, `px` as is); `duration` to milliseconds; `color` to a Color string; `shadow` to a `dropShadow` effect object (or an array of them); `gradient` to a stops array; `cubicBezier` to an array of four numbers; any other type as written. `undefined` if the token does not exist. |
| `token(name, fallback)` | As above, or `fallback` when the token does not exist. |

And, inside an expression string only, the token reference syntax of DTCG is accepted as sugar:

```js
{effects.glow.radius} * 2          // the same as token('effects.glow.radius') * 2
mix({color.accent}, '#000', 0.3)
```

Resolution: before an expression is compiled, each `{a.b.c}` whose content is a dotted name made of DTCG name
characters (and not, for example, `{ x: 1 }` or a block) is replaced by `token("a.b.c")`. The rule for telling the two
apart: a reference is `{` immediately followed by a name character, then only name characters and dots, then `}`, and
it is not preceded by `$` (a template substitution `${…}`). Where this is ambiguous an author writes `token()`.
Whether to adopt the sugar is decision D3.

Colour helpers, since most token arithmetic is on colours (all pure, deterministic, defined by CSS Color 4 so a native
runtime implements them by the same formulas): `mix(a, b, t, space = 'oklab')` (as `color-mix()`), `alpha(c, a)`,
`lighten(c, dL)` and `darken(c, dL)` (in OKLCH lightness), `luminance(c)` (WCAG relative luminance).

Dependency and caching: a runtime records which tokens an expression read (the `token` calls, which it can find
statically in the compiled code). When the active themes change it re-evaluates only those expressions and redraws
the layers that use them. An expression whose inputs are only tokens and literals is constant per theme and SHOULD be
folded once, so `{"blurExpr": "{effects.inset.blur} * 2"}` costs nothing per frame.

## 4. The effects

Each entry gives the JSON, the web rendering (exact SVG/CSS), the native rendering, the cost and the parity verdict.
"Pixel for pixel" below means: the page and the window, at the same device pixel ratio, differ by at most 1 level per
channel at 99.9 % of pixels, which is the tolerance proposed for the conformance image tests (section 8).

Costs are per frame for a 100 x 100 design-unit shape at density 2 (40 000 device pixels), on a cache miss. On a hit
(nothing the effect depends on changed) every effect costs one textured quad.

### 4.1 Fill (colour, gradients, colour function) — exists

Unchanged JSON. Additions:

| Member | Where | Meaning |
|---|---|---|
| `in` | gradient | The interpolation colour space, as CSS Color 4 `<color-interpolation-method>`: `"srgb"` (default, as today), `"srgb-linear"`, `"oklab"`, `"oklch"` (with `hue`: `"shorter"`, `"longer"`…). |
| `dither` | gradient | Section 5. |
| `grain` | fill | Section 5.6. |
| `inset` | fill | The fill's outline is offset by this many units (negative grows). Lets one shape carry a "plate inside a rim" without a second layer. |

Web: a gradient `in` anything but `srgb` is sampled by the runtime into stops (as colour functions already are): at
most one stop per 2 device pixels of gradient length, at least one per 1/64 of the length, merged where the error of
linear sRGB interpolation between neighbours is under 0.25 level. SVG `linearGradient` / `radialGradient` with
`gradientUnits="userSpaceOnUse"`; conic as today. Native: the backend's gradient with the same sampled stops. Cost:
negligible. Parity: yes, within 1 level, provided both sides interpolate premultiplied (SVG 2 does) and use the same
stops; conic needs the runtime to sample it the same way on both sides (it currently goes through CSS, see plan P5).

### 4.2 Stroke and inner border — exists, extended

```json
{ "type": "stroke", "width": 1, "position": "inside", "inset": 1,
  "linear": { "angle": 180, "stops": [[0, "#ffffff", 0.18], [1, "#ffffff", 0]] } }
```

New members: `inset` (the stroke's centre line is moved this far inward from where `position` puts it, so a 1-unit
highlight can sit 1 unit inside a dark rim: an application's inner border), `cap`, `join` (`"miter"`, `"round"`, `"bevel"`
as SVG; default `"round"` as the core does), `miterLimit`. Gradients on strokes are made normative (the core already
paints them). Multiple borders are multiple stroke effects; this replaces an editor's "stroke" + "inner glow at 0
size" trick.

Web: the offset outline (`offset(P, -width/2 - inset)`, computed by the runtime as it is now, not left to the renderer)
drawn with `fill="none" stroke=… stroke-width=… stroke-linejoin=…`. Native: the same polygon, stroked. Cost: one path.
Parity: yes, since the runtime computes the offset curve on both sides and only antialiasing remains; both use
coverage antialiasing of the same polygon.

### 4.3 Corners — exists (`radius`), extended

```json
{ "shape": "rect", "radius": [8, 8, 2, 2], "corner": "smooth", "smoothing": 0.6 }
```

`corner`: `"round"` (circular arcs, default, as today), `"smooth"` (continuous-curvature corners: each arc is replaced
by a superellipse segment of exponent `2 + 3 * smoothing`, extended along the sides by up to `smoothing * radius`),
`"chamfer"` (a straight cut), `"notch"` (an inward quarter circle). The runtime emits the outline as cubic Béziers, so
the result is a plain SVG `path` and every effect on the shape follows it. Cost: path only. Parity: exact geometry.

### 4.4 Drop shadow, inner shadow — exist

Unchanged JSON (`x`, `y`, `blur`, `spread`, `color`, `opacity`), plus `blend` (an inner shadow is usually `multiply`)
and `knockout` (drop shadow only, default `true`: the shadow is not painted under the shape, so a translucent shape does
not show its own shadow through itself; `false` paints it as CSS `box-shadow` does not).

Web: as the core does it (grown or shrunk outline, offset, `feGaussianBlur` with `stdDeviation = blur / 2`, filter
region the outline's bounds plus 3σ + 1, `filterUnits="userSpaceOnUse"`); knockout as a `mask` of the shape inverted.
A box-shaped layer with uniform radius MAY instead be emitted as CSS `box-shadow` in the HTML runtime. Native: blur
the coverage of the same polygon. Cost: one blur of (w + 6σ)(h + 6σ) device pixels, separable, so about
2 · 6σ · area operations; 40 000 px at σ = 4 is under 0.1 ms on a GPU and about 1 ms on one CPU core. Parity: close
but not exact. Browsers implement `feGaussianBlur` as three box blurs when σ ≥ 2 (Filter Effects 1 allows it), which
differs from a true Gaussian by up to 2-3 levels at the shadow's edge. Proposal: make the three-box approximation
normative (with the box sizes Filter Effects 1 gives), so the native side does the same and parity becomes exact. This
is decision D4.

### 4.5 Outer glow, inner glow — exist in the core, to be specified

```json
{ "type": "outerGlow", "blur": 12, "spread": 0, "color": "{color.accent}", "opacity": 0.6, "blend": "screen" }
{ "type": "innerGlow", "blur": 8, "spread": 0, "color": "#ffffff", "opacity": 0.2, "source": "edge" }
```

Defined as `dropShadow` / `innerShadow` with `x = y = 0` and default `blend: "screen"`. New: `source` for the inner
form, `"edge"` (default, as today) or `"center"` (the glow comes from the middle: the shape shrunk by `spread` and
blurred, clipped to the shape, not inverted); `range` (0..1, default 1): the glow's falloff is the blurred coverage
raised to `1 / range`, which is an `feComponentTransfer` `type="gamma"` on the alpha channel on the web and the same
exponent natively; `dither` (section 5), because wide faint glows band exactly like an application's gradient. Cost, parity:
as shadows.

### 4.6 Bevel and emboss — new

```json
{ "type": "bevel", "style": "inner", "size": 4, "soften": 1, "depth": 1,
  "angle": 120, "altitude": 30, "direction": "up",
  "highlight": { "color": "#ffffff", "opacity": 0.35, "blend": "screen" },
  "shadow":    { "color": "#000000", "opacity": 0.45, "blend": "multiply" } }
```

| Member | Meaning |
|---|---|
| `style` | `"inner"` (lit edge inside the outline), `"outer"` (outside it, under the shape), `"emboss"` (both, half `size` each), `"pillow"` (inner up, outer down). |
| `size` | The width of the lit edge, in units. |
| `soften` | Extra blur of the result, in units. |
| `depth` | 0..10, scales the opacity of both lights (clamped to 1). |
| `angle` | The light's direction in degrees, CSS convention (0 is from the top, clockwise). It does not turn with `rotate`. |
| `altitude` | 0..90 degrees. The light's height: 90 lights everything evenly (no bevel), lower values lengthen the offset. |
| `direction` | `"up"` or `"down"` (swaps highlight and shadow: a pressed key). |
| `highlight`, `shadow` | The two lights: `color`, `opacity`, `blend`. |

Definition (the normative rendering). Let `d = size * cos(altitude)`, `(dx, dy) = d * (sin angle, -cos angle)`. An
`inner` bevel is exactly two inner shadows, painted in this order:

1. `innerShadow` with `x = dx, y = dy` (light from `angle`: the edge facing it is lit), `blur = size + soften`,
   `spread = 0`, colour and blend of `highlight`, opacity `highlight.opacity * depth`;
2. `innerShadow` with `x = -dx, y = -dy`, the same blur, colour and blend of `shadow`.

`outer` uses drop shadows clipped to outside the shape, mirrored. This is the "chisel soft / smooth" look of image
editors and covers knobs, keys and plates; it is two blurs of the outline, so it reuses section 4.4's rendering,
costs two shadows, and inherits their parity.

A height-based emboss (`"technique": "lit"`) is offered as an extension, not part of the first step: the shape's
blurred alpha as a height map, lit with `feDiffuseLighting` or `feSpecularLighting` and `feDistantLight` (the same
`angle`, `altitude`), `surfaceScale = depth * size`, composited `in` the shape. It gives contours and gloss, but
browsers differ in how they apply `kernelUnitLength` and the resolution of the lighting pass, so parity is "close"
(a few levels on curved edges), and its cost is a full-resolution per-pixel pass. Decision D5.

Native: two inner shadows (section 4.4); the lit technique with the backend's diffuse/specular lighting effects, which
follow the same Filter Effects 1 formulas.

### 4.7 Colour adjustments — new, small

```json
{ "type": "adjust", "brightness": 1.1, "contrast": 1, "saturate": 1.2, "hueRotate": 0, "invert": 0, "grayscale": 0 }
```

Applies to the layer's pixels so far. Web: CSS `filter` functions of Filter Effects 1, which are defined as
`feColorMatrix` / `feComponentTransfer` matrices; native: the same matrices. Cost: one pass, cheap. Parity: exact
(matrices), within rounding.

### 4.8 Blur — exists

Unchanged (`radius`, twice σ). Add `edge`: `"transparent"` (default, as CSS) or `"clamp"` (edge pixels repeat, as
`feGaussianBlur edgeMode="duplicate"` in Filter Effects 1; avoids dark fringes on a blurred plate). Bounded: section 7.

### 4.9 Backdrop effects and glass — new

```json
{ "type": "backdrop", "blur": 16, "saturate": 1.4, "brightness": 1.05,
  "tint": { "color": "#ffffff", "opacity": 0.08 },
  "refraction": { "amount": 6, "profile": "edge", "width": 10 },
  "dispersion": 0,
  "edgeLight": { "angle": 120, "opacity": 0.4, "width": 1 } }
```

`glass` is a style, not a primitive: a bundle or host style made of `backdrop`, an inner stroke, an `innerGlow` and a
grain, so each part stays editable and tokenised:

```json
"styles": { "glass": { "radius": "{radius.panel}", "effects": [
  { "type": "backdrop", "blur": "{glass.blur}", "saturate": 1.5, "refraction": { "amount": "{glass.refract}", "profile": "edge", "width": 12 } },
  { "type": "fill", "color": "{glass.tint}" },
  { "type": "stroke", "position": "inside", "width": 1, "linear": { "angle": "{light.angle}", "stops": [[0, "#fff", 0.5], [0.5, "#fff", 0.05], [1, "#fff", 0.25]] } },
  { "type": "fill", "grain": { "amount": 0.03 } } ] } }
```

Meaning: the backdrop of a layer is what is painted *below it in the same root*, inside its outline, at the time it is
painted (lower siblings, ancestors' earlier layers, the host's background). The backdrop effect replaces that region
with the filtered backdrop: blur, then the colour adjustments, then the refraction displacement, then tint.

- `refraction.profile`: `"edge"` displaces only within `width` units of the outline, towards the inside, by
  `amount * (1 - t)²` where `t` is the distance from the edge over `width` (a thick glass rim); `"lens"` displaces
  everywhere radially by `amount * r²` (a convex lens); `"field"` takes the displacement from a field
  (`fields.md`), two channels for x and y.
- `dispersion`: 0..1. The red, green and blue channels are displaced by `amount * (1 - k)`, `amount`,
  `amount * (1 + k)`, `k = dispersion * 0.1`. This is the only "diffraction" this proposal offers (see the honest
  note below).

Web rendering. The core issue: SVG 2's `BackgroundImage` / `enable-background` input, which once let a filter read
what is behind an element, is not implemented by current browsers and is dropped from Filter Effects 1 as at risk.
Three routes, in order of preference:

1. **Re-draw the backdrop (vector, everywhere, exact).** The runtime knows the scene. It emits, inside the glass
   layer's clip, a `<use href="#…">` of every element painted below it that intersects its bounds (or one `use` of a
   group it wraps them in), with an SVG filter on that copy:
   `feGaussianBlur(stdDeviation = blur/2, edgeMode="duplicate")` → `feColorMatrix type="saturate"` →
   `feComponentTransfer` (brightness as `linear slope`) → `feDisplacementMap(in2 = displacement map, scale = 2 *
   amount, xChannelSelector="R", yChannelSelector="G")` → `feFlood` + `feComposite operator="over"` (tint). The
   displacement map for `edge` and `lens` is generated by the runtime as a small image (`feImage` of an in-document
   `data:` image, 64 x 64 per 100 units, smooth so it scales without artefacts) or, for `edge` on a rounded rect, built
   from the shape itself: `feGaussianBlur` of the alpha, then `feComponentTransfer` into the R/G channels through the
   offset normals. Dispersion: three `feDisplacementMap` passes with `feColorMatrix` channel isolation and an
   `feComposite operator="arithmetic" k2=1 k3=1` sum. Works in every engine, in exports, and in still images; costs a
   re-render of the backdrop region. Pixel parity: yes for blur, colour and tint (with D4); for displacement within
   1-2 levels (bilinear sampling is the only freedom, and both sides can be told to sample at pixel centres).
2. **CSS `backdrop-filter` (HTML runtime only, fast).** When the glass layer is drawn as an HTML element over the
   page (the runtime's DOM output, not inline SVG), `backdrop-filter: blur() saturate() brightness()` gives blur and
   colour with the compositor's own backdrop, including content not owned by the runtime (video, page text behind a
   floating panel). `backdrop-filter: url(#svg-filter)` for refraction is not interoperable today, so with this route
   refraction and dispersion are dropped or approximated by a static edge highlight. Parity with native: blur and
   colour only.
3. **Rasterised fallback:** never as the definition; only an implementation option in route 1 for a backdrop too
   complex to re-draw (bounded, section 7).

   *Decided (the user, with D6):* the page draws with SVG elements, SVG filters and CSS only, never a canvas and never
   pixels the wasm core rasterises, with one exception: a dithered gradient (section 5.3, route 1). Glass is route 1
   (SVG filters on a redrawn backdrop) or, opted in, route 2 (`backdrop-filter`); this rasterised fallback is withdrawn.

Native rendering: the backend's backdrop layer (save a layer that starts from a copy of the destination under the
outline, filter it with the same chain: Gaussian blur, colour matrix, displacement map, composite). Both mainstream
native 2D backends have these as built-in effects mirroring the Filter Effects 1 primitives.

Honest limits:

- "Reacts to the background" is fully achievable for anything the runtime draws (route 1) and for the page behind
  it with route 2, but route 2 cannot refract. Content the runtime does not draw (the desktop under a native window,
  another app) is reachable natively only through the platform's window compositor materials, which have their own
  fixed look; such a backdrop cannot match the web, and the proposal leaves it to a host `primitive`.
- True diffraction (wavelength-dependent interference, rainbow fringes from structure smaller than a pixel) is
  physics, not a filter: it cannot be expressed with SVG/CSS filter primitives, and there is no vector description of
  it. `dispersion` (three channel offsets) is a convincing approximation for thin rims only; across a wide area it
  shows three ghost images. Real dispersion belongs to an offline physically based renderer, not to the effect stack.
- Caustics, reflections of things not in the backdrop, and depth of field are out of scope.
- Glass is a per-frame cost whenever anything under it moves (a meter under a glass panel re-blurs every frame).

### 4.10 Grain, pattern and texture overlay — section 5.6

### 4.11 Stroke pixel snap — new, awaiting decision D11

```json
{ "shape": "path", "d": "M0 0H120", "snap": "hairline", "effects": [{ "type": "stroke", "width": 1, "color": "#fff" }] }
{ "svg": "wordmark.svg", "snap": "hairline" }
```

| Member | On | Type | Default | Meaning |
|---|---|---|---|---|
| `snap` | shape layer, svg layer | `"none"`, `"hairline"` | `"none"` | How the layer's strokes meet the device pixel grid. |

`"hairline"`: at the root's current device pixel ratio `k`, every stroke's device width `w·k` is rounded to a whole
number of device pixels, at least 1 (`max(1, round(w·k))`), and every straight horizontal or vertical stroke segment's
centre line is moved by less than half a device pixel so that it lies on a device pixel centre when that rounded width
is odd and on a device pixel edge when it is even. Curved and diagonal segments keep their geometry and only take the
rounded width. The adjustment is computed after the layer's transform and the root's scale, so a 1-unit hairline at a
device pixel ratio of 1.25 is drawn as one crisp device pixel, not as two half-covered ones. It applies to `stroke`
effects and to an svg layer's `stroke` paint alike; fills, shadows and other effects are not moved. A rotated layer
(other than by a multiple of 90 degrees) is not snapped.

Web: the runtime computes the snapped outline and width per device pixel ratio and emits them as plain SVG geometry
(`stroke-width` and path coordinates); `shape-rendering` is not used, as its result is not specified. It re-emits on a
change of device pixel ratio. Native: the same snapped geometry. Parity: exact geometry, so both sides draw the same
coverage. Cost: path only.

Motivation (Informative): An application today draws a 1-unit hairline wordmark by hand to look crisp at 125 %.

*Decided (the user): adopted, and specified in `layers.md` (Pixel snap).* As built: a snapped shape stroke is filled as
its mitred ring rather than stroked, because the two renderers disagree on 1-device-pixel strokes even on whole pixels:
the page's engine draws such a stroke without its corner join (a corner pixel 75 % covered) where the window's joins
it. Filled rings match to the level at 100 % and 125 %. An SVG layer's elements are snapped in the markup and stroked
as written; the window draws a snapped SVG layer on whole device pixels (its view box moved by the fraction) so its
picture is never resampled. While building it, the window's ordinary shape strokes were found to be open polylines with
mitred joins and flat ends meeting at the first corner, where the page closes the path with round joins; the window
now strokes them closed with round joins too.

## 5. Dither and grain on gradients

### 5.1 Why such a gradient bands

An application paints `#ff2a6d00` → `#ff2a6dff` over 200 px on `#121216`. After compositing, each channel runs linearly from
the base to the colour across 200 device pixels (at density 1):

| Channel | From | To | Levels | Pixels per level |
|---|---|---|---|---|
| R | 18 | 255 | 237 | 0.84 |
| G | 18 | 42 | 24 | 8.3 |
| B | 22 | 109 | 87 | 2.3 |

Red is smooth. Green moves one level every 8 pixels: 24 flat bands, each edge also a hue step, in the dark range where
a one-level step is most visible (Mach bands). Blue adds its own staircase at a different period, so the two beat.
Higher density doubles the pixels per level and makes it worse, not better. Any vivid colour over a dark base has at
least one channel with a short range, so this is the general case, not one application's.

### 5.2 Method: ordered blue-noise dither, before quantisation

The only correct fix is noise added *before* the value is rounded to 8 bits; noise added afterwards (an overlay on an
already quantised gradient) breaks the band edges up perceptually but leaves their 1-level mean steps.

Definition, for each device pixel `(px, py)` of a dithered fill and each channel `c`:

```
v      = the exact (float) composited value of the fill, 0..255
n      = T(px + ox_c, py + oy_c)              // a value of the noise tile, -1..1, triangular distribution
out    = clamp(round(v + amplitude * n), 0, 255)
```

- `T` is a fixed 64 x 64 blue-noise tile (void-and-cluster), remapped from uniform to a triangular distribution on
  -1..1. The tile is part of the spec as data (4 KiB, published with the conformance suite), so every runtime has the
  same noise. Blue noise has no low-frequency energy: at 1 level it is invisible, where white noise of the same
  amplitude reads as grain.
- `(ox_c, oy_c)` are per-channel offsets (R: 0,0; G: 21,37; B: 43,11) so the channels do not move together (no
  luminance grain).
- The tile is anchored to device pixels of the root, not to the layer, so moving or animating a layer does not make
  its noise crawl, and is offset by a seed: `seed` (integer, default the hash of the layer's id) shifts the tile by
  `(seed * 13) mod 64, (seed * 29) mod 64`. Same seed, same pixels, every frame: no shimmer.
- `amplitude` in 8-bit levels: default `1` (TPDF of ±1 level, which provably removes the quantisation bias: the
  expected output equals `v`). Above 2 it is no longer a dither but grain.

JSON, on any gradient, on `outerGlow`/`innerGlow`/shadows, and on `backdrop`:

```json
{ "type": "fill", "linear": { "angle": 90, "stops": [[0, "#ff2a6d", 0], [1, "#ff2a6d", 1]], "dither": true } }
{ "type": "fill", "linear": { "angle": 90, "stops": "{gradient.accent.arc}", "dither": { "amplitude": 1.5, "seed": 3 } } }
```

`dither: true` equals `{ "amplitude": 1 }`. Proposed default for gradients: off in the spec (back compatibility of
image tests) but on in the starter tokens; decision D1.

(As specified, `effects.md` Dither: the seed defaults to 0, alpha has its own offset (32, 53), and the value is composited
over the layer's own base colour before it is dithered when there is one; see the note under 5.3.)

### 5.3 Rendering on the web

Three ways, all vector-described, with different exactness:

1. **Computed image (exact, recommended).** The runtime renders the gradient itself at device resolution in float,
   applies the definition above, and places the result as an `image` with an in-document `data:` reference, clipped to
   the shape. This is the path `field` fills already take (`SvgWrite.cpp`, `fieldImage`), so it is a small change. The
   document stays vector (the image is derived, regenerated on resize or density change); the pixels are identical to
   native because both run the same code (the wasm core on the web). Cost: one fill of w·h device pixels when the
   gradient changes, then cached; 200 x 24 px is ~5 k pixels, microseconds.
2. **SVG filter, no image (pure SVG export).** On the gradient's element:
   `<feImage href="#noise-tile-pattern">` tiled through a `pattern` of the 64 x 64 tile (or, without the tile,
   `feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="1" seed="…" stitchTiles="stitch"`, whose
   algorithm Filter Effects 1 specifies in full, so it is deterministic), then
   `feComposite in="SourceGraphic" in2="noise" operator="arithmetic" k1="0" k2="1" k3="A*2/255" k4="-A/255"`.
   Filters run on already-quantised 8-bit buffers in current engines, so this is the "after quantisation" case: bands
   are masked, not removed. Good enough for exported SVG files read by other tools; not used by the live runtime.
3. **Many stops, no dither** (today's behaviour): banding remains. Kept as the result when `dither` is absent.

*Decided (the user, option A):* route 1. The core computes the dithered pixels (C++, the same code natively and through
wasm) and the page places them as an SVG `image` with an in-document `data:` PNG, exactly on its device pixels, clipped
to the outline: the one exception to "SVG elements, filters and CSS only" on the page, written so into the spec's
informative text (`effects.md`, Dither). The page and the window must match exactly; measured: identical bytes at 100 %
and 125 %.

*Found while implementing (now in the spec text):* noise added to the image's own channels cannot meet the 5.5 bound
over a backdrop the image does not contain. The renderer composites `src + dst × (1 − α)` in 8 bits and rounds the
backdrop's share to whole levels; with α moving one level at a time that rounding is the same down a column and bands
again (measured on the 5.5 case: 0.22-0.26 level whatever the image's own dither, against 0.25 undithered). So the
spec composites the gradient over the layer's own earlier opaque colour fills when there are any, and dithers that final
value (an opaque image: 0.064 level at 100 %, 0.062 at 125 %, page and window alike); otherwise it dithers alpha first
and each premultiplied channel from it (exact before the compositor: 0.061), and says that a layer that needs no bands
puts its base colour in its own first fill. The seed defaults to 0 rather than a hash of the layer's id, which documents
do not have.

Note: some rendering engines dither gradients on their own. A runtime MUST NOT rely on it, and with route 1 it does
not matter, because the gradient no longer reaches the engine as a gradient.

### 5.4 Rendering natively

The same code as route 1: compute the gradient per device pixel in float (the native canvas already does this for wide
glows, `Canvas.cpp`), add the tile, round, upload as a bitmap, cache by (stops, box, density, seed). On a GPU backend
the same is a fragment program with the tile as a texture; it must use the same tile, offsets and rounding
(round-half-to-even is not acceptable: `floor(v + n + 0.5)`) to stay pixel-exact with the web.

### 5.5 Banding test on one application's case

A model of section 5.2, run on the case above (200 x 24 px, white TPDF tile instead of blue noise, which changes the
look but not these numbers). The metric that captures banding is the column mean error: average each column over its
24 rows and compare with the exact ramp. A banded gradient shows a sawtooth of up to 0.5 level with the band period;
a dithered one tracks the ramp and only the noise floor of averaging 24 samples is left.

| Amplitude (levels) | Max column error | Mean column error | Shape of the error |
|---|---|---|---|
| 0 (today) | 0.497 | 0.249 | sawtooth, period 8.3 px in G, 2.3 px in B |
| 0.5 | 0.32 | 0.092 | partly correlated with the bands |
| 1.0 | 0.29 | 0.084 | uncorrelated, noise floor (0.41 / √24 ≈ 0.084) |
| 1.5 | 0.44 | 0.11 | uncorrelated, visibly noisier |

So amplitude 1 removes the bias completely (it sits at the noise floor) and is the default; more only adds noise. The
conformance test (section 8) uses exactly this: column mean error ≤ 0.12 level in every channel, and no peak in the
error's spectrum at the band period, measured on the page and on the window.

### 5.6 Grain (visible noise as a look)

Distinct from dither: grain is a design choice, scales with zoom, and is described in design units.

```json
{ "type": "fill", "grain": { "amount": 0.04, "size": 1, "seed": 0, "mono": true, "blend": "overlay" } }
```

Web: `feTurbulence type="fractalNoise" baseFrequency = 1 / (size * 2)`, `numOctaves="2"`, `seed`,
`stitchTiles="stitch"` → `feColorMatrix` (`mono`: luminance to all channels; alpha = `amount`) → `feComposite in`
the shape → `mix-blend-mode`. Native: the backend's fractal-noise generator with the Filter Effects 1 algorithm, which
both mainstream native backends implement. Cost: one noise pass per cache miss. Parity: the turbulence algorithm is
specified bit for bit, so same output given the same filter resolution; filter resolution must be pinned to device
pixels on both sides.

## 6. Ordering and composition

A layer's effects are painted in array order, as today, with these refinements so editor-style stacks work without
reordering by the author:

- `dropShadow`, `outerGlow` and `bevel` `outer` part are painted under the layer's first `fill`, wherever they appear
  in the array, in their relative order. (Today the order is literal; this matches what authors expect from image
  editors. Decision D2: keep literal order, or adopt this.)
- `backdrop` is painted first, under everything else of the layer.
- All other effects paint in array order, each with its `blend`, inside an isolated group for the layer.
- The layer's `opacity` applies to the group (so a fading glass panel fades as one).

### 6.1 Blend modes on a whole layer

Section 3.1's `blend` composites one effect onto the layer's earlier effects. The same member on a **layer** (and on
an instance, a group of children) composites the whole layer, after its effects and opacity, onto what is below it.

```json
{ "shape": "circle", "box": [8, 8, 48, 48], "blend": "luminosity",
  "effects": [{ "type": "fill", "radial": { "cx": 0.35, "cy": 0.3, "rx": 0.8, "ry": 0.8, "stops": [[0, "#d0d0d0"], [1, "#3a3a3a"]] } }] }
{ "shape": "rect", "blendExpr": "s.on ? 'screen' : 'normal'" }
{ "component": "knob", "isolate": false }
```

| Member | On | Type | Default | Meaning |
|---|---|---|---|---|
| `blend` | layer, instance | string or Expression&lt;string&gt; (`blendExpr`) | `"normal"` | One of the 16 `<blend-mode>` keywords of Compositing and Blending Level 1: `normal`, `multiply`, `screen`, `overlay`, `darken`, `lighten`, `color-dodge`, `color-burn`, `hard-light`, `soft-light`, `difference`, `exclusion` (separable), `hue`, `saturation`, `color`, `luminosity` (non-separable); and `plus-lighter` (Compositing and Blending Level 2). Any other value, including an expression's result, is `normal`. |
| `isolate` | instance | boolean | `true` | Whether the instance is an isolated group, as CSS `isolation: isolate`. |

**What a layer blends with.** The backdrop of a blended layer is everything painted before it inside its nearest
isolated ancestor: earlier layers of its instance, and, through every non-isolated ancestor, whatever those ancestors'
parents painted earlier. The root is always isolated. An instance is isolated by default, so a component looks the same
wherever it is placed and its blend modes see only its own layers; `isolate: false` makes it a pass-through group (the
image editors' "pass through"), so its layers blend with the panel it sits on. An instance whose own `blend` is not
`normal`, or whose `opacity` is below 1, is isolated regardless, as in CSS, because it is composited as one image.

**Colour space.** The formulas of Compositing and Blending Level 1, applied to non-premultiplied colour components in
the sRGB encoding (gamma-encoded, 0..1), then composited source-over with the layer's alpha. This is what CSS does and
what image editors do in 8-bit RGB documents. Linear-light blending is not offered: CSS `mix-blend-mode` cannot do it,
and SVG `feBlend` with `color-interpolation-filters="linearRGB"` can only blend two inputs of one filter, never the
backdrop (decision D8). A wide-gamut runtime blends in the sRGB encoding of the extended range, as CSS specifies.

**Web rendering.** The layer's `g` gets `style="mix-blend-mode: <mode>"`; each isolated instance's `g` gets
`isolation: isolate` (the root SVG is a stacking context already); a pass-through instance gets neither, and must then
also avoid the properties that would isolate it implicitly (opacity below 1, a filter, a mask, a clip-path on the
group: the runtime moves those onto the children). `feBlend` is not used for layer blends, since a filter cannot read
the backdrop (section 4.9). In the HTML runtime the same CSS properties go on the element.

**Native rendering.** The isolated ancestor is drawn into an offscreen surface; the blended layer is drawn into its own
offscreen surface of its bounds; the two are combined with the mode's formula over the layer's bounds, then the
ancestor is composited as usual. *Informative:* both mainstream native 2D backends provide all 16 modes as built-in
blend modes with the W3C formulas; where a backend's formula differs (below), the runtime uses its own shader or
per-pixel routine with the W3C formula.

**Parity, mode by mode.**

| Modes | Page vs window |
|---|---|
| `normal`, `multiply`, `screen`, `darken`, `lighten`, `difference`, `exclusion`, `plus-lighter`, `overlay`, `hard-light` | Exact within 1 level: closed-form, the only freedom is the order of un-premultiplying and rounding. Pin it: un-premultiply, blend in float, re-premultiply, round once. |
| `color-dodge`, `color-burn` | Exact for opaque pixels with the current W3C formulas (the 2015 revision: `dodge(Cb = 0) = 0`, `burn(Cb = 1) = 1`). Older implementations and some backends return the other branch at those two ends, so a pure black or pure white backdrop can differ by a full 255 levels. The conformance suite must include both edge cases. |
| `soft-light` | The W3C formula (from the PDF specification) is not the image editors' soft light; it is a little stronger in the shadows. Browsers follow W3C, so the native runtime must too; a design matched by eye to an image editor will differ slightly on both. |
| `hue`, `saturation`, `color`, `luminosity` | W3C defines them with luminance weights 0.3 / 0.59 / 0.11 and a `ClipColor` step; all browsers follow it. GPU implementations in half precision can differ by 1-2 levels in saturated colours; the native runtime computes them in single precision. Image editors use slightly different weights, so again "matches the page" is not "matches the image editor". |
| Any mode at low alpha (below about 0.05) | Up to 2-3 levels, from 8-bit premultiplied storage of the backdrop on either side. Accepted, reported. |

*Measured, as implemented (`layers.md` Blending):* the window applies the W3C formulas in double precision and rounds
once (every mode, opaque and 0.6-alpha sources over 17 flat colours: within 1 level of the formula at every sampled
point). The page in a mainstream engine's software raster matches it within 1 level at 100 % of pixels at 100 % and
99.95 % at 125 %, except `difference` and `exclusion` of a translucent source, which it rounds twice and puts up to 2
levels off the formula (e.g. `#30a0c8` at 0.6 over `#121216`: B 116 by the formula, 114 on the page). The spec's
tolerance is therefore 2 for those two. Gradients themselves differ between the two rasterisers by up to 5 levels
before any blending: that is section 4.1's sampling question, not blending's, and the blend case uses flat colours.

**Cost.** A non-normal blend forces an offscreen surface for the layer and a readback of the backdrop over its bounds,
on both sides; in a browser it also makes the isolated ancestor a separate compositing layer and can turn off fast paths
for the whole group. So: cost is proportional to the blended layer's area, paid whenever the layer or anything below it
inside the isolated ancestor changes. With the cache of section 7 a static blended layer is free. A runtime SHOULD keep
the backdrop of a blended layer cached separately from the layer itself, so that a moving layer over a static panel
re-blends only its own bounds. Bounded: at most 32 blended layers per isolated group, and a warning when a blended
layer covering more than a quarter of the root re-blends on 30 consecutive frames.

**A knob over a vivid panel.** The knob top is a gray disc with radial shading; the panel is `#ff2a6d`.

- `multiply`: result = panel × disc. A disc at 50 % gray gives `#801537`: the panel's hue, darker, shading kept. Its
  highlights can never be lighter than the panel, so the specular highlight is a separate layer above it, `screen` or
  `normal`. A good default.
- `color-burn`: result = 1 − (1 − panel) / disc. With the disc at 50 %, green (0.165) and blue (0.427) go to 0 and red
  stays 1: pure `#ff0000`, saturated and crushed; anywhere the disc is below 50 % the whole disc goes black. Use only
  with a light disc (75-95 %), as a deliberate "burned in" look.
- `luminosity`: the disc's luminance with the panel's hue and saturation. The closest to "the disc takes the panel's
  hue and keeps its own lighting": the highlight stays light, the shadow dark. Recommended for this case.
- In every case the knob instance must have `isolate: false` (or the panel and the knob must be layers of the same
  instance), otherwise the disc blends with nothing and draws as `normal`. The knob turns: blending is per pixel, so a
  turned disc blends the same; while dragging only the disc's bounds re-blend each frame, about 50 x 50 units, which is
  negligible.

**Image editors' extra modes.** None are in CSS or SVG blending except `plus-lighter` (their "linear dodge (add)");
"plus-darker" (their "linear burn") is in the Compositing Level 2 draft but not interoperable. They can be expressed
exactly as formulas, but on the web only by redrawing the backdrop into a filter (section 4.9 route 1) and combining
there, with Filter Effects 1 primitives:

| Mode | Formula (per channel) | SVG filter construction |
|---|---|---|
| linear burn | `max(0, Cb + Cs − 1)` | `feComposite operator="arithmetic" k2="1" k3="1" k4="-1"` |
| linear dodge | `min(1, Cb + Cs)` | `plus-lighter` (native CSS) |
| subtract | `max(0, Cb − Cs)` | `arithmetic k2="1" k3="-1"` |
| linear light | `Cb + 2Cs − 1` | `arithmetic k2="1" k3="2" k4="-1"` |
| pin light | `max(min(Cb, 2Cs), 2Cs − 1)` | `feComponentTransfer` on Cs twice (`linear slope="2"`, and `slope="2" intercept="-1"`), `feBlend mode="darken"` then `"lighten"` |
| divide | `Cb / Cs` | invert Cs (`feComponentTransfer`), `feBlend mode="color-dodge"` |
| vivid light | `Cs < ½ ? burn(Cb, 2Cs) : dodge(Cb, 2Cs − 1)` | both branches with transfer + `feBlend`, selected by a mask from `feComponentTransfer type="discrete"` on Cs and `feComposite` arithmetic |
| hard mix | `vivid light ≥ ½ ? 1 : 0` | vivid light then `type="discrete"` |
| darker colour, lighter colour | pick whichever whole pixel has the lower / higher luminance sum | luminance by `feColorMatrix`, difference, `discrete` mask, select: possible, heavy |

All of these run on 8-bit premultiplied filter buffers and pay the backdrop redraw, so they are slower than CSS blends
and match natively only within 1-3 levels (alpha edges are the weak point, since arithmetic compositing works on
premultiplied values). Proposed: keep the 16 CSS modes normative; offer `linear-burn`, `subtract`, `linear-light`,
`pin-light`, `divide`, `vivid-light` and `hard-mix` as an optional extension that a runtime implements through that
filter path or natively, and that falls back to `normal` elsewhere; leave out darker colour and lighter colour
(decision D9).

**Effects.** Section 3.1's per-effect `blend` takes the same 16 keywords (and the extension modes when supported);
its backdrop is the layer's own earlier effects (the layer's group is isolated for its effects), so it never reads
outside the layer and needs no backdrop readback.

## 7. Performance

What keeps it fast:

- **Static effects are cached.** A runtime MUST be able to cache a layer's rendered effects keyed by every input that
  affects them (outline, effect values after expressions and tokens, density). An effect whose inputs did not change
  costs one composited bitmap. Expressions that read only tokens are folded per theme (section 3.3), so a token-heavy
  stack is still static.
- **Filter regions are tight.** Every filter region is computed by the runtime, never left at the SVG default
  (-10 %/120 %): the shape's bounds plus 3σ for a blur, plus `|offset|` for shadows, plus `amount` for refraction.
  The core already does this for shadows.
- **Blur is downsampled when wide.** For σ above 8 device pixels a runtime MAY blur at half or quarter resolution and
  upscale with bilinear filtering (the native glow already renders at a quarter), and on the web the same choice is
  expressed with `filterRes`-free scaling: the blurred element is drawn inside a `transform: scale(0.5)` group. To keep
  parity this downsampling rule must be normative if adopted (decision D4).
- **Dither costs nothing per frame**: it is part of the cached bitmap.

What to bound or forbid:

| Limit | Value | Why |
|---|---|---|
| Blur radius (`blur`, shadows, glows, backdrop) | 128 units; larger is clamped | cost grows with radius |
| Effects per layer | 16; more are ignored | a stack that long is a mistake |
| Backdrop layers that overlap | at most 2 nested; a backdrop inside a backdrop sees the outer glass unfiltered | each nesting re-draws everything below |
| Backdrop area | the runtime MAY skip refraction and dispersion when the backdrop area exceeds a quarter of the root | they are the expensive part |
| `dispersion` | max 1; three displacement passes | |
| Lit emboss (`technique: "lit"`) | flagged expensive; never animated per frame unless its inputs change | full-resolution lighting pass |
| Expressions in effects | the existing per-expression budget | |

A runtime SHOULD expose, in its developer tools, per-layer cache hits and the time spent in effects, and SHOULD warn
when a backdrop or a lit emboss is re-rendered on more than 30 consecutive frames.

## 8. Testing

Every effect gets conformance cases in `spec/conformance` (the published suite), each a document plus a reference
image, and each runtime (web page, native window) is diffed against the reference and against each other:

- tolerance: 1 level per channel at 99.9 % of pixels for "exact" effects (fill, stroke, corners, adjust, dither
  through the computed image, bevel with the box-blur rule), 3 levels for "close" effects (lit emboss, refraction
  sampling), reported, not failed, for documented non-parity (route 2 glass);
- the banding case of section 5.5, with the column metric, on both;
- determinism: the same document rendered twice, and after moving a layer by one device pixel and back, gives
  identical bytes (catches noise anchored to the wrong space);
- tokens: a theme switch re-renders exactly the layers whose expressions read a changed token (counted through the
  runtime's cache statistics);
- performance: a scene of 200 shapes with shadows, bevels and dithered gradients and one glass panel over an
  animated meter, measured with timing forced deterministically (no load generators), budget 4 ms per frame native,
  8 ms web.

## 9. Implementation plan (Informative)

Priorities follow one application's needs. Each step is test-first: the conformance case and the page-vs-window diff are
written before the code, per the project's rules.

**P1. Dither on gradients (first).**
- Spec: `dither` on gradients, the tile as data, the definition in 5.2, the banding case.
- Core: a gradient evaluator in float per device pixel shared by Direct2D and Skia canvases (reuse the glow path's
  TPDF code in `Canvas.cpp`, replace its random source with the tile), cached per (stops, box, density, seed).
- Web: route the dithered gradient through the existing `fieldImage` path in `SvgWrite.cpp`, so the wasm core
  produces the same pixels.
- Tests: the dither case on page and window, column metric, determinism, pixel diff page vs window at exact
  tolerance; a Core test that the tile and offsets give the documented first values.

**P2. Tokens in expressions.** `token()` and the colour helpers in the expression runtime (QuickJS scope on native,
the web runtime's scope), static detection of token reads for the dependency set, constant folding per theme; the
`{a.b}` sugar if D3 says yes. Tests: the conformance token cases extended; a theme switch invalidates only dependants.

**P3. Spec catch-up.** `outerGlow`, `innerGlow`, `repeat`, gradient strokes, `blend`, `when`, stroke `inset`/`join`,
gradient `in`: the core mostly has them; write them into `effects.md` and add conformance cases. Make the three-box
blur normative if D4 says so, and switch the native blur to it.

**P4. Bevel (inner, outer, emboss, pillow) as two shadows.** Pure composition of existing code, plus the light that
does not turn. Tests: pixel diff page vs window, a rotated knob keeps its highlight at the top-left.

**P5. Corners and conic.** `corner: "smooth" | "chamfer" | "notch"` outline generation in the core; conic sampled into
the computed-image path instead of CSS `conic-gradient()` in `foreignObject`, so it dithers and matches natively.

**P6. Backdrop, route 1.** The runtime's knowledge of what is below a layer (it is already a painter's-order list),
the `use`-copy filter chain on the web, the backdrop layer natively; refraction `edge`/`lens`; then `dispersion`.
Glass as a style in the starter tokens. Tests: page vs window with a static backdrop; a moving backdrop for the
performance budget.

**P7. Grain, adjust, lit emboss, backdrop route 2** for the HTML runtime.

## 10. Decisions for the user

- **D1** Dither default: off unless asked (proposed), or on for every gradient and glow (better looking by default,
  but every existing golden image changes).
- **D2** Effect order: keep the literal array order (today), or paint shadows/outer glows/backdrop under the fill
  automatically, as image editors do (proposed).
- **D3** Token syntax inside expressions: `token('a.b')` only, or also the `{a.b}` sugar (proposed: both; the sugar
  is what designers will type, `token()` is the escape hatch).
- **D4** Blur definition: make the three-box approximation (and the half/quarter downsampling rule for wide blurs)
  normative so native and web match exactly (proposed), or keep a true Gaussian and accept 2-3 levels of difference.
- **D5** Emboss: two-shadow bevel only (proposed for now), or also the lighting-filter technique with its weaker
  parity.
- **D6** Glass on the web: route 1 (re-draw, exact, refracts, costs) as the default (proposed), with route 2
  (`backdrop-filter`, fast, no refraction, sees non-runtime content) as an opt-in `"backdrop": "page"`.
- **D7** Whether the dither tile (64 x 64 blue noise, 4 KiB) is published as normative data in the spec, which makes
  parity exact, or left to runtimes, which makes it "close".
- **D8** Blend colour space: sRGB-encoded only, as CSS (proposed), or also a linear-light option that the web could
  offer only through the slower backdrop-redraw filter path.
- **D9** The image editors' extra modes: the 16 CSS modes only, or also the optional extension (linear burn,
  subtract, linear light, pin light, divide, vivid light, hard mix) through filters (proposed), or none of them.
- **D10** Instances isolated by default, so a knob must opt in with `isolate: false` to take the panel's hue
  (proposed), or pass-through by default, as image editors' groups are.
- **D11** Stroke pixel snap (section 4.11): adopt `snap: "hairline"` on shape and svg layers as an opt-in (proposed),
  or leave crisp hairlines to authors.
