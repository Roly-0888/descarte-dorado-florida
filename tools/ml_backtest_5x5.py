#!/usr/bin/env python3
"""Locked chronological holdout for 5-KEEP digit prediction; research only."""
import csv, gzip, json
from collections import Counter
import numpy as np
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

with gzip.open("www/history-data.csv.gz", "rt", encoding="utf-8") as f:
    rows = []
    for row in csv.reader(f):
        if len(row) == 3:
            date, draw, result = row
            if draw in ("D", "N") and len(result) == 3 and result.isdigit():
                rows.append((date, draw, result))
rows.sort(key=lambda x: (x[0], 0 if x[1] == "D" else 1))

def features(hist, pos):
    vals = [int(r[2][pos]) for r in hist]
    x = []
    for lag in (1, 2, 3, 5, 10):
        v = vals[-lag]
        x.extend([1.0 if d == v else 0.0 for d in range(10)])
    for w in (10, 30, 100, 300):
        c = Counter(vals[-w:])
        den = float(min(w, len(vals)))
        x.extend([c[d] / den for d in range(10)])
    for d in range(10):
        age = next((i for i, v in enumerate(reversed(vals)) if v == d), len(vals))
        x.append(min(age, 500) / 500.0)
    last = vals[-1]
    trans = Counter()
    for a, b in zip(vals[-301:-1], vals[-300:]):
        if a == last:
            trans[b] += 1
    total = sum(trans.values())
    x.extend([(trans[d] + 0.5) / (total + 5.0) for d in range(10)])
    return x

def evaluate(stream, pos):
    samples = []
    for i in range(300, len(stream)):
        samples.append((features(stream[:i], pos), int(stream[i][2][pos])))
    cut = int(len(samples) * 0.70)
    train, test = samples[:cut], samples[cut:]
    Xtr = np.asarray([a for a, _ in train], dtype=float)
    ytr = np.asarray([b for _, b in train], dtype=int)
    Xte = np.asarray([a for a, _ in test], dtype=float)
    yte = np.asarray([b for _, b in test], dtype=int)
    models = {
        "logistic": make_pipeline(StandardScaler(), LogisticRegression(C=0.03, max_iter=500)),
        "extra_trees": ExtraTreesClassifier(n_estimators=350, min_samples_leaf=25, max_features=0.8, n_jobs=-1, random_state=17),
        "random_forest": RandomForestClassifier(n_estimators=350, min_samples_leaf=25, max_features=0.8, n_jobs=-1, random_state=17),
        "hist_gradient": HistGradientBoostingClassifier(max_iter=180, max_leaf_nodes=15, l2_regularization=5.0, learning_rate=0.05, random_state=17)
    }
    result = {}
    for name, model in models.items():
        model.fit(Xtr, ytr)
        prob = model.predict_proba(Xte)
        classes = model.classes_ if hasattr(model, "classes_") else model[-1].classes_
        hits = 0
        for actual, p in zip(yte, prob):
            order = np.argsort(-p)
            keep = [int(classes[j]) for j in order[:5]]
            hits += int(int(actual) in keep)
        n = len(yte)
        result[name] = {"hits": hits, "misses": n-hits, "n": n,
                        "hit_pct": round(100*hits/n, 3) if n else 0}
    return result

streams = {"D": [], "N": []}
for r in rows:
    streams[r[1]].append(r)
out = {"records": len(rows), "design": "First 70% chronological training; final 30% locked holdout; separate model per draw and digit position; hit = actual digit among top-5 kept.", "results": {}}
for draw in ("D", "N"):
    out["results"][draw] = {}
    for pos, label in ((1, "decena"), (2, "terminal")):
        out["results"][draw][label] = evaluate(streams[draw], pos)
print(json.dumps(out, separators=(",", ":")))
