import csv, gzip, json, math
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

METHODS = []
for w in (2, 3, 5, 7, 10, 14, 20, 30, 50, 75, 100, 150, 200, 300, 500, 1000, 0):
    tag = str(w) if w else "total"
    METHODS.extend([(f"frio_{tag}", "cold", w, 0), (f"caliente_{tag}", "hot", w, 0)])
for decay in (0.50, 0.70, 0.80, 0.90, 0.95, 0.98):
    METHODS.extend([(f"ponderado_frio_{decay}", "weighted_cold", 0, decay),
                    (f"ponderado_caliente_{decay}", "weighted_hot", 0, decay)])
METHODS.append(("mas_atrasados", "overdue", 0, 0))

def choose(history, pos, mode, window, decay):
    data = history[-window:] if window else history
    if mode in ("cold", "hot"):
        freq = Counter(int(x["result"][pos]) for x in data)
        if mode == "cold":
            return sorted(range(10), key=lambda d: (freq[d], d))[:5]
        return sorted(range(10), key=lambda d: (-freq[d], d))[:5]
    if mode == "overdue":
        age = {}
        for distance, item in enumerate(reversed(history)):
            digit = int(item["result"][pos])
            if digit not in age:
                age[digit] = distance
                if len(age) == 10:
                    break
        return sorted(range(10), key=lambda d: (-age.get(d, len(history)), d))[:5]
    scores = [0.0] * 10
    for distance, item in enumerate(reversed(history)):
        scores[int(item["result"][pos])] += decay ** distance
    if mode == "weighted_cold":
        return sorted(range(10), key=lambda d: (scores[d], d))[:5]
    return sorted(range(10), key=lambda d: (-scores[d], d))[:5]

def evaluate(target_code):
    source_code = "N" if target_code == "D" else "D"
    targets, source = by_draw[target_code], by_draw[source_code]
    source_before, source_idx = [], 0
    results = {name: {"n": 0, "decena": {"hit":0,"fail":0}, "terminal": {"hit":0,"fail":0},
                      "early": {"decena":{"hit":0,"fail":0},"terminal":{"hit":0,"fail":0},"n":0},
                      "late": {"decena":{"hit":0,"fail":0},"terminal":{"hit":0,"fail":0},"n":0}}
               for name,_,_,_ in METHODS}
    split_at = int(len(targets) * 0.70)
    for target_idx, target in enumerate(targets):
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
        period = "early" if target_idx < split_at else "late"
        for pos, key in ((1, "decena"), (2, "terminal")):
            actual = int(target["result"][pos])
            for name, mode, window, decay in METHODS:
                picked = choose(source_before, pos, mode, window, decay)
                item = results[name]
                item[key]["hit" if actual in picked else "fail"] += 1
                item[period][key]["hit" if actual in picked else "fail"] += 1
        for name,_,_,_ in METHODS:
            results[name]["n"] += 1
            results[name][period]["n"] += 1
    for item in results.values():
        for period in ("all", "early", "late"):
            block = item if period == "all" else item[period]
            n = item["n"] if period == "all" else block["n"]
            for key in ("decena", "terminal"):
                h, f = block[key]["hit"], block[key]["fail"]
                block[key]["hit_pct"] = round(100*h/n, 3) if n else 0
                block[key]["fail_pct"] = round(100*f/n, 3) if n else 0
    return results

day, night = evaluate("D"), evaluate("N")
combined = {}
for name,_,_,_ in METHODS:
    n = day[name]["n"] + night[name]["n"]
    combined[name] = {"n": n}
    for period in ("all", "early", "late"):
        d = day[name] if period == "all" else day[name][period]
        nn = night[name] if period == "all" else night[name][period]
        pn = n if period == "all" else d["n"] + nn["n"]
        combined[name][period] = {"n":pn}
        for key in ("decena", "terminal"):
            h = d[key]["hit"] + nn[key]["hit"]
            f = d[key]["fail"] + nn[key]["fail"]
            combined[name][period][key] = {"hit":h, "fail":f,
                "hit_pct":round(100*h/pn,3), "fail_pct":round(100*f/pn,3)}
print(json.dumps({"history_records":len(rows),"day":day,"night":night,"combined":combined},ensure_ascii=False,separators=(",",":")))
# Expanded walk-forward comparison: frequency windows and recency-weighted digit scores.
