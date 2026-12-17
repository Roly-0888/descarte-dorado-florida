#!/usr/bin/env python3
"""Cross-draw research: does the immediately preceding opposite Florida draw add signal?
Research only. No production app files are changed. Chronological 70/30 holdout.
"""
import csv,gzip,json
from collections import Counter
import numpy as np
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

with gzip.open("www/history-data.csv.gz","rt",encoding="utf-8") as f:
    rows=[]
    for row in csv.reader(f):
        if len(row)==3:
            date,draw,result=row
            if draw in ("D","N") and len(result)==3 and result.isdigit():
                rows.append((date,draw,result))
rows.sort(key=lambda x:(x[0],0 if x[1]=="D" else 1))
streams={d:[r for r in rows if r[1]==d] for d in ("D","N")}

def own_features(hist,pos):
    vals=[int(r[2][pos]) for r in hist]
    z=[]
    for lag in (1,2,3,5,10,20):
        v=vals[-lag]
        z.extend([float(v==d) for d in range(10)])
    for w in (10,30,100,300):
        c=Counter(vals[-w:]); den=float(min(w,len(vals)))
        z.extend([c[d]/den for d in range(10)])
    for d in range(10):
        age=next((j for j,v in enumerate(reversed(vals)) if v==d),len(vals))
        z.append(min(age,500)/500.0)
    last=vals[-1]; trans=Counter()
    for a,b in zip(vals[-301:-1],vals[-300:]):
        if a==last: trans[b]+=1
    total=sum(trans.values())
    z.extend([(trans[d]+0.5)/(total+5.0) for d in range(10)])
    return z

def cross_features(opp,pos):
    vals=[int(r[2][pos]) for r in opp]
    z=[]
    if not vals: vals=[0]
    for lag in (1,2,3,5,10,20):
        v=vals[-lag] if len(vals)>=lag else 0
        z.extend([float(v==d) for d in range(10)])
    for w in (10,30,100,300):
        c=Counter(vals[-w:]); den=float(min(w,len(vals)))
        z.extend([c[d]/den for d in range(10)])
    last=vals[-1]
    for d in range(10):
        age=next((j for j,v in enumerate(reversed(vals)) if v==d),len(vals))
        z.append(min(age,500)/500.0)
    # Pair context: current own last digit + most recent opposite digit.
    return z

def build_samples(draw,pos):
    own=streams[draw]; opp=streams["N" if draw=="D" else "D"]
    samples=[]; oi=0; opp_before=[]
    for i in range(300,len(own)):
        target=own[i]
        while oi<len(opp):
            x=opp[oi]
            prior=(x[0]<target[0] or (x[0]==target[0] and draw=="N"))
            if not prior: break
            opp_before.append(x); oi+=1
        oh=own[:i]
        if not opp_before: continue
        a=own_features(oh,pos)
        b=cross_features(opp_before,pos)
        # Interactions of latest own/opposite context digits, only from prior draws.
        x=int(oh[-1][2][pos]); y=int(opp_before[-1][2][pos])
        pair=[float(x==d and y==e) for d in range(10) for e in range(10)]
        samples.append((a,a+b+pair,int(target[2][pos])))
    return samples

def run(samples):
    cut=int(len(samples)*0.70); train=samples[:cut]; test=samples[cut:]
    X0=np.asarray([s[0] for s in train]); X1=np.asarray([s[1] for s in train])
    y=np.asarray([s[2] for s in train]); T0=np.asarray([s[0] for s in test]); T1=np.asarray([s[1] for s in test]); yt=[s[2] for s in test]
    models={
      "logistic":make_pipeline(StandardScaler(),LogisticRegression(C=0.03,max_iter=500)),
      "extra_trees":ExtraTreesClassifier(n_estimators=350,min_samples_leaf=25,max_features=0.8,n_jobs=-1,random_state=41),
      "random_forest":RandomForestClassifier(n_estimators=350,min_samples_leaf=25,max_features=0.8,n_jobs=-1,random_state=41),
      "hist_gradient":HistGradientBoostingClassifier(max_iter=180,max_leaf_nodes=15,l2_regularization=5.0,learning_rate=0.05,random_state=41)
    }
    out={}
    for name,model in models.items():
        pair={}
        for label,Xtr,Xte in (("own_only",X0,T0),("own_plus_opposite",X1,T1)):
            model.fit(Xtr,y); p=model.predict_proba(Xte)
            classes=model.classes_ if hasattr(model,"classes_") else model[-1].classes_
            hit=sum(int(actual) in [int(classes[j]) for j in np.argsort(-pr)[:5]] for actual,pr in zip(yt,p))
            n=len(yt); pair[label]={"hits":hit,"misses":n-hit,"n":n,"hit_pct":round(100*hit/n,3)}
        pair["uplift_points"]=round(pair["own_plus_opposite"]["hit_pct"]-pair["own_only"]["hit_pct"],3)
        out[name]=pair
    return out

result={"history_records":len(rows),"test":"chronological 70% training / final 30% holdout; each target sees only prior own-draw and opposite-draw history; hit means actual digit in model's top five kept digits","results":{}}
for draw in ("D","N"):
    result["results"][draw]={}
    for pos,label in ((1,"decena"),(2,"terminal")):
        samples=build_samples(draw,pos)
        result["results"][draw][label]=run(samples)
print(json.dumps(result,separators=(",",":")))
