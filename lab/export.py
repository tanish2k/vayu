"""Export low-rate control trajectories. No waveforms are embedded."""
import json
from etudes import *
def sparse(y,epsilon):
    indices=[0,len(y)-1]
    q=[(0,len(y)-1)]
    while q:
        a,b=q.pop()
        if b-a<2:continue
        residual=np.abs(y[a:b+1]-np.linspace(y[a],y[b],b-a+1))
        j=np.argmax(residual)
        if residual[j]>epsilon:
            m=int(a+j);indices.append(m);q.extend([(a,m),(m,b)])
    return [[int(i),round(float(y[i]),8)] for i in sorted(indices)]
def clip(key,title,subtitle,patch,x,seed=45363):
    base={k:round(float(x[0,i]),8) for i,k in enumerate(params)}
    curves={}
    for i,k in enumerate(params):
        col=x[:,i]
        if np.ptp(col)>1.e-7:curves[k]=sparse(col,max(.000001,np.ptp(col)*.00005))
    return dict(id=key,title=title,subtitle=subtitle,patch=patch,duration=len(x),seed=seed,base=base,tracks=curves)
def tube():
    return [clip('light','First light','A single breath','line',copper_song(warm)),
            clip('air','Held air','A wider bore','copper',copper_song(copper))]
def performances():
    from music import blue,arc
    from phrases import window
    from understory import leaf
    from nocturne import first_air
    return tube()+[clip('blue','Blue hour','Trumpet · close','bb',blue()),
                   clip('arc','Half turn','Trumpet · slurs','bb',arc()),
                   window().take('night','Night window','Trumpet · slow air'),
                   leaf().take('leaf','Understory','Willow · two registers','willow'),
                   clip('threshold','Threshold','Straight tube · one breath','line',first_air(),86719)]
if __name__=='__main__':
    Path('data/etudes.json').write_text(json.dumps(performances(),separators=(',',':')))
