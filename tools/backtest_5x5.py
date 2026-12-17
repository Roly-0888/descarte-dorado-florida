import csv, gzip, json
from collections import Counter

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

METHODS = [
    ("frio_5", "cold", 5), ("caliente_5", "hot", 5),
    ("frio_10", "cold", 10), ("caliente_10", "hot", 10),
    ("frio_20", "cold", 20), ("caliente_20", "hot", 20),
    ("frio_50", "cold", 50), ("caliente_50", "hot", 50),
    ("frio_100", "cold", 100), ("caliente_100", "hot", 100),
    ("frio_total", "cold", 0), ("caliente_total", "hot", 0),
    ("atrasados", "overdue", 0),
]

def choose(history, pos, mode, window):
    data = history[-window:] if window else history
    freq = Counter(int(x["result"][pos]) for x in data)
    if mode == "cold":
        return sorted(range(10), key=lambda d: (freq[d], d))[:5]
    if mode == "hot":
        return sorted(range(10), key=lambda d: (-freq[d], d))[:5]
    # Reverse scan stops once every digit has been seen; equivalent ranking, much faster.
    age = {}
    for distance, item in enumerate(reversed(history)):
        digit = int(item["result"][pos])
        if digit not in age:
            age[digit] = distance
            if len(age) == 10:
                break
    return sorted(range(10), key=lambda d: (-age.get(d, len(history)), d))[:5]

def evaluate(target_code):
    source_code = "N" if target_code == "D" else "D"
    targets, source = by_draw[target_code], by_draw[source_code]
    source_before, source_idx = [], 0
    results = {name: {"n": 0, "hit": 0, "fail": 0} for name,_,_ in METHODS}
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
        for pos, key in ((1, "decena"), (2, "terminal")):
            actual = int(target["result"][pos])
            for name, mode, window in METHODS:
                picked = choose(source_before, pos, mode, window)
                bucket = results[name].setdefault(key, {"hit":0,"fail":0})
                bucket["hit" if actual in picked else "fail"] += 1
        for name,_,_ in METHODS:
            results[name]["n"] += 1
    for item in results.values():
        for key in ("decena","terminal"):
            h = item[key]["hit"]; f = item[key]["fail"]; n = item["n"]
            item[key]["hit_pct"] = round(100*h/n,3)
            item[key]["fail_pct"] = round(100*f/n,3)
    return results

day = evaluate("D")
night = evaluate("N")
combined = {}
for name,_,_ in METHODS:
    n = day[name]["n"] + night[name]["n"]
    combined[name] = {"n":n}
    for key in ("decena","terminal"):
        h = day[name][key]["hit"] + night[name][key]["hit"]
        f = day[name][key]["fail"] + night[name][key]["fail"]
        combined[name][key] = {"hit":h,"fail":f,
            "hit_pct":round(100*h/n,3),"fail_pct":round(100*f/n,3)}
print(json.dumps({"history_records":len(rows),"day":day,"night":night,"combined":combined},ensure_ascii=False,indent=2))

# Trigger a fresh reproducible backtest of the five-digit discard methods.
