"""Pitch settling and speaking tests on previously calibrated valve gestures."""
from robust import *
from pathlib import Path
def measure():
    a=trials()
    z=np.asarray(a)
    report={}
    for k,style in enumerate(['soft','open','bright','all']):
        data=z[z[:,0]==k] if k<3 else z
        e=np.abs(data[:,-2])
        q=np.round(np.percentile(e,[50,90,95,100]),2)
        report[style]={'trials':len(e),'cents':dict(zip(['p50','p90','p95','max'],q)),
            'in_range':int(((e<=25)&(data[:,-1]>=-40)).sum())}
        print(style,report[style])
    Path('build/trumpet.json').write_text(json.dumps(report,indent=2)+'\n')
    Path('build/trumpet-trials.json').write_text(json.dumps(a)+'\n')
    assert len(a)==789
    assert report['all']['in_range']==len(a)
if __name__=='__main__':measure()
