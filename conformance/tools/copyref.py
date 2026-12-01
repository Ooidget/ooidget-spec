"""The suite's copy cases, tests/copy.json, and the model of the spec's Copy prose (Layers, Text selection) that works
their answers: written from the prose alone, independently of any runtime, so that a runtime is checked against a second
implementation and not against itself.

    python3 conformance/tools/copyref.py                 writes conformance/tests/copy.json
    python3 conformance/tools/copyref.py --out <file>    writes it there instead (to compare: cmp <file> tests/copy.json)

Python 3.8 or later, the standard library only. A page is given as its selectable layers in drawing order, each
(text, cell): cell is None or what the layer's `cell` holds. The texts are ASCII, one unit a character. copy(layers,
start, end) gives what a copy of the selection from place start to place end gives, a place (layer, offset). A new case
is added to CASES and the file written again, never edited by hand.
"""

import json
import os
import sys

PITCH = 20  # (each layer's box, one under the other)
WIDTH = 240


def cell(table, row):
    return {"table": table, "row": row}


def is_cell(c):
    """a cell names its table and its row, each a string or a number"""
    return isinstance(c, dict) and all(
        isinstance(c.get(k), (str, int, float)) and not isinstance(c.get(k), bool) for k in ("table", "row")
    )


def between(a, b):
    if is_cell(a) and is_cell(b) and a["table"] == b["table"]:
        return "\t" if a["row"] == b["row"] else "\n"
    return "\n\n"


def copy(layers, start, end):
    """the copied text of the selection from start to end, start before end in drawing order"""
    parts = []
    for i in range(start[0], end[0] + 1):
        text, c = layers[i]
        a = start[1] if i == start[0] else 0
        b = end[1] if i == end[0] else len(text)
        empty_cell_within = start[0] < i < end[0] and is_cell(c) and not text
        if a < b or empty_cell_within:
            parts.append((text[a:b], c))
    out = ""
    for k, (text, c) in enumerate(parts):
        if k:
            out += between(parts[k - 1][1], c)
        out += text
    return out


def layer(i, text, c, form):
    """layer i of the page: a text layer, its cell as given, computed, or - empty - a runs layer with no runs"""
    box = [0, i * PITCH, WIDTH, PITCH]
    out = {"runs": [], "box": box} if form == "norun" else {"text": json.dumps(text), "box": box}
    out["selectable"] = True
    if c is None:
        return out
    if form == "computed":
        out["cellExpr"] = f"({{ table: s.table, row: {json.dumps(c['row'])} }})"
    else:
        out["cell"] = c
    return out


def scene(name, layers, start=None, end=None, form="given"):
    """a page of the layers, the selection set from the keys (all of it) or by a host's drag, then copied"""
    # ("norun": the empty layers alone have no runs)
    forms = [form if form != "norun" or not t else "given" for t, _ in layers]
    page = [layer(i, t, c, forms[i]) for i, (t, c) in enumerate(layers)]
    height = PITCH * len(layers)
    state = {"table": 1} if form == "computed" else {}
    whole = start is None
    start = start or (0, 0)
    end = end or (len(layers) - 1, len(layers[-1][0]))
    if whole:
        steps = [{"frame": True}, {"key": {"vk": 65, "ctrl": True}}]
    else:
        # (a unit is half the size wide - 6 at the default size 12 -, a press at a place's x on its line's middle)
        x = [6 * start[1], PITCH * start[0] + PITCH // 2]
        y = [6 * end[1], PITCH * end[0] + PITCH // 2]
        steps = [
            {"frame": True},
            {"down": x},
            {"move": y},
            {
                "up": y,
                "selection": {
                    "anchor": {"path": "", "layer": start[0], "offset": start[1]},
                    "focus": {"path": "", "layer": end[0], "offset": end[1]},
                },
            },
        ]
    steps.append({"key": {"vk": 67, "ctrl": True}, "copied": copy(layers, start, end)})
    return {
        "name": name,
        "kind": "scene",
        "root": "page",
        "size": [WIDTH, height],
        "components": {"page": {"widget": {"size": [WIDTH, height], "state": state, "layers": page}}},
        "steps": steps,
    }


def table(t, rows):
    return [(text, cell(t, r)) for r, row in enumerate(rows) for text in row]


def cases():
    two = table("t", [["ab", "cd"], ["ef", "gh"]])
    around = [("intro", None), *two, ("outro", None)]
    holes = table(1, [["ab", "", "ef"], ["", "gh", ""], ["ij", "kl", "mn"]])
    return [
        scene("a copy joins a table's cells with tabs and its rows with line feeds, a blank line around it", around),
        scene("a copy from within one cell to within a later row's", around, (1, 1), (4, 1)),
        scene("a copy within one row", around, (3, 0), (4, 2)),
        scene("an empty cell within the selection keeps its column", holes),
        scene("an empty cell with no runs keeps its column too", holes, form="norun"),
        scene("a boundary cell the selection leaves nothing of gives none", two, (0, 2), (3, 2)),
        scene(
            "two tables one after the other have a blank line between them",
            table("a", [["ab", "cd"]]) + table("b", [["ef", "gh"]]),
        ),
        scene(
            "a layer whose cell names no row, or is no object, is no cell",
            [("ab", cell("t", 0)), ("cd", {"table": "t"}), ("ef", "t"), ("gh", cell("t", 0)), ("ij", cell("t", 0))],
        ),
        scene(
            "a table and a row compare as values: the number 1 is not the string 1",
            [("ab", cell(1, 0)), ("cd", cell("1", 0))],
        ),
        scene(
            "a computed cell (cellExpr) joins as a given one", table(1, [["ab", "cd"], ["ef", "gh"]]), form="computed"
        ),
        scene("a layer that is no cell and empty gives nothing", [("ab", None), ("", None), ("cd", None)]),
    ]


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = (
        sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else os.path.join(here, "..", "tests", "copy.json")
    )
    suite = {
        "section": "layers",
        "about": "Text selection's copy: layers' parts joined by a blank line, a table's cells by tabs in a row and line feeds between rows (Layers, Text selection). They assume the widths a runtime with no face of the layers' family measures in the reference core: every unit half the size wide. Written by tools/copyref.py.",
        "cases": cases(),
    }
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(suite, f, indent=1, ensure_ascii=False)
        f.write("\n")


if __name__ == "__main__":
    main()
