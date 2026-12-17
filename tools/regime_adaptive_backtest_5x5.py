#!/usr/bin/env python3
"""Walk-forward regime/adaptive-window research. Research only; no production files."""
import csv, gzip, json
from collections import Counter
import numpy as np

with gzip.open("www/history-data.csv.gz", "rt", encoding="utf-8") as f:
    rows = []
    for row in csv.reader(f):
        if len(row) == 3:
            date, draw, result = row
            if draw in ("D", "N") and len(result) == 3 and result.isdigit():
                rows.append((date, draw, result))
rows.sort(key=lambda x: (x[0], 0 if x[1] == "D" else 1))

WINDOWS = (20, 40, 80, 160, 320, 640)
META = 250
WARMUP = 700

def top5(vals, window, decay=None):
    h = vals[-window:]
    scores = [0.0] * 10
    if decay is None:
        for v in h: scores[v] += 1.0
    else:
        for age, v in enumerate(reversed(h)):
            scores[v] += decay ** age
    return sorted(range(10), key=lambda d: (-scores[d], d))[:5]

def evaluate(stream, pos):
    vals = [int(r[2][pos]) for r in stream]
    start = max(WARMUP, int(len(vals) * 0.70))
    end = len(vals)
    hits = Counter()
    n = 0
    # Candidate predictions for each historical point are based strictly on earlier observations.
    for i in range(start, end):
        actual = vals[i]
        available = min(META, i - max(WINDOWS))
        if available < 100: continue
        # Score each window on the immediately preceding meta-period, using
        # only data that preceded each historical target.
        scores = {w: 0 for w in WINDOWS}
        for j in range(i - available, i):
            for w in WINDOWS:
                pred = top5(vals[:j], w)
                scores[w] += int(actual if False else vals[j] in pred)
        chosen = max(WINDOWS, key=lambda w: (scores[w], -w))
        methods = {f"fixed_{w}": top5(vals[:i], w) for w in WINDOWS}
        methods["adaptive_window"] = top5(vals[:i], chosen)
        methods["ewma_0.97"] = top5(vals[:i], 640, 0.97)
        methods["ewma_0.99"] = top5(vals[:i], 640, 0.99)
        for name, keep in methods.items():
            hits[name] += int(actual in keep)
        n += 1
    return {k: {"hits": v, "misses": n-v, "n": n, "hit_pct": round(100*v/n, 3) if n else 0.0} for k,v in hits.items()}

out = {"records": len(rows), "method": "strict chronological final 30% evaluation; at each target, adaptive window chosen by its hit rate over up to 250 immediately prior walk-forward predictions; no future observations used", "results": {}}
for draw in ("D", "N"):
    stream = [r for r in rows if r[1] == draw]
    out["results"][draw] = {}
    for pos, label in ((1, "decena"), (2, "terminal")):
        out["results"][draw][label] = evaluate(stream, pos)
print(json.dumps(out, separators=(",", ":")))
