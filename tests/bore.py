"""Check resonance shifts across valves, a separate experimental trumpet and leadpipe shapes."""
from omega import *
import argparse
path=Path('docs/results/bore.json')
holdouts=[3,5,6,7]
def analyse(t,p,abcMeasured,cFit):
    first=par([{**brass,'fieldModel':1.,**dp.pistons(j)} for j in range(8)])
    full=par([{**p,**dp.pistons(j)} for j in range(8)])
    def issues(result):
        e=dp.error(result[:,0],t)
        def report(d):
            return dict(rms_cents=round(float(np.mean(d*d)**.5),3),maximum_cents=round(float(abs(d).max()),3))
        return dict(singles=report(e[[1,2,4],1:8]),combinations=report(e[holdouts,1:8]),
            all_peaks=report(e[holdouts]),frequencies_Hz=result[:,0,:].round(3).tolist())
    sims=par([{**cFit,**q} for q in abc])
    x=sims[:,:,1:]
    err=cents(x[:,0]/abcMeasured[:,0])
    shift=err-err[2,:]
    stats={}
    for j,key in enumerate('ABC'):
        stats[key]=dict(rms_Hz=float(np.mean((x[j,0]-abcMeasured[j,0])**2)**.5),
            rms_cents=float(np.mean(err[j]**2)**.5),rms_shift_cents=float(np.mean(shift[j]**2)**.5),
            rms_dB=float(np.mean((20*np.log10(x[j,1]/abcMeasured[j,1]))**2)**.5))
    return dict(sweep=t.round(3).tolist(),bach_input=p,classic=issues(first),fitted=issues(full),
        leadpipe_c_input=cFit,tour_measurements=abcMeasured.round(4).tolist(),
        predicted_ABC=x.round(4).tolist(),leadpipes=stats)
def main(args):
    if args.import_figures:
        a=tour();t=dp.reference()[:,0]
        p=restore('omega');cFit=restore('r3')
    else:
        d=json.loads(path.read_text())
        t=np.array(d['sweep']);a=np.array(d['tour_measurements'])
        p=d['bach_input'];cFit=d['leadpipe_c_input']
    d=analyse(t,p,a,cFit)
    print('Shift predictions, combinations in cents')
    for k in ['classic','fitted']:print(k,d[k]['combinations'])
    for k,v in d['leadpipes'].items():print(k,{a:round(x,2) for a,x in v.items()})
    assert d['fitted']['combinations']['rms_cents']<3.1
    assert d['leadpipes']['C']['rms_dB']<1.25
    for k in ['A','B']:assert d['leadpipes'][k]['rms_shift_cents']<13.
    if args.import_figures:path.write_text(json.dumps(d,indent=2)+'\n')
if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--import-figures',action='store_true')
    main(ap.parse_args())
