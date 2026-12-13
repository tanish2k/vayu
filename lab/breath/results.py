"""Small, reproducible summary with one row per pitch, condition and seed.

All absolute errors compare like concert pitches. Cohort medians are useful
for population scale, but a median of errors is different from an error of
medians. The listening room shows the paired quantity.
"""
from statistics import median
import json
from bench import ROOT, SEEDS


def summary():
    raw = json.loads((ROOT/'results.json').read_text())
    table = {(x['group'], x['note']): x for x in raw}
    if len(table) != 300:
        raise ValueError('Missing or duplicate measurements')
    keys = ['attack','release','slowPitch','slowLevel','slowColour','midPitch','midLevel','centroid']
    result = {'seeds': list(SEEDS), 'median': {}, 'paired': {}, 'muted': {}}
    for group in ('real-iowa', 'real-sol', 'before', 'after'):
        cohort = [x for x in raw if x['group'].startswith(group)]
        result['median'][group] = dict(n=len(cohort),
            **{key:round(median(x[key] for x in cohort), 4) for key in keys})
    for name in ('iowa', 'sol', 'straight', 'harmon'):
        human = [x for x in raw if x['group']=='real-'+name]
        if name in ('iowa', 'sol'):
            result['paired'][name] = {'notes':len(human)}
            for version in ('before', 'after'):
                pairs = [(x, table[f'{version}-{seed}',x['note']]) for x in human for seed in SEEDS]
                result['paired'][name][version] = {
                    k:round(median(abs(a[k]-b[k]) for a,b in pairs),4) for k in keys}
        else:
            result['muted'][name] = dict(notes=len(human), **{
                k:round(median(abs(x[k]-table[name,x['note']][k]) for x in human),4)
                for k in ['cents','centroid','h2','h3','slowLevel']})
    return result


if __name__=='__main__':
    path = ROOT/'summary.json'
    path.write_text(json.dumps(summary(),indent=2)+'\n')
    print('Saved',path)
