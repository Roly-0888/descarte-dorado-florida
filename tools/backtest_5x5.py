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
    return sorted(range(10), key=lambda d: (-freq[d], d))[:count]

def evaluate(target_code):
    source_code = "N" if target_code == "D" else "D"
    targets = by_draw[target_code]
    source = by_draw[source_code]
    source_before = []
    source_idx = 0
    out = {3: {"n": 0, "decena": 0, "terminal": 0, "pair": 0},
           5: {"n": 0, "decena": 0, "terminal": 0, "pair": 0}}
    for target in targets:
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
        if target_code == "D":
            d_hist, t_hist = source_before, source_before[-5:]
        else:
            d_hist, t_hist = source_before[-100:], source_before
        actual_d, actual_t = int(target["result"][1]), int(target["result"][2])
        actual_pair = target["result"][1:3]
        for k in (3, 5):
            ds = choose_survivors(d_hist, 1, k)
            ts = choose_survivors(t_hist, 2, k)
            pairs = {str(d) + str(t) for d in ds for t in ts}
            v = out[k]
            v["n"] += 1
            v["decena"] += int(actual_d in ds)
            v["terminal"] += int(actual_t in ts)
            v["pair"] += int(actual_pair in pairs)
    return out

summary = {"history_records": len(rows), "day": evaluate("D"), "night": evaluate("N")}
summary["combined"] = {}
for k in (3, 5):
    summary["combined"][k] = {
        key: summary["day"][k][key] + summary["night"][k][key]
        for key in ("n", "decena", "terminal", "pair")
    }

def pct(h, n):
    return round(100 * h / n, 3) if n else None

for section in ("day", "night", "combined"):
    for k in (3, 5):
        d = summary[section][k]
        d["decena_pct"] = pct(d["decena"], d["n"])
        d["terminal_pct"] = pct(d["terminal"], d["n"])
        d["pair_pct"] = pct(d["pair"], d["n"])

print(json.dumps(summary, ensure_ascii=False, indent=2))
