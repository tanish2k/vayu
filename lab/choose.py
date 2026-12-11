"""Rerender operating points under load and select the smoothest viable path."""
from train import *
def rate(note,style,source):
    npz=np.load(f'lab/cache/{source}/{note}-{style}.npz')
    z=npz['params']
    base,span=prior(note,style)
    f=hz_of(note)
    trials=[(.0,1),(-.01,.92),(.01,1.09),(.0,.83),(.0,1.17),(.026,1.),(-.026,1.)]
    # Five entrance paths and a small control perturbation either side.
    zz=np.concatenate([z*np.r_[1+df,p,np.ones(len(ctl)-2)] for df,p in trials])
    o=observe(note,zz,355).reshape(len(trials),len(z),38)
    cents=1200*np.log2(np.maximum(o[:,:,0],.1)/f)
    d=score_batch(note,z,o[0],style,last=True)
    d+=np.abs(cents[0])*.15
    d+=np.minimum(abs(cents[1:3]),200).mean(0)*.065
    d+=np.minimum(abs(cents[3:5]),200).mean(0)*.014
    d+=np.maximum(0,np.minimum(abs(cents[5:7]),200).mean(0)-30)*.032
    d+=np.maximum(0.,np.abs(o[1:3,:,36])-.8).mean(0)*1.62
    d+=np.maximum(0.,o[0,:,5]-52)*.037
    d+=np.maximum(0.,o[1,:,5]-76)*.018
    # Give preference to configurations that can flex up AND down.
    d+=1.3*((cents[5]<3)|(cents[6]>-3))
    d+=.052*np.maximum(0.,db(o[3,:,1]/(o[4,:,1]+1e-9)))
    d+=np.maximum(0.,o[0,:,6]-2.2)*3.6
    # Estimate the local compensating movement for changing air effort.
    slope=np.clip((cents[5]-cents[6])/.052,120,1700)
    corr=np.clip((cents[3]-cents[4])/.34/slope,-.26,.1)
    return z,o[0],d,(z-base)/span,corr,cents
def choose(style,source='grid'):
    with ThreadPoolExecutor(7) as pool:
        opts=list(pool.map(lambda n:rate(n,style,source),range(52,83)))
    # Shortest path through the gesture candidates penalizes sudden changes of anatomy.
    costs=[];paths=[]
    w=np.array([.6,1,.55,.7,.7,1.4,1,1.3,1.4,1.2,1.,1.1,1.2,1.3,.6,.32])
    for i,(z,o,d,norm,corr,cents) in enumerate(opts):
        if i==0:costs.append(d);continue
        diff=norm[:,None,:]-opts[i-1][3][None,:,:]
        x=costs[-1][None,:]+.81*np.average(np.minimum(8,diff**2),axis=-1,weights=w)
        paths.append(x.argmin(1))
        costs.append(x.min(1)+d)
    sel=[costs[-1].argmin()]
    for p in paths[::-1]:sel.append(p[sel[-1]])
    data=[]
    for i,j in enumerate(sel[::-1]):
        z,o,d,norm,corr,cents=opts[i]
        note=i+52
        a=z[j]
        display(note,a,o[j],style)
        data.append({'note':note,'settings':{**{k:round(float(v),6) for k,v in named(a).items()},**fingering(note)},
                    'flex':round(float(corr[j]),5),'err':round(float(cents[0,j]),3),'rms':round(float(o[j,1]),5),'delay':int(o[j,5])})
    return data
if __name__=='__main__':
    for i in list(map(int,sys.argv[1:])) or [1,0,2]:
        Path(f'lab/cache/keymap{i}.json').write_text(json.dumps(choose(i),indent=1))
