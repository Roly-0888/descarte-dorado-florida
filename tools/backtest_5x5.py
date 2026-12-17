import csv, gzip, json
from collections import Counter, defaultdict

with gzip.open("www/history-data.csv.gz", "rt", encoding="utf-8") as f:
    rows = []
    for row in csv.reader(f):
        if len(row) != 3:
            continue
        date, draw, result = row
        if draw in ("D", "N") and len(result) == 3 and result.isdigit():
            rows.append({"date": date, "draw": draw, "result": result})
rows.sort(key=lambda x: (x["date"], 0 if x["draw"] == "D" else 1))

by_draw = {"D": [], "N": []}
for r in rows:
    by_draw[r["draw"]].append(r)

def choose_survivors(history, pos, count):
    freq = Counter(int(x["result"][pos]) for x in history)
    # Match app's tie-break: descending frequency, then ascending digit.
    return sorted(range(10), key=lambda d: (-freq[d], d))[:count]

def evaluate(target_code):
    source_code = "N" if target_code == "D" else "D"
    targets = by_draw[target_code]
    source = by_draw[source_code]
    source_before = []
    source_idx = 0
    out = {3: {"n": 0, "decena": 0, "terminal": 0, "pair": 0},
           5: {"n": 0, "decena": 0, "terminal": 0, "pair": 0}}
    by_window = defaultdict(lambda: {3: {"n": 0, "decena": 0, "terminal": 0, "pair": 0},
                                      5: {"n": 0, "decena": 0, "terminal": 0, "pair": 0}})
    for target in targets:
        # Only source draws completed before this target draw.
        while source_idx < len(source):
            s = source[source_idx]
            earlier = (s["date"] < target["date"] or
                       (s["date"] == target["date"] and target_code == "N" and source_code == "D"))
            if not earlier:
                break
            source_before.append(s)
            source_idx += 1
        if len(source_before) < 100:
            continue

        # Exact production windows from app.js:
        # target daytime: all source history for decades, last 5 for terminals.
        # target nighttime: last 100 source results for decades, all for terminals.
        if target_code == "D":
            d_hist = source_before
            t_hist = source_before[-5:]
        else:
            d_hist = source_before[-100:]
            t_hist = source_before

        actual_d = int(target["result"][1])
        actual_t = int(target["result"][2])
        actual_pair = target["result"][1:3]
        window = "últimos_100" if len(source_before) >= 100 else "menos_100"

        for k in (3, 5):
            ds = choose_survivors(d_hist, 1, k)
            ts = choose_survivors(t_hist, 2, k)
            pair_set = {str(d) + str(t) for d in ds for t in ts}
            vals = out[k]
            vals["n"] += 1
            vals["decena"] += actual_d in ds
            vals["terminal"] += actual_t in ts
            vals["pair"] += actual_pair in pair_set
            w = by_window[window][k]
            w["n"] += 1
            w["decena"] += actual_d in ds
            w["terminal"] += actual_t in ts
            w["pair"] += actual_pair in pair_set
    return out, by_window

summary = {"history_records": len(rows), "day": {}, "night": {}, "combined": {}}
all_counts = {3: Counter(), 5: Counter()}
for code, name in (("D", "day"), ("N", "night")):
    res, _ = evaluate(code)
    summary[name] = res
    for k in (3, 5):
        all_counts[k].update(res[k])
for k in (3, 5):
    summary["combined"][k] = dict(all_counts[k])

def pct(h, n):
    return round(100 * h / n, 3) if n else None

for section in ("day", "night", "combined"):
    for k in ("3", "5"):
        d = summary[section][int(k)] if section != "combined" else summary[section][int(k)]
        d["decena_pct"] = pct(d["decena"], d["n"])
        d["terminal_pct"] = pct(d["terminal"], d["n"])
        d["pair_pct"] = pct(d["pair"], d["n"])

print(json.dumps(summary, ensure_ascii=False, indent=2))
