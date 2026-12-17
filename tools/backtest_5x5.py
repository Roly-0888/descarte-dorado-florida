#!/usr/bin/env python3
"""Exploratory walk-forward tests for choosing 5 KEEP digits (not 5 discard digits).
The production app is not touched. All predictions use only records before the target draw.
"""
import csv, gzip, json, math
from collections import Counter, defaultdict

with gzip.open("www/history-data.csv.gz", "rt", encoding="utf-8") as f:
    rows=[]
    for row in csv.reader(f):
        if len(row)==3:
            date, draw, result=row
            if draw in ("D","N") and len(result)==3 and result.isdigit():
                rows.append({"date":date,"draw":draw,"result":result})
rows.sort(key=lambda x:(x["date"],0 if x["draw"]=="D" else 1))
streams={"D":[],"N":[]}
for r in rows: streams[r["draw"]].append(r)

WINDOWS=(5,10,20,30,50,75,100,150,200,300,500,750,1000)
DECAYS=(0.5,0.7,0.8,0.9,0.95,0.98)
METHODS=[]
for w in WINDOWS:
    METHODS += [(f"freq_cold_{w}","freq_cold",w,0),(f"freq_hot_{w}","freq_hot",w,0)]
for d in DECAYS:
    METHODS += [(f"ewma_{d}","ewma",0,d)]
METHODS += [("overdue","overdue",0,0),("markov_same_draw","markov",0,0),
            ("markov_opposite_draw","opposite",0,0),("context_pair","pair",0,0),
            ("ensemble_rank","ensemble",0,0)]

def top5(scores, reverse=True):
    # Deterministic tie break; the selected digits are the five KEPT digits.
    return sorted(range(10),key=lambda x:(-scores[x] if reverse else scores[x],x))[:5]

def freq_scores(hist,pos,w):
    h=hist[-w:] if w else hist
    c=Counter(int(x["result"][pos]) for x in h)
    return [c[i] for i in range(10)]

def ewma_scores(hist,pos,decay):
    s=[0.0]*10
    for age,x in enumerate(reversed(hist)):
        s[int(x["result"][pos])] += decay**age
    return s

def overdue_scores(hist,pos):
    ages=[len(hist)+1]*10
    for age,x in enumerate(reversed(hist)):
        d=int(x["result"][pos])
        if ages[d]==len(hist)+1: ages[d]=age
    # Larger score means longer absent; test both overdue and recently-seen direction.
    return ages

def conditional_scores(hist,pos,context_digit,alpha=2.0):
    # P(next digit | most recent context digit), smoothed toward uniform.
    counts=Counter()
    total=0
    for i in range(1,len(hist)):
        if int(hist[i-1]["result"][pos])==context_digit:
            counts[int(hist[i]["result"][pos])]+=1
            total+=1
    return [(counts[d]+alpha/10)/(total+alpha) for d in range(10)]

def score_method(name, mode, w, decay, own_hist, all_before, opposite_hist, pos):
    if mode=="freq_cold": return freq_scores(own_hist,pos,w)
    if mode=="freq_hot": return freq_scores(own_hist,pos,w)
    if mode=="ewma": return ewma_scores(own_hist,pos,decay)
    if mode=="overdue": return overdue_scores(own_hist,pos)
    if mode=="markov":
        if len(own_hist)<2: return [0]*10
        return conditional_scores(own_hist,pos,int(own_hist[-1]["result"][pos]))
    if mode=="opposite":
        if not opposite_hist: return [0]*10
        return conditional_scores(opposite_hist,pos,int(opposite_hist[-1]["result"][pos]))
    if mode=="pair":
        if not own_hist or not opposite_hist: return [0]*10
        # condition on last same-draw digit AND latest opposite-draw digit
        a=int(own_hist[-1]["result"][pos]); b=int(opposite_hist[-1]["result"][pos])
        counts=Counter(); total=0
        for i in range(1,len(own_hist)):
            if int(own_hist[i-1]["result"][pos])==a and int(own_hist[i]["result"][pos])==b:
                counts[int(own_hist[i]["result"][pos])]+=1; total+=1
        return [(counts[d]+2/10)/(total+2) for d in range(10)]
    if mode=="ensemble":
        vectors=[freq_scores(own_hist,pos,w) for w in (20,50,100,300,500)]
        vectors += [ewma_scores(own_hist,pos,d) for d in (0.8,0.9,0.95)]
        ranks=[[sorted(range(10),key=lambda d:(-v[d],d)).index(d) for d in range(10)] for v in vectors]
        return [-sum(r[d] for r in ranks)/len(ranks) for d in range(10)]
    return [0]*10

def evaluate(draw):
    own=streams[draw]; opp=streams["N" if draw=="D" else "D"]
    opp_idx=0; opp_before=[]; own_before=[]
    names=[m[0] for m in METHODS]
    out={n:{"n":0,"hit":0,"fail":0,"early_hit":0,"early_n":0,"late_hit":0,"late_n":0} for n in names}
    split=int(len(own)*0.70)
    for ti,target in enumerate(own):
        while opp_idx<len(opp):
            x=opp[opp_idx]
            prior=(x["date"]<target["date"] or (x["date"]==target["date"] and draw=="N"))
            if not prior: break
            opp_before.append(x); opp_idx+=1
        if len(own_before)<100:
            own_before.append(target); continue
        actual_pos=(1,2)
        for pos in actual_pos:
            actual=int(target["result"][pos])
            for name,mode,w,decay in METHODS:
                scores=score_method(name,mode,w,decay,own_before,rows,opp_before,pos)
                if mode=="freq_cold":
                    keep=top5(scores,True) # choose most frequent as KEEP; inverse is tested via hot variant below
                elif mode=="freq_hot":
                    keep=top5(scores,False) # choose least frequent as KEEP
                elif mode=="overdue":
                    keep=top5(scores,True)
                else:
                    keep=top5(scores,True)
                # Count per digit-position trial; n is one target draw per digit position.
                item=out[name]; item["n"]+=1
                hit=actual in keep
                item["hit" if hit else "fail"]+=1
                period="early" if ti<split else "late"
                item[period+"_n"]+=1
                if hit: item[period+"_hit"]+=1
        own_before.append(target)
    for v in out.values():
        n=v["n"]
        v["hit_pct"]=round(100*v["hit"]/n,3) if n else 0
        v["fail_pct"]=round(100*v["fail"]/n,3) if n else 0
        for p in ("early","late"):
            v[p+"_pct"]=round(100*v[p+"_hit"]/v[p+"_n"],3) if v[p+"_n"] else 0
    return out

day=evaluate("D"); night=evaluate("N")
combined={}
for name,_,_,_ in METHODS:
    a,b=day[name],night[name]; n=a["n"]+b["n"]
    h=a["hit"]+b["hit"]; f=a["fail"]+b["fail"]
    combined[name]={"n":n,"hit":h,"fail":f,"hit_pct":round(100*h/n,3),"fail_pct":round(100*f/n,3),
      "early_n":a["early_n"]+b["early_n"],"early_hit_pct":round(100*(a["early_hit"]+b["early_hit"])/(a["early_n"]+b["early_n"]),3),
      "late_n":a["late_n"]+b["late_n"],"late_hit_pct":round(100*(a["late_hit"]+b["late_hit"])/(a["late_n"]+b["late_n"]),3)}
print(json.dumps({"history_records":len(rows),"definition":"hit means actual digit is in the five KEPT digits","day":day,"night":night,"combined":combined},separators=(",",":")))
