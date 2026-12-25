"""Compact helpers for writing lessons. In a throwaway script:

    import sys; sys.path.insert(0, "/path/to/repo/tools")
    from author import *

save() writes content/ib/<id>.json and updates the index in teaching order.
Scene ids must match what js/scenes.js creates; `node tools/validate.mjs` checks them.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOPICS = ["Finance concepts", "Accounting", "Equity & enterprise value", "Comps & precedents", "DCF", "M&A", "LBO"]


def st(say, show=None, focus=None, set=None, fill=None):
    """A narration step. focus defaults to show."""
    step = {"say": say}
    if show:
        step["show"] = show
    if focus is None:
        focus = show
    if focus:
        step["focus"] = focus
    if set:
        step["set"] = set
    if fill is not None:
        step["fill"] = fill
    return step


def ch(name, scene, *steps):
    return {"chapter": name, "scene": scene, "steps": list(steps)}


def _opt(d, **kw):
    d.update({k: v for k, v in kw.items() if v})
    return d


def title(kicker, heading, sub="", tags=(), icon=None):
    return _opt({"type": "title", "kicker": kicker, "heading": heading}, sub=sub, tags=list(tags), icon=icon)


def points(heading, items, icon=None):
    """items: [(id, text, sub)]; icon: 'check' or 'cross' (else numbered)."""
    return _opt({"type": "points", "heading": heading, "items": [list(i) for i in items]}, icon=icon)


def statements(income, cashflow, balance, check="chk"):
    """Each: [(id, label, start value)]. Show/set rows by id; the check line by 'chk'."""
    block = lambda name, rows: {"name": name, "rows": [list(r) for r in rows]}
    return {"type": "statements", "blocks": [block("Income statement", income), block("Cash flow statement", cashflow),
                                             block("Balance sheet: what changed", balance)], "check": check}


def node(i, icon, label, sub="", style=None):
    return _opt({"node": i, "icon": icon, "label": label}, sub=sub, style=style)


def arrow(i, label, direction=None):
    return _opt({"arrow": i, "label": label}, dir=direction)


def flow(heading, *items):
    return _opt({"type": "flow", "items": list(items)}, heading=heading)


def table(heading, head, rows, lines=()):
    """rows: [(id, [cell, ...])]; lines: [(id, text)] notes under the table."""
    return _opt({"type": "table", "heading": heading, "rows": [{"id": i, "cells": c} for i, c in rows]},
                head=list(head) if head else None, lines=[{"id": i, "text": t} for i, t in lines])


def bars(heading, items, maximum=None, note=None):
    """items: [(id, label, value, text[, style])]; note: (id, text)."""
    out = [_opt({"id": i[0], "label": i[1], "value": i[2], "text": i[3]}, style=i[4] if len(i) > 4 else None) for i in items]
    return _opt({"type": "bars", "heading": heading, "bars": out}, max=maximum,
                note={"id": note[0], "text": note[1]} if note else None)


def compare(heading, cards, lines=()):
    """cards: [(id, title, big, sub)]."""
    return _opt({"type": "compare", "heading": heading, "cards": [dict(zip(("id", "title", "big", "sub"), c)) for c in cards]},
                lines=[{"id": i, "text": t} for i, t in lines])


def stairs(heading, steps, links=(), lines=()):
    """steps: [(id, label, value)]; links: [(id, label)] between steps."""
    return _opt({"type": "stairs", "heading": heading, "steps": [dict(zip(("id", "label", "value"), s)) for s in steps]},
                links=[{"id": i, "label": t} for i, t in links], lines=[{"id": i, "text": t} for i, t in lines])


def cells(heading, labels, counters):
    """counters: [(id, label, value)]; steps use fill=n."""
    return {"type": "cells", "heading": heading, "cells": list(labels), "counters": [dict(zip(("id", "label", "value"), c)) for c in counters]}


def formula(heading, lines):
    """lines: [(id, text[, 'big'|'muted'])]."""
    out = [dict({"id": l[0], "text": l[1]}, **({l[2]: True} if len(l) > 2 else {})) for l in lines]
    return {"type": "formula", "heading": heading, "lines": out}


# ---- written lesson ----
def full(*body): return {"h": "The full answer", "body": list(body)}
def big(*body): return {"h": "The big picture", "body": list(body)}
def terms(*pairs): return {"h": "Every term, defined", "terms": [list(p) for p in pairs]}
def how(*body): return {"h": "How and why it works, step by step", "body": list(body)}
def example(*body): return {"h": "Worked example with numbers", "body": list(body)}
def mistakes(*body): return {"h": "Common mistakes", "body": list(body)}
def say_it(*body): return {"h": "How to say it in an interview", "body": list(body)}
def followups(*pairs): return {"h": "Follow-up questions", "qa": [list(p) for p in pairs]}
def deeper(title_, *body): return {"title": title_, "body": list(body)}


def _order(entry):
    m = re.match(r"ib-(\w+)-(\d+)", entry["id"])
    return (TOPICS.index(entry["topic"]), int(m.group(2)) if m else 0)


def save(lesson_id, name, topic, level, question, video, lesson, simpler, levels, checks):
    assert topic in TOPICS, topic
    assert len(levels) == 3
    data = {"id": lesson_id, "title": name, "question": question, "video": video, "lesson": lesson,
            "simpler": list(simpler), "deeper": list(levels), "checks": [list(c) for c in checks]}
    (ROOT / "content" / "ib" / f"{lesson_id}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
    path = ROOT / "content" / "ib" / "index.json"
    entries = [e for e in json.loads(path.read_text())["lessons"] if e["id"] != lesson_id]
    old = next((e for e in json.loads(path.read_text())["lessons"] if e["id"] == lesson_id), {})
    entries.append(_opt({"id": lesson_id, "file": f"{lesson_id}.json", "title": name, "topic": topic, "level": level},
                        audio=old.get("audio")))
    entries.sort(key=_order)
    body = ",\n".join("    " + json.dumps(e, ensure_ascii=False) for e in entries)
    path.write_text('{\n  "lessons": [\n' + body + "\n  ]\n}\n")
    print("saved", lesson_id)
