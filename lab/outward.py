"""Explore strong axial deflection and outward-response regimes."""
from surface import *
from posture import evolve
axes.update(hz=(209.,282.),gap=(-.228,.084),lean=(.6,1.81),width=(8.,14.7),
            depth=(4.01,6.96),pivot=(.66,1.2),stretch=(.88,1.34),roll=(.69,1.06),
            axialMass=(2.15,6.28),recruit=(.27,4.7),quality=(2.93,5.18),
            weight=(.692,1.31),arch=(.005,.194),channelArea=(.56,1.16))
def select(source,dest):
    a,m=unpack(source)
    t=merit(m,phase=31)
    mask=(m[:,15]>-10)&(m[:,46]>-6)
    ids=np.flatnonzero(mask)
    print(source,len(a),len(ids),np.sort(t[ids])[:8],flush=True)
    if len(ids)<12:return
    import posture
    posture.save(dest,[a[i] for i in ids],m[ids])
if __name__=='__main__':
    k=int(sys.argv[1]);name=sys.argv[2]
    if k>0:candidates(configurations(k,axes,seed=77034),name,workers=7)
    select(name,name+'sel')
    if len(sys.argv)>3:evolve(name+'sel',name+'e',int(sys.argv[3]),16,38,rand=91042,phase=28.)

def balance(m,**kw):
    # Give stronger weight to the player's actual movement, including frank
    # separation of the two tips and the sign of phase U relative to P.
    score=.41*merit(m,phase=29.)
    for i in (0,31):
        v=m[:,i:].T
        a,b=v[7]*.5/v[6],v[8]*.5/v[6]
        phi=v[15]
        g=np.array([(v[0]-234.6-(i/31-.5)*1.3)/2.2,(a-.49)/.114,(b-.34)/.093,
            (v[9]/v[10]-.55)/.189,(v[11]+13.)/10.,(v[12]-53.)/16.,
            (v[13]-15.)/18.,(v[14]-123.)/19.,(phi-25.)/14.,
            np.minimum(0.,phi-3.)/2.6,
            np.maximum(0.,v[16]-1.51)/.52,(v[5]-.085)/.064,
            (v[4]-.137)/.087,(v[17]-.77)/.42])
        score+=np.sum(np.sqrt(1.+g*g)-1.,0)
    return score
def seek():
    evolve('outsidesel','closer',46,18,43,rand=19502,criterion=balance)
