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

def five_least_frequent(history, position):
    freq = Counter(int(x["result"][position]) for x in history)
    return sorted(range(10), key=lambda d: (freq[d], d))[:5]

def evaluate(target_code):
    source_code = "N" if target_code == "D" else "D"
    targets, source = by_draw[target_code], by_draw[source_code]
    source_before, source_idx = [], 0
    out = {"n": 0, "decena_hit": 0, "decena_fail": 0,
           "terminal_hit": 0, "terminal_fail": 0}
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
            d_window, t_window = source_before, source_before[-5:]
        else:
            d_window, t_window = source_before[-100:], source_before
        discarded_d = five_least_frequent(d_window, 1)
        discarded_t = five_least_frequent(t_window, 2)
        actual_d, actual_t = int(target["result"][1]), int(target["result"][2])
        out["n"] += 1
        if actual_d in discarded_d: out["decena_hit"] += 1
        else: out["decena_fail"] += 1
        if actual_t in discarded_t: out["terminal_hit"] += 1
        else: out["terminal_fail"] += 1
    for key in ("decena", "terminal"):
        out[key + "_hit_pct"] = round(100 * out[key + "_hit"] / out["n"], 3)
        out[key + "_fail_pct"] = round(100 * out[key + "_fail"] / out["n"], 3)
    return out

summary = {"history_records": len(rows),
           "day_target": evaluate("D"),
           "night_target": evaluate("N")}
summary["combined"] = {
    "n": summary["day_target"]["n"] + summary["night_target"]["n"],
    "decena_hit": summary["day_target"]["decena_hit"] + summary["night_target"]["decena_hit"],
    "decena_fail": summary["day_target"]["decena_fail"] + summary["night_target"]["decena_fail"],
    "terminal_hit": summary["day_target"]["terminal_hit"] + summary["night_target"]["terminal_hit"],
    "terminal_fail": summary["day_target"]["terminal_fail"] + summary["night_target"]["terminal_fail"]
}
for key in ("decena", "terminal"):
    h, f, n = summary["combined"][key + "_hit"], summary["combined"][key + "_fail"], summary["combined"]["n"]
    summary["combined"][key + "_hit_pct"] = round(100*h/n, 3)
    summary["combined"][key + "_fail_pct"] = round(100*f/n, 3)
print(json.dumps(summary, ensure_ascii=False, indent=2))
