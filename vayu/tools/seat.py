"""Search for one mechanical setting of four slides, keeping all attacks fixed."""
from pathlib import Path
import numpy as np
import json
from scipy.optimize import least_squares
root=Path(__file__).resolve().parents[2]/'build/vayu'
def read(name):return json.loads((root/(name+'.json')).read_text())['rows']
def sensitivity(rows):
    base=[];J=[];events=[]
    for note in range(52,83):
      for lev in range(3):
        hits=[q for q in rows if q['note']==note and q['level']==lev]
        if min(t['voiced'] for t in hits)<.7:raise ValueError((note,lev))
        values={sum(t['delta']):t['cents'] for t in hits}
        c=values[0];mask=np.array(hits[0]['mask'])
        m=(values[2.4]-c)/2.4
        # Equal split is a first order estimate only. Re-test each
        # candidate in the nonlinear acoustic model before adoption.
        b=(values.get(6.,c)-c)/2.
        base.append(c);events.append((note,lev))
        J.append(np.r_[m,b/max(1,mask.sum())*mask])
    return np.array(base),np.array(J),events

def stats(values):
    u=np.abs(values)
    return np.round([np.mean(values),np.median(u),np.mean(u),np.sqrt(values@values/len(u)),np.percentile(u,95),np.max(u)],3)
def solve(rows):
    v,B,events=sensitivity(rows)
    estimates={}
    print('median sensitivity to mm',np.round([np.median(x[x!=0]) for x in B.T],3))
    print('No change',stats(v))
    for mode in ['linear','soft_l1','cauchy']:
        x=least_squares(lambda u:np.r_[v+B@u,.71*u],np.zeros(4),bounds=(-4,4),loss=mode,f_scale=2.).x
        estimates[mode]=x
        print(mode,x.round(2),stats(v+B@x))
    dc=np.array([1.799,-.765,-1.338,-.573])
    print('Restore DC transit',stats(v+B@dc))
    y=np.round(estimates['soft_l1'],1)
    return y
if __name__=='__main__':
    import sys
    a=solve(read('slide'))
    for name in sys.argv[1:]:
        rows=read(name)
        x=np.array([r['cents'] for r in rows])
        print(name,rows[0]['delta'],stats(x))
    print('TRIM='+json.dumps(a.tolist(),separators=(',',':')))
