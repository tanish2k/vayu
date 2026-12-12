"""New melodies withheld from the original slur and release solver."""
from challenge import trials
import json,sys
import numpy as np
from pathlib import Path
run=int(sys.argv[1]) if len(sys.argv)>1 else 768438
count=int(sys.argv[2]) if len(sys.argv)>2 else 202
rows=trials(run,count)
a=np.array(rows)
assert np.isfinite(a).all() and a[:,10].min()>0
stats=dict(seed=run,gestures=len(rows),per_phase={})
for i,name in [(7,'early'),(8,'settled')]:
    e=abs(a[:,i])
    stats['per_phase'][name]=dict(median_cents=np.median(e),p95_cents=np.percentile(e,95),
       p99_cents=np.percentile(e,99),over35=int(sum(e>35)),over80=int(sum(e>80)))
    assert np.mean(e>35)<(.027 if i==7 else .004)
    assert np.median(e)<6
print(stats)
Path('build/live-accuracy.json').write_text(json.dumps(stats,indent=2)+'\n')
