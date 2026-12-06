# Proposal: optimised arrangement (`layout.arrange`)

Status: **historical.** A design note kept for the record of why the specification is the way it is. It is not normative and may disagree with the published specification (https://ooidget.org/spec, source in the ooidget-website repository, `routes/spec/`) and with the code: where they differ, the specification and the code hold. Repository names below are those of the time; ARCHITECTURE.md at the root of this repository gives today's.

Status: **superseded.** Folded into the Layout chapter, [Layout](https://ooidget.org/spec/layout) (`ooidget-website`, `routes/spec/layout.md`),
with conformance cases in `conformance/tests/arrange.json`, `placements.json` and `presentations.json`. Where this proposal
and that page differ, the page holds. Kept for the record of the design; its status when written follows.

Was: proposal, design only. Nothing here is normative until it is folded into the Layout chapter
(ooidget-website, routes/spec/layout.md) with conformance cases. No normative page is edited by this proposal.

## 1. Problem

A wrapping row (`layout.wrap: true`) breaks lines greedily, in array order: an item goes to the next line as soon as
it does not fit. With ten to twenty panels of very different widths this leaves dead space at line ends, and an author
has no way to say "this panel may move" or "these stay together". A page of many panels works around it by hand:

- every panel carries `basis`, `flex: 1`, a `max` cap and `shrink: 0`, tuned so that greedy lines happen to fill;
- a zero-height filler child with `basis: 4000` forces a line break between two groups of panels;
- a panel's `basis` is an expression of how many of its parts are used, so that it fits beside another.

The result still leaves 300 to 1600 px gaps at the ends of lines at common window widths.

The author's wish, in their words: the layout engine should optimise placement and sizing based on the window frame.
Their vocabulary for it has four parts, which this proposal adopts as its structure:

1. **Group affinity**: controls pinned in place, or stuck to other controls or groups, moving and wrapping as one.
2. **Importance**: what keeps its preferred size and place when room runs short; what yields or collapses first.
3. **Growing rules**: who takes spare room, in what share, up to what limit.
4. **Snapping**: a control placed at a distance from its group's sides or from another control, kept as things resize.

## 2. What the spec already has

| Need | Published spec today | This proposal |
|---|---|---|
| Group affinity | Only implicitly: items of *equal* `importance` collapse together. No way to keep items on one line, or to say one may move. | New `group` and `place` item members. |
| Importance | `importance`, `yield` (`"fade"`, `"shrink"`), `minScale`, Collapsing steps. Applies only to a line that does not wrap. | Reused unchanged; extended to arranged containers (section 6). |
| Growing | `basis`, `flex`, `min`, `max`, `aspect` (number or range), Growing steps. | Reused unchanged as the size model. Adds a soft preference: `prefer` (preferred size and aspect, as costs). |
| Snapping | `frame` (CSS absolute positioning against the instance's edges), `pad`, `gap`, `margin`. No placing relative to a sibling. | New `snap` item member, solved after arrangement (section 5). |
| Choosing among layouts | `dir: "auto"` (row or column by fit), size classes, `aspect` ranges on a root. | New `layout.arrange` that chooses line breaks, order within declared freedom, and sizes, by a cost. |

The proposal extends; it does not redefine `flex`, `min`, `max`, `importance` or `yield`. A container without
`arrange` lays out exactly as today.

## 3. JSON form

### 3.1 Opting in (container)

```json
"layout": {
  "dir": "row", "wrap": true, "pad": 3, "gap": 3, "align": "start",
  "arrange": {
    "fill": 1,
    "size": 0.3,
    "order": 0.2,
    "lines": 0.1,
    "target": { "aspect": "16 / 9", "weight": 0.5 },
    "step": 1,
    "hold": 24,
    "orders": 64
  }
}
```

| Member | Type | Default | Meaning |
|---|---|---|---|
| `arrange` | object or `true` | absent | Opts the container in. `true` is `{}` with every default. Requires `wrap: true`; ignored in a grid. |
| `fill` | Expression&lt;number&gt; | `1` | Weight of empty area (section 4.2, term *E*). |
| `size` | Expression&lt;number&gt; | `0.3` | Weight of deviation from preferred sizes (term *S*). |
| `order` | Expression&lt;number&gt; | `0.2` | Weight of placement preferences not met (term *P*). |
| `lines` | Expression&lt;number&gt; | `0.1` | Weight of each extra line (term *L*); favours fewer, fuller lines. |
| `target` | object | absent | `{ aspect, weight }`: the arrangement's bounding box prefers width ⁄ height = `aspect` (term *A*). Without it, the container's own box is the target. |
| `step` | number | `1` | The quantum, in design units, to which every size and position is rounded (section 4.5). |
| `hold` | Expression&lt;number&gt; | `24` | Hysteresis, in design units of width, before a new arrangement replaces the shown one (section 4.6). |
| `orders` | integer | `64` | Upper bound on the number of item orders considered (section 4.4). Clamped to 1..256. |

Every number is an Expression and may read a token (`"{layout.arrange.fill}"`), as every other layout number does.

### 3.2 Per item

The existing members keep their meaning: `basis`, `flex`, `min`, `max`, `aspect`, `margin`, `importance`, `yield`,
`minScale`, `when`. New members:

| Member | Type | Meaning |
|---|---|---|
| `group` | string | Items with the same `group` form one **block**: they stay on one line, adjacent, in their array order, and move, wrap, collapse and come back as one. (Affinity, hard.) |
| `prefer` | object | Soft size wishes: `{ size?, aspect?, weight? }`. `size` is the preferred main size (default: `basis`). `aspect` is the preferred width ⁄ height of the laid-out box (e.g. `4` for the envelope display). `weight` scales this item's term *S* (default `1`). |
| `place` | object | Order freedom and line preferences (affinity, soft or hard; below). |
| `snap` | object | A position relative to another item or to the group's sides (section 5). |

`place` members:

| Member | Type | Meaning |
|---|---|---|
| `pin` | `"start"`, `"end"` or `true` | Hard. `true` keeps the item's array position relative to every other pinned item and to unpinned items without `before`/`after`. `"start"`/`"end"`: always first or last of the container. |
| `before` | string or list | Hard freedom: the item may move to just before any listed item's block (by `id`), instead of its array position. |
| `after` | string or list | As `before`, just after. |
| `alone` | boolean | Hard freedom: the item may take a line of its own. Without it, the item may still end up alone if breaks put it there. |
| `lineStart` | number | Soft: cost (times `order`) if the item is not first on its line. |
| `lineEnd` | number | Soft: as `lineStart`, for last. |
| `with` | string | Soft: cost if the item is not on the same line as the named item. |
| `breakBefore`, `breakAfter` | `"always"`, `"avoid"` or a number | A forced break, a forbidden break, or a cost for a break there. Replaces zero-height filler items. |

Items with no `place` keep their array order. This is the default because an author's array order is a strong
statement; freedom must be declared.

### 3.3 The objective

For an arrangement *R* (an order, a set of line breaks, and a main size per item):

cost(*R*) = `fill` × *E* + `size` × *S* + `order` × *P* + `lines` × *L* + `target.weight` × *A*

- *E*, empty area, normalised by the container's inner area: the sum over lines of (free main space at the line's end ×
  line cross size) plus, for each item not stretched, (line cross size − item cross size) × item main size; plus the
  inner area below the last line when the arrangement is shorter than the box, and the overflow area (counted twice)
  when it is taller.
- *S*, size deviation: Σ `prefer.weight` × ((size − preferred) ⁄ preferred)² over items, plus the same form for
  `prefer.aspect` against the box's realised width ⁄ height.
- *P*, placement: Σ of `lineStart`, `lineEnd`, `with` and numeric `breakBefore`/`breakAfter` costs not met, plus 0.05
  per item moved away from its array position (so that, cost equal, array order wins).
- *L*: number of lines − 1.
- *A*: (ln(bounding width ⁄ bounding height) − ln(`target.aspect`))².

Each term is dimensionless, so default weights mean the same thing at any window size.

## 4. Algorithm

### 4.1 Overview

1. Resolve `when`, expressions and tokens; drop hidden items. Fold each `group` into a block (its min, basis and max
   are the sums of its members' plus inner gaps; its cross size the largest member's).
2. Enumerate the allowed **orders** of blocks (4.4), at most `orders` of them.
3. For each order, find the optimal line breaks by dynamic programming (4.2), with each line's sizes given by the
   existing Growing steps, extended with a shrink-to-`min` step for lines whose bases overflow (4.3).
4. Pick the cheapest arrangement with the tie-breaks of 4.5, apply hysteresis (4.6).
5. Lay the chosen lines out with the existing Justify and align steps; solve `snap` (5); run Collapsing if the result
   still does not fit (6).

### 4.2 Line breaking (Knuth-Plass form)

For an order of *n* blocks, let best[0] = 0 and, for *j* = 1..*n*:

best[*j*] = min over *i* < *j* with line(*i*, *j*) feasible of best[*i*] + cost(line(*i*, *j*))

where line(*i*, *j*) is blocks *i*..*j*−1, feasible when Σ min + gaps ≤ main and no `breakAfter: "avoid"` lies inside
the break at *i* nor `"always"` inside the line. Line costs are separable except *A* and the "below the last line"
part of *E*, which depend on the total height: the DP therefore carries the height as a second key, bucketed by the
distinct line cross sizes (a page has few: two, say). With *k* distinct cross sizes the state is
(*j*, height) with at most *n* × *n* heights reachable; in practice *k* ≤ 4.

Complexity per order: O(*n*²) line evaluations, each O(*m*) for a line of *m* items (Growing is at most *m* + 1
passes, so O(*m*²) worst case), with an early exit once Σ min exceeds main. For *n* = 20, ≤ 20 × 20 × 20 × 21 ≈ 170 000
elementary steps per order.

### 4.3 Sizes within a line

A line whose bases fit grows by the published Growing steps (flex shares, frozen at `max`). A line whose bases do not
fit but whose mins do is shrunk: each item gives (basis − min) in proportion, the same rule as `yield: "shrink"`. Then,
if any item has `prefer.aspect` and its realised cross size is known (line cross size when stretched), its size is
nudged towards cross × aspect within [min, max] by redistributing among the line's flex items; one pass, no iteration.
This keeps sizes a closed-form function of the line, which is what makes the DP exact.

### 4.4 Bounded orders

Orders come from `place` only: each item with `before`/`after` has its array slot plus each named slot; `pin` items
are fixed; `alone` adds forced breaks around it as an alternative. The candidates are the Cartesian product of these
choices, generated in lexicographic order of (choice index per movable item, items in array order), and cut at
`orders`. Duplicates are removed by comparing the resulting id sequences. Hard bound on work per layout:
`orders` × *n*² × *m*² ≤ 256 × 20⁴ ≈ 4.1 × 10⁷ in the absolute worst case; with defaults (64 orders) and a page of twenty panels,
about 2 × 10⁵ steps, well under 1 ms in native code and in wasm. An implementation MUST stop at this bound and
MUST NOT use time-based cut-offs (which would differ between machines).

### 4.5 Determinism

So that the page (wasm) and the window (native) pick the same arrangement:

- The runtime's single shared implementation is the reference, but the steps are written so a second implementation
  agrees bit for bit:
- **Quantise first.** Before costing, every size, gap and margin is rounded to the container's `step` (default 1
  design unit) by round-half-to-even; Growing results are rounded the same way, and the rounding remainder of a line
  is given to its last flex item. Costs are then computed from integers × `step`.
- **Integer costs.** Each term is evaluated in IEEE 754 double and then converted to an integer number of micro-units
  (×10⁶, round-half-to-even) before summing, so that summation order cannot change a comparison.
- **Ties.** Among equal integer costs, prefer: (1) fewer lines; (2) the order earliest in the enumeration of 4.4;
  (3) the break sequence that is lexicographically smallest when read as the list of line lengths in items, i.e. the
  earliest break wins; (4) array order of items.
- Device pixels: the final boxes are snapped to the host's device pixel grid (round-half-to-even of position and of
  far edge) after layout, as today; this never feeds back into the choice.

### 4.6 Stability on resize

- **Hysteresis.** The shown arrangement *R*₀ is kept while it is feasible and cost(*R*₀) ≤ cost(*R*best) + `hold` ×
  (normalised cost of one `hold`-wide strip of empty area). Equivalently: the new arrangement must win by the value of
  `hold` design units of width. Dragging back and forth over a threshold therefore flips once, not on every pixel.
- **No history in the result.** The page and the window must agree, and a first load must not depend on how the
  window got there. So hysteresis applies only while a host-driven resize is in progress (`env.resizing`, set by the
  host); when it ends, the layout settles to the plain optimum, with the change animated. A first layout and any
  layout outside a drag are history-free and identical everywhere.
- **Motion.** When the arrangement changes, items keep identity by `id` and move from old box to new box with the
  container's layout transition (Motion chapter: the same tween as a `when` change). Sizes changing within one
  arrangement are continuous and need no animation.

## 5. Snapping

`snap` places an item, or a layer inside a component, at a distance from another item or from its group's sides,
after arrangement, and keeps it there as sizes change:

```json
"snap": { "left": { "to": "env", "side": "right", "gap": "{space.s}" }, "top": { "to": "@group", "side": "top", "gap": 6 } }
```

- Keys are the item's own sides (`left`, `right`, `top`, `bottom`, `centerX`, `centerY`); `to` is a sibling `id`,
  `"@group"` (the block's box) or `"@parent"` (the container's inner box); `side` is the target's side; `gap` defaults
  to the container's `gap` (auto-spacing).
- Two opposite sides snapped fix the size, overriding Growing for that item; one side snapped positions it.
- Snaps are solved in topological order of `to`; a cycle is an authoring error and the snaps on the cycle are ignored.
  Snaps are linear equalities, so there is no solver and no ambiguity. This is the CSS anchor-positioning model
  (`anchor()` insets) over the flex result, and generalises today's `frame`, which is the special case `to: "@parent"`.
- A snapped item does not take part in line breaking unless it also has a main size; it is placed over the arranged
  result. Inside a component, a `frame` on a layer can be rewritten as `snap` against `@parent` with no change.

## 6. Interaction

**Importance and collapsing.** Arrangement first, collapsing last: (1) find the best arrangement in which every item is
at or above its `min`; (2) if none is feasible for the container's box, drop the least important group (the published
order: ascending `importance`, array order among equals) and arrange again, up to the number of groups. An item with
`yield: "shrink"` already gives down to `min` inside 4.3, so collapsing only removes. The kept arrangement then runs
the published Collapsing steps unchanged, so fading and `minScale` behave as today. Items with no `importance` never
give way; if they alone do not fit, Never overlapping applies.

Alternative (decision D2): shrink below `min` before hiding anything.

**Height.** A wrapping container grows downward. When the arrangement is taller than the box and the root has
`scaling`, the root's fit (Adapting to the container) already shrinks the picture; *E*'s overflow term makes the
optimiser prefer arrangements that fit first.

**Nesting.** An arranged child's design size is its preferred size. Its parent sees it as one item with its own
`min`/`basis`/`max`; the child is arranged after its parent has given it a box. No joint optimisation across levels:
it keeps cost bounded and each container explainable on its own.

**Groups and `importance`.** A `group` block collapses as a unit at the lowest `importance` of its members, so a filter
knob group is shown whole or not at all, which is what equal importance gives today, now also for line breaks.

**Web.** The arrangement is part of the shared layout core, compiled to wasm for the page and native for the window.
Because of 4.5, both choose the same arrangement and the same rounded boxes; conformance cases compare arrangements
(line membership, order) exactly and boxes to 10⁻⁹.

**Conformance.** New suite cases: fixed inputs → expected order, breaks, rounded sizes; ties; hysteresis off; the
work bound (an input that hits `orders` exactly).

## 7A. Elastic presentations, orientation and placements

The author's goal, in their words: the layout engine should allow for elastic UIs that present information in the best
way given available size and shape, in either orientation, from a phone in portrait to an ultrawide desktop. Breaks and
sizes (sections 3 to 6) are one axis of choice. This section adds two more that the same optimiser chooses: which
**presentation** each component shows, and which **placement** a component takes in its container.

### 7A.1 What the spec already has

- `dir: "auto"` with `flipAt` picks row or column by fit, then by width ⁄ height ≥ `flipAt`. This is a two-presentation
  choice, by shape, with no hysteresis.
- A root's `aspect` list (`{ below, min, max }`) selects proportions by width, for "a phone's tall layout".
- Size classes and `extensions.OOIDGET_variants` swap whole widgets at fixed widths.
- `when` on children and layers, reading `ui.w`, `ui.h`, `env.sizeClass`.

All are breakpoints chosen by one threshold each, not by what fits best, and none weighs information. The proposal
keeps them and generalises `dir: "auto"`: a presentation list whose entries are chosen by cost, of which
`dir: "auto"` is the case of two entries differing only in `dir`.

### 7A.2 Orientation

`env.orientation` is `"landscape"`, `"portrait"` or `"square"`, from the frame's aspect *r* = W ⁄ H (the area the host
gives, before scaling): portrait below 1 ⁄ *t*, landscape above *t*, square between, with *t* = 1.15. Hysteresis: a
change is taken only when *r* passes the threshold by 5 % (portrait → square at *r* > 1 ⁄ 1.15 × 1.05, and so on),
while `env.resizing`; outside a resize, the plain thresholds apply, so the result is history-free (as in 4.6). The
frame's aspect is also available as `env.frameAspect`. Device rotation is a resize with `env.resizing` false: the new
orientation applies at once, with the layout transition.

### 7A.3 Presentations (per component)

A component declares alternative presentations of itself in its widget:

```json
"presentations": [
  { "id": "full",    "info": 1.0,  "min": [300, 340], "prefer": [360, 367], "layout": { "...": "two knob rows, title, values" } },
  { "id": "wide",    "info": 0.9,  "min": [520, 180], "prefer": [620, 200], "orientation": "landscape", "layout": { "...": "one knob row" } },
  { "id": "compact", "info": 0.6,  "min": [180, 160], "prefer": [220, 180], "detail": { "labels": "short", "values": false } },
  { "id": "icon",    "info": 0.15, "min": [44, 44] }
]
```

| Member | Meaning |
|---|---|
| `id` | Name; `env.presentation` reads it inside the component, so layers and children can use `when` on it. |
| `info` | Information kept, 0..1, relative to the richest presentation. The author's statement of what is lost. Expression. |
| `min`, `prefer`, `max` | [w, h] bounds and preferred size of this presentation. They replace the item's `min`/`basis`/`max` while it is shown (main axis from the pair, cross axis now known per presentation). |
| `orientation` | Optional: `"landscape"`, `"portrait"` or a list; the presentation is only a candidate in those. Also accepts `aspect: { min, max }` of the *component's own box* for shape-aware choices inside a frame. |
| `layout`, `children`, `layers` | Overrides merged onto the widget (the same merge as variants): a different arrangement, e.g. knobs in two rows or one, a column instead of a row. |
| `detail` | Levels of detail as named flags (`labels: "full" | "short" | "none"`, `values`, `grid`, `title`), read as `env.detail.*` by layers' `when`. |

A component with no `presentations` has one, implicitly, with `info: 1`. A presentation's `min` is a hard bound, so
"drop the grid, then the values, then shorten labels" is a list of presentations in decreasing `info` and size; the
author does not write thresholds.

**Scoring.** Each item's chosen presentation *p* adds to the cost of 3.3 the term
`info` × *I* where *I* = `importance-weight` × (1 − *p*.info), with `importance-weight` = 1 + the item's
`importance` (absent `importance` counts as the container's highest plus one: never-yielding items are the last to
lose detail). The container weight is `arrange.info` (default 2: losing a tenth of a panel's information costs as much
as a fifth of the box left empty). So the optimiser trades empty space against information, and the least important
panels simplify first, the same order collapsing uses.

**Bounding.** Presentations multiply the search. Two limits keep it exact and bounded:
1. Presentations are chosen per line, not globally: inside the DP of 4.2, a line's cost is the minimum over its items'
   presentation choices, which is separable when the line's cross size is fixed; the DP state's height key (4.2)
   already enumerates cross sizes, so for each candidate line height each item takes its cheapest presentation that
   fits that height (independent per item, O(*m* × *p*)). Total work grows by a factor *p* (presentations per item,
   at most 8), not *p*ⁿ.
2. Orientation filters candidates before the search.

Ties between presentations go to the higher `info`, then to the earlier in the list.

**Stability.** During `env.resizing`, an item keeps its shown presentation unless the new one wins by the `hold` margin
of 4.6, and a presentation change animates as a `when` change (cross-fade of the overrides, boxes tweened). Outside a
resize the result is history-free.

**Nesting.** A component's presentation is chosen by its parent's arrangement (it is the parent's item). Inside the
chosen presentation, the component's own container may again be arranged; that is a separate, later layout (D6).

### 7A.4 Placements (per child in its container)

A child may declare candidate places in its container, each with its own presentation:

```json
{ "id": "macros", "use": "settings_panel", "importance": 3,
  "placements": [
    { "id": "inline", "presentation": "strip" },
    { "id": "top",    "edge": "top",    "presentation": "strip", "prefer": 1 },
    { "id": "bottom", "edge": "bottom", "presentation": "strip", "prefer": 2 },
    { "id": "left",   "edge": "left",   "presentation": "column", "orientation": "landscape", "prefer": 3 },
    { "id": "right",  "edge": "right",  "presentation": "column", "orientation": "landscape", "prefer": 4 },
    { "id": "grid",   "edge": "bottom", "presentation": "grid", "orientation": "portrait" }
  ],
  "placement": "{project.macrosPlacement}"
}
```

- `inline`: the child takes part in the arranged flow (sections 3 to 4), with `place` freedom as before.
- `edge`: the child is taken out of the flow and docked as a strip along that side of the container's inner box, full
  length, with the named presentation's cross size; the rest of the container is arranged in what remains. This is the
  CSS model of a grid with a named edge track, so the normative text can be written in grid terms.
- `prefer`: rank, adding `order` × 0.1 × rank to the cost, so order is a soft preference; candidates without it rank 0.
- `placement`: a pin. When given (a literal id, or an expression/token), only that candidate is considered. An authoring tool
  shows the candidates as handles on the canvas; picking one writes `placement` (and clearing it returns to automatic),
  so it is a visible, editable choice, not JSON-only.

**Combining.** A placement is chosen per container. The search: for each docked-child configuration (product of each
docked-capable child's candidates, at most `arrange.placements`, default 16, enumerated in declaration order, cut there),
compute the remaining inner box and run 4.2 to 4.4 on the flow. Group affinity: a `group` moves as a block, so
`placements` on any member applies to the whole group; growing rules apply inside an edge strip as in a non-wrapping
row (or column for a side). Importance: if no configuration fits, collapsing (section 6) removes the least important
group, and a docked child that collapses frees its edge. Work bound: placements × orders × the 4.4 bound; defaults give
16 × 64 × n² × m² × p, ≈ 10⁷ worst case for n = 20, still a hard, time-independent bound. Hysteresis and ties as in
4.5 and 4.6 (ties: declaration order of placements).

## 7B. An authoring tool (informative)

An authoring tool is not the spec; this section says how the rules above are seen and edited on the board, since an authoring tool is
WYSIWYG and no capability should exist only in JSON. Everything below appears only while the layout context of an
arranged container is active (its selection, or the layout tool), in the Tonal grays, drawn on the canvas, with no new
panel; the property sections show the same values as fields.

| On the board | Edit | Writes |
|---|---|---|
| Edge handles on each item: a solid tick at `min`, a hollow one at `basis`/`prefer.size`, a bar at `max` | drag | `min`, `basis`, `max`, `prefer.size` |
| Grow share badge on the item's trailing edge (×1, ×2) | drag up/down, or type | `flex` |
| Importance badge (a number, darker = keeps longer); items that would give way at the current size drawn dimmed | click to step, drag in the stack order | `importance`, `yield` (badge long-press) |
| Groups as tinted hulls hugging their members | lasso members, "Group"; drag an item into or out of a hull | `group` |
| Order freedom: a dashed slot marker at each place the item may move to; a line-start marker as a notch | drag the item onto a slot to allow it, off to disallow; click the notch | `place.before`/`after`, `place.lineStart`, `pin` |
| Line-break preferences as small hinges between items | click to cycle avoid / free / prefer / always | `place.breakBefore`/`breakAfter` |
| Snapping as measured guides (distance label) between the item and its target or group side | drag the guide's end to another item or side; drag the label to change the gap; double-click to auto-space | `snap` |
| Candidate placements as ghost outlines in the container (top, bottom, sides, inline), the chosen one solid | click a ghost to raise its preference; click the pin to pin it; unpin to return to automatic | `placements[].prefer`, `placement` |
| Presentations as a thumbnail row on the component's selection pill, with info and min size | drag to reorder; edit one in place by entering it | `presentations[]` |
| Frame strip: artboards side by side (390×844, 844×390, 1024, 1280, 1440, 1920, 3440×1440, editable), each showing live what the optimiser chose, the cost terms as a small bar | add/remove/resize frames; click a frame to edit at that size; pinning in one frame offers "this frame only" (writes a `when` on `env.orientation` or `ui.w`) or "everywhere" | the project's preview frames (an authoring tool data, not the component) and pins |

Weights (`arrange.fill`, `size`, `info`, …) are a slider group in the container's layout section, with the frame strip
updating as they move; they are tokens by default (`layout.arrange.*`).

## 8. Normative wording

The normative text, when written, names only standards: CSS Flexible Box Layout, CSS Anchor Positioning (for `snap`),
IEEE 754 and ECMA-262. The line-breaking method is described by its steps; "Knuth-Plass" appears only in this
proposal as background.

## 9. Decisions for the author

- **D1. Opt-in, or the default for `wrap: true`?** Recommend opt-in (`arrange`), so every existing page keeps its
  boxes and the conformance suite's flex cases stand.
- **D2. Hide or shrink first when nothing fits at `min`?** Recommend hide the least important group first (section 6):
  `min` is the author's statement that a panel is unusable below it.
- **D3. Hysteresis only during a host resize, or always?** Recommend only during a resize (`env.resizing`), settling to
  the history-free optimum afterwards; anything else lets page and window disagree.
- **D4. When items hit `max` and lines cannot fill**: leave the end gap, justify (`space-between`), or let `max` be soft
  (cost beyond it)? Recommend a soft `prefer.size` plus hard `max` as today, and `justify` the author's choice; an
  optimiser that silently overrides `max` is surprising.
- **D5. Default order freedom**: none (array order) or free reordering within a cost? Recommend none; freedom only by
  `place`.
- **D6. Optimise across nesting levels?** Recommend no: each container on its own, for bounded and explainable results.
- **D7. Integer cost quantum and `step`**: recommend 10⁻⁶ cost units and `step: 1` design unit, with device-pixel
  snapping after.
- **D8. `snap` scope**: siblings and `@group`/`@parent` only, or any id in the component? Recommend siblings and the
  two keywords; reaching across containers couples layouts and breaks the per-container bound.
- **D9. Default weights** (`fill` 1, `size` 0.3, `order` 0.2, `lines` 0.1): recommend these, tuned on a real page, exposed
  as tokens (`layout.arrange.*`) so a design system can change them once.
- **D10. Presentations in the component or as variants?** Recommend in the component (`presentations`), merged like
  variants, so the optimiser can weigh them; keep `OOIDGET_variants` and size classes for designs that differ wholly.
- **D11. `info`: author-declared, or derived (count of controls and labels shown)?** Recommend declared, with an authoring tool
  proposing a derived value; a count does not know a waveform display matters more than a label.
- **D12. Orientation threshold** (`t` = 1.15, 5 % hysteresis during resize only): recommend these, as tokens.
- **D13. Phones: scroll or fit?** Recommend `scroll.y` on the page in portrait below `compact` widths, with
  presentations chosen for the frame's width only; fitting a whole page into 390×844 drops too much.
- **D14. Docked placements as grid edge tracks** in the normative text: recommend yes, so the wording stays in CSS
  Grid terms.
