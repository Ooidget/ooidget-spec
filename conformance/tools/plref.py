"""The suite's paragraph cases, tests/paragraph.json, and the model of the spec's Paragraph layout (Layers) that works
their answers: written from the prose alone, independently of any runtime, so that a runtime is checked against a
second implementation and not against itself.

    python3 conformance/tools/plref.py                 writes conformance/tests/paragraph.json
    python3 conformance/tools/plref.py --out <file>    writes it there instead (to compare: cmp <file> tests/paragraph.json)

Python 3.8 or later, the standard library only. A paragraph is given as runs, each (text, advances): advances maps a
character to its advance, "*" any other - or, an inline box, (text, {"box": width}). Units are UTF-16 code units. lay_out(runs, width, options) gives the lines as
the `paragraph` kind expects them. A new case is added to CASES and the file written again, never edited by hand.
"""

import json
import math
import os
import sys

SLACK = 0.01
SHY = "­"
INFINITELY_BAD = 10000
MOST_ACTIVE = 1024
DEFAULTS = {
    "breaking": "greedy",
    "align": "left",
    "stretch": 0.5,
    "shrink": 1 / 3,
    "tolerance": 200,
    "finalTolerance": 10000,
    "linePenalty": 10,
    "hyphenPenalty": 50,
    "doubleHyphenDemerits": 10000,
    "fitnessDemerits": 10000,
}


def utf16(s):
    out = []
    for ch in s:
        cp = ord(ch)
        if cp >= 0x10000:
            cp -= 0x10000
            out += [(chr(0xD800 + (cp >> 10)), ch), (chr(0xDC00 + (cp & 0x3FF)), ch)]
        else:
            out.append((ch, ch))
    return out


def is_space(u):
    return u in (" ", "\t")


class Para:
    """a paragraph's units placed by their advances, and its break opportunities: (kind, end, next, hyphen)"""

    def __init__(self, units, unit0):
        self.unit0 = unit0
        self.ch = [u[0] for u in units]
        # (an inline box's units: the first as wide as the box, none a space, a soft hyphen or, past it, a stop)
        self.boxed = ["box" in u[1] for u in units]
        self.inner = [u[1].get("inner", False) for u in units]
        self.n = len(units)
        self._place(units)
        self._find_breaks()

    def _place(self, units):
        """each unit's x and advance (a soft hyphen: none, its hyphen's width kept apart)"""
        n = len(units)
        self.adv, self.x, self.hy = [0.0] * n, [0.0] * n, [0.0] * n
        x = 0.0
        for k, (u, table, whole) in enumerate(units):
            if "box" in table:
                a = float(table["box"])
                self.x[k], self.adv[k] = x, a
                x += a
                continue
            if u == SHY:
                self.x[k], self.adv[k] = x, 0.0
                self.hy[k] = float(table.get("-", table["*"]))
                continue
            a = float(table.get(whole, table["*"]))
            self.x[k], self.adv[k] = x, a
            x += a

    def _find_breaks(self):
        """a break after each run of spaces and each soft hyphen, and the paragraph's end"""
        n = self.n
        self.breaks = []
        k = 0
        while k < n:
            if self.space(k):
                a = k
                while k < n and self.space(k):
                    k += 1
                if k < n:
                    self.breaks.append(("space", a, k, 0.0))
                continue
            if self.ch[k] == SHY and not self.boxed[k]:
                self.breaks.append(("hyphen", k + 1, k + 1, self.hy[k]))
            k += 1
        t = n
        while t > 0 and self.space(t - 1):
            t -= 1
        self.breaks.append(("end", t, n, 0.0))

    def space(self, k):
        return is_space(self.ch[k]) and not self.boxed[k]

    def right(self, k):
        return 0.0 if k == 0 else self.x[k - 1] + self.adv[k - 1]

    def origin(self, k):
        return self.x[k] if k < self.n else self.right(self.n)

    def stop(self, k):
        return k == 0 or k >= self.n or not (self.inner[k] or 0xDC00 <= ord(self.ch[k]) <= 0xDFFF)

    def width(self, s, kind, end, hyphen):
        plain = self.right(end) - self.origin(s) if end > s else 0.0
        return plain + (hyphen if kind == "hyphen" else 0.0)

    def spaces(self, s, end):
        c, w = 0, 0.0
        for k in range(s, end):
            if self.space(k):
                c += 1
                w += self.adv[k]
        return c, w


def greedy(p, W):
    lines, s, cand, i = [], 0, None, 0
    while i < len(p.breaks):
        b = p.breaks[i]
        kind, end, nxt, hy = b
        plain = p.right(end) - p.origin(s) if end > s else 0.0
        if plain > W + SLACK and end > s + 1:
            if cand is not None:
                lines.append((s, cand[1], cand[2], cand[0], cand[3]))
                s, cand = cand[2], None
                continue
            k = word_break(p, s, end, W)
            if k is not None:
                lines.append((s, k, k, "word", 0.0))
                s = k
                continue
        if kind == "end":
            lines.append((s, end, nxt, "paragraph", 0.0))
            return lines
        if kind == "space" or plain + hy <= W + SLACK:
            cand = b
        i += 1
    return lines


def word_break(p, s, end, W):
    k = s + 1
    while k < end:
        if not p.space(k) and p.right(k + 1) - p.origin(s) > W + SLACK:
            at = k
            while at > s and not p.stop(at):
                at -= 1
            if at > s:
                return at
        k += 1
    return None


def fitness(r):
    return 0 if r < -0.5 else 1 if r <= 0.5 else 2 if r <= 1 else 3


def ratio(p, s, b, W, o):
    kind, end, _, hy = b
    L = p.width(s, kind, end, hy)
    _, sw = p.spaces(s, end)
    Y, Z = o["stretch"] * sw, o["shrink"] * sw
    e = W - L
    if kind == "end" and e >= -SLACK:
        return 0.0
    if abs(e) <= SLACK:
        return 0.0
    if e > 0:
        return e / Y if Y > 0 else math.inf
    return e / Z if Z > 0 else -math.inf


def _farther(nodes, dropped, a):
    """whether node a, a start no line can reach this break from, outranks the one kept so far: the later, then the cheaper"""
    if dropped is None:
        return True
    node, kept = nodes[a], nodes[dropped]
    return node[0] > kept[0] or (node[0] == kept[0] and node[3] < kept[3])


def _demerits(b, bad, f, fa, ha, o):
    """what a line ending at break b costs: its badness, the break's penalty, a second hyphen in a row, a jump of fitness class"""
    pen = o["hyphenPenalty"] if b[0] == "hyphen" else 0
    d = (o["linePenalty"] + bad) ** 2 + (pen * pen if pen >= 0 else -pen * pen)
    if ha and b[0] == "hyphen":
        d += o["doubleHyphenDemerits"]
    if abs(f - fa) > 1:
        d += o["fitnessDemerits"]
    return d


def _scan(p, nodes, active, b, W, o, tolerance):
    """the active starts a line to break b may come from: those still reachable, the best way in for each fitness
    class ((demerits, node) or None), and the dropped start an overfull final pass falls back to"""
    best, keep, dropped = [None] * 4, [], None
    for a in active:
        _, s, fa, da, ha, _ = nodes[a]
        r = ratio(p, s, b, W, o)
        if r < -1:
            if _farther(nodes, dropped, a):
                dropped = a
            continue
        keep.append(a)
        bad = min(100 * abs(r) ** 3, INFINITELY_BAD)
        if bad > tolerance:
            continue
        f = fitness(r)
        total = da + _demerits(b, bad, f, fa, ha, o)
        if best[f] is None or total < best[f][0]:
            best[f] = (total, a)
    return keep, dropped, best


def _open_nodes(nodes, active, best, bi, b, o, final, dropped):
    """a node for each fitness class within fitnessDemerits of the best; failing all, in the final pass, an overfull line"""
    mins = [x[0] for x in best if x is not None]
    if mins:
        lo = min(mins)
        for f in range(4):
            if best[f] is not None and best[f][0] <= lo + o["fitnessDemerits"]:
                nodes.append((bi, b[2], f, best[f][0], b[0] == "hyphen", best[f][1]))
                active.append(len(nodes) - 1)
    elif final and not active and dropped is not None:  # (overfull: from the latest start, as TeX's final pass)
        D = nodes[dropped][3] + (o["linePenalty"] + INFINITELY_BAD) ** 2
        nodes.append((bi, b[2], 0, D, b[0] == "hyphen", dropped))
        active.append(len(nodes) - 1)
    while len(active) > MOST_ACTIVE:  # (past the bound, the costliest start goes: on a tie, the later)
        worst = max(range(len(active)), key=lambda i: (nodes[active[i]][3], i))
        del active[worst]


def optimal(p, W, o, tolerance, final):
    """total fit at tolerance; in the final pass, an overfull line where no line can reach a break. None: nothing"""
    nodes = [(-1, 0, 1, 0.0, False, None)]  # (break index or -1, start unit, fitness, demerits, hyphenated, prev node)
    active = [0]
    for bi, b in enumerate(p.breaks):
        active, dropped, best = _scan(p, nodes, active, b, W, o, tolerance)
        _open_nodes(nodes, active, best, bi, b, o, final, dropped)
        if b[0] == "end":
            ends = [k for k in active if nodes[k][0] == bi]
            if not ends:
                return None
            return chain(p, nodes, min(ends, key=lambda k: (nodes[k][3], nodes[k][2])))
        if not active:
            return None
    return None


def chain(p, nodes, win):
    back, k = [], win
    while nodes[k][0] != -1:
        back.append(k)
        k = nodes[k][5]
    lines, s = [], 0
    for k in reversed(back):
        kind, end, nxt, hy = p.breaks[nodes[k][0]]
        lines.append((s, end, nxt, {"space": "space", "hyphen": "hyphen", "end": "paragraph"}[kind], hy))
        s = nxt
    return lines


def lines_of(p, W, o):
    if o["breaking"] == "optimal":
        found = optimal(p, W, o, o["tolerance"], False) or optimal(p, W, o, o["finalTolerance"], True)
        if found:
            return found
    return greedy(p, W)


def paragraphs(runs):
    """the runs' paragraphs: split at their line feeds, but an inline box's"""
    units = []
    for text, table in runs:
        for k, (u, whole) in enumerate(utf16(text)):
            mine = {"box": table["box"] if k == 0 else 0, "inner": k > 0} if "box" in table else table
            units.append((u, mine, whole))
    paras, cur, start = [], [], 0
    for k, u in enumerate(units):
        if u[0] == "\n" and "box" not in u[1]:
            paras.append(Para(cur, start))
            cur, start = [], k + 1
        else:
            cur.append(u)
    paras.append(Para(cur, start))
    return paras


def lay_out(runs, W, options=None):
    o = dict(DEFAULTS, **(options or {}))
    out = []
    for p in paragraphs(runs):
        for s, end, nxt, kind, hy in lines_of(p, W, o):
            L = p.width(s, kind, end, hy)
            c, sw = p.spaces(s, end)
            justified = o["align"] == "justify" and kind != "paragraph"
            delta = max((W - L) / c, -o["shrink"] * sw / c) if c > 0 and (justified or L > W) else 0.0
            out.append(
                {
                    "start": p.unit0 + s,
                    "end": p.unit0 + end,
                    "next": p.unit0 + nxt,
                    "width": round(L, 6),
                    "delta": round(delta, 6),
                    "hyphen": kind == "hyphen",
                }
            )
    return out


# --- the cases ---------------------------------------------------------------------------------------------------------

WORDS = {
    1: ["a", "I", "o"],
    2: ["to", "of", "an", "in", "we", "be"],
    3: ["the", "old", "sea", "and", "red"],
    4: ["well", "fair", "blue", "wind", "rain"],
    5: ["brave", "seven", "happy", "lines", "quiet"],
    6: ["tender", "bright", "silver", "garden"],
    7: ["morning", "harbour", "lantern"],
    8: ["mountain", "evenings"],
}


def worded(text):
    """a pattern's a-words as words of the same lengths, its soft hyphens kept in place (every letter is as wide)"""
    out, used = [], {}
    for token in text.split(" "):
        letters = token.replace(SHY, "")
        pool = WORDS[len(letters)]
        w = pool[used.get(len(letters), 0) % len(pool)]
        used[len(letters)] = used.get(len(letters), 0) + 1
        it = iter(w)
        out.append("".join(SHY if c == SHY else next(it) for c in token))
    return " ".join(out)


def case(name, runs, width, options=None, note=None):
    lines = lay_out(runs, width, options)
    given = [{"text": t, "box": a["box"]} if "box" in a else {"text": t, "advances": a} for t, a in runs]
    c = {"name": name, "kind": "paragraph", "runs": given, "width": width}
    if options:
        c["options"] = options
    c["expect"] = [{k: l[k] for k in ("start", "end", "width", "delta", "hyphen")} for l in lines]
    if note:
        c["note"] = note
    return c


EVEN = {"*": 10, " ": 10}
NARROW = {"*": 10, " ": 6}
HY = {"*": 10, " ": 10, "-": 10}
J, O = {"align": "justify"}, {"breaking": "optimal"}
OJ = {"breaking": "optimal", "align": "justify"}
CLASSIC = worded("a aa aaaa aaa a aa a aaaaa a aa aa aaa a aaaaaa aaaaaa aaaa aaaaa aaaaa aaaaa")
SHRINKS = worded("a a a aa aaa a")
DOUBLE = worded("aa aaa\xadaa aaa\xadaa aa aaa aa\xadaaa aaaaa aa\xadaa aa\xadaa aa\xadaa")
FITNESS = worded("aa aa aaaaa aa\xadaa aaaaa aaa\xadaaaa aa\xadaa aa\xadaaa aaa aa aa\xadaa aaaaa")
PAIR = "\U0001f600"


def cases():
    return _breaking_cases() + _text_cases()


def _breaking_cases():
    return [
        case(
            "greedy: each line takes the words that fit; the spaces at a break hang",
            [("the old sea and the wind", EVEN)],
            120,
        ),
        case("greedy: a width within 0.01 of the box's fits", [("aaaa", {"*": 10.002})], 40),
        case("greedy: a width more than 0.01 over the box's does not fit", [("aaaa", {"*": 10.003})], 40),
        case(
            "greedy and justified: each line but the last widens its spaces by the same delta",
            [("the old sea and the red wind", EVEN)],
            120,
            J,
        ),
        case(
            "optimal: the breaks of least demerits, not greedy's (letters 10, spaces 6)",
            [(CLASSIC, NARROW)],
            250,
            OJ,
            "Greedy fills the first line to 248 and leaves the second at 230; total fit takes 232 and 246, both decent.",
        ),
        case("optimal, greedy for comparison: the same paragraph broken first-fit", [(CLASSIC, NARROW)], 250, J),
        case(
            "optimal: a line shrunk to take one more word, its delta negative",
            [(SHRINKS, EVEN)],
            110,
            OJ,
            "Greedy's first line would be 80 wide with 3 spaces, r = 2 (badness 800, over the tolerance); total fit sets 120 in 110 by shrinking its 4 spaces, r = -0.75.",
        ),
        case("optimal, not justified: a line wider than the box is still shrunk to it", [(SHRINKS, EVEN)], 110, O),
        case("justify: the last line is ragged, its spaces as they are", [("aa aa aa aa aa", EVEN)], 75, J),
        case("justify: a line that ends at a forced break is not justified", [("aa aa\naa aa aa aa", EVEN)], 75, J),
        case("a single word: one line", [("word", EVEN)], 100, OJ),
        case("greedy: a single word wider than the box is broken inside it", [("abcdefghijkl", EVEN)], 50, J),
        case(
            "optimal: a single word wider than the box stays whole on an overfull line (the final pass)",
            [("abcdefghijkl", EVEN)],
            50,
            OJ,
        ),
        case(
            "optimal: an overfull word is a line of its own, the lines around it still total fit (the final pass)",
            [("an extraordinarily long word", EVEN)],
            100,
            OJ,
            'No breaking is feasible: the first pass finds none; the final pass sets "extraordinarily" (150) on an overfull line from the latest start, where greedy would break it inside.',
        ),
        case(
            "a surrogate pair is never split: it moves to the next line whole", [("a" + PAIR, {"*": 10, PAIR: 10})], 25
        ),
        case(
            "a surrogate pair that begins a line and overflows it stays whole on it",
            [(PAIR + PAIR, {"*": 10, PAIR: 10})],
            15,
        ),
        case(
            "a soft hyphen taken: the line ends after it with a hyphen, counted in its width",
            [("hyph­enation of words", HY)],
            70,
        ),
        case("a soft hyphen not taken: no hyphen, no width", [("hyph­enation", HY)], 200),
        case("a soft hyphen whose hyphen does not fit is not taken", [("aaaa­bbbb", HY)], 45),
        case("optimal: a break at a soft hyphen, found by the final pass", [("hyph­enation of words", HY)], 70, OJ),
        case(
            "optimal: two hyphenated lines in a row cost doubleHyphenDemerits",
            [(DOUBLE, HY)],
            140,
            {"breaking": "optimal", "doubleHyphenDemerits": 100000},
        ),
        case("optimal: the same paragraph with TeX's doubleHyphenDemerits", [(DOUBLE, HY)], 140, O),
        case("optimal: a jump of fitness class costs fitnessDemerits", [(FITNESS, HY)], 140, O),
        case(
            "optimal: the same paragraph with no fitnessDemerits",
            [(FITNESS, HY)],
            140,
            {"breaking": "optimal", "fitnessDemerits": 0},
        ),
    ]


def _text_cases():
    return [
        case(
            "optimal: nothing within the tolerance - the final pass at finalTolerance breaks it",
            [("aa aa aa aa aa aa aa", EVEN)],
            75,
            {"breaking": "optimal", "align": "justify", "tolerance": 10},
        ),
        case(
            "optimal: the final pass at TeX's tolerances - no breaking within 200, one within 10000",
            [(CLASSIC, NARROW)],
            130,
            OJ,
        ),
        case(
            "optimal: a looser tolerance accepts the same paragraph in the first pass",
            [("aa aa aa aa aa aa aa", EVEN)],
            75,
            {"breaking": "optimal", "align": "justify", "tolerance": 800},
        ),
        case(
            "optimal: greedy, only when the final pass finds nothing within finalTolerance either",
            [("aaa aa", EVEN)],
            58,
            {"breaking": "optimal", "tolerance": 10, "finalTolerance": 10},
        ),
        case(
            "optimal: an overfull line's spaces shrink no further than their shrink (the final pass)",
            [("a b cccccccccccc", EVEN)],
            50,
            {"breaking": "optimal", "tolerance": 10, "finalTolerance": 10},
        ),
        case(
            "a forced break: each paragraph laid out on its own, positions counted across it",
            [("aa bb\ncc dd ee", EVEN)],
            50,
            OJ,
        ),
        case(
            "each run measured in its own style: a bold run's wider advances",
            [("aa ", EVEN), ("BBBB", {"*": 14, " ": 12}), (" cc dd", EVEN)],
            100,
        ),
        case("a tab breaks a line as a space does", [("aaaa\tbbbbbbb", EVEN)], 100),
        case("trailing spaces are not counted in the last line's width", [("aa bb   ", EVEN)], 200, J),
        case("an empty paragraph is one empty line", [("", EVEN)], 100, OJ),
        case(
            "an inline box is one unit of its width: its spaces are no breaks, and its line feed ends no paragraph",
            [("aa ", EVEN), ("x y\nz", {"box": 50}), (" cc dd", EVEN)],
            80,
            J,
        ),
        case(
            "greedy: a box wider than the line stands whole on a line of its own",
            [("aa ", EVEN), ("x y", {"box": 200}), (" cc", EVEN)],
            100,
        ),
        case(
            "optimal: a box wider than the line stays whole on an overfull line (the final pass)",
            [("aa ", EVEN), ("x y", {"box": 200}), (" cc", EVEN)],
            100,
            O,
        ),
        case(
            "a box with no space around it stays in its word, which breaks at its edges only",
            [("(", EVEN), ("q q", {"box": 60}), (")", EVEN)],
            65,
        ),
        case(
            "optimal: past the bound of 1024 starts the costliest are dropped, the paragraph's start kept: one line",
            [(" ".join(["a"] * 5000), EVEN)],
            100000,
            O,
            "5 000 one-letter words, 99 990 wide: 1 025 starts are active at once. Dropping the earliest would drop the "
            "paragraph's start and give two lines; the costliest go instead, and the one line the unbounded search gives "
            "is kept. (Its model takes some 20 s.)",
        ),
    ]


def first_pass_finds(runs, width, options):
    """whether the first pass alone breaks every paragraph of a case's text: a case named for the final pass must not"""
    o = dict(DEFAULTS, **options)
    return all(optimal(p, width, o, o["tolerance"], False) is not None for p in paragraphs(runs))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = (
        sys.argv[sys.argv.index("--out") + 1]
        if "--out" in sys.argv
        else os.path.join(here, "..", "tests", "paragraph.json")
    )
    suite = {
        "section": "layers",
        "about": 'Paragraph layout: break opportunities, greedy and optimal (Knuth-Plass) breaking with its parameters and TeX\'s final pass, justification, soft hyphens, surrogate pairs and forced breaks (Layers, Paragraph layout). Each run gives its advances: a table from a character to its advance, "*" any other, so the answers depend on no face. Written by tools/plref.py.',
        "cases": cases(),
    }
    for c in suite["cases"]:
        runs = [(r["text"], r["advances"] if "advances" in r else {"box": r["box"]}) for r in c["runs"]]
        assert ("final pass" in c["name"]) != first_pass_finds(runs, c["width"], c.get("options", {})) or c.get(
            "options", {}
        ).get("breaking") != "optimal", c["name"]
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(suite, f, indent=1, ensure_ascii=False)
        f.write("\n")


if __name__ == "__main__":
    main()
