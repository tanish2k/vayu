"""Choose port heights that retain metal between valve passages. The
working port radius and stroke come from the Sotto B-flat player."""
import numpy as np
from scipy.optimize import least_squares
from itertools import product
R=9.58
step=2*5.825*1.27
rad=5.825
# order of travel. Each pair of openings of a slide can be reversed.
# Topology. Inlet, outlet, to slide, from slide.
base=np.array([[22,180,-38,-38],[0,180,90,90],[0,204,142,142]],float)
guess=np.array([-60,-51,-45,-57,-45,-28,-53,-35,-65,-46],float)
def layout(x,signs):
    y=x[:10]
    theta=base.copy()
    theta[:,2:]=x[10:16].reshape(3,2)
    theta[0,0],theta[2,1]=x[16:18]
    a=np.deg2rad(theta)
    h=np.stack([y[:3],y[1:4],y[4::2],y[5::2]],axis=1)
    z=np.stack([R*np.cos(a),h,R*np.sin(a)],axis=2)
    for k,q in enumerate(signs):
        if q:z[k,[2,3]]=z[k,[3,2]]
    return z
p=np.linspace(0,1,12)[None,None,:,None]
def loss(x,signs,detail=False):
    z=layout(x,signs)
    c=z[:,[0,1,0,2,3,1]].reshape(3,3,2,3)
    c[:,1:,:,1]+=step
    # centreline clearance including the entry at either end
    r=(1-p)*c[:,:,0,None,:]+p*c[:,:,1,None,:]
    sep=r[:,:,None]-r[:,[1,2,0],:,None]
    dist=np.sqrt((sep**2).sum(-1).min((-1,-2)))
    # Fixed casing openings
    sleeve=z[:,:,None]-z[:,None,:]
    ports=np.sqrt(np.sum(sleeve[:,*np.tril_indices(4,-1)]**2,axis=-1))
    if detail:return dist,ports,z
    # Prefer a gentle chord and an opening in the desired quadrant.
    a=(c[:,:,1]-c[:,:,0]);dz=np.linalg.norm(a[:,:,[0,2]],axis=-1)
    return np.r_[(x[:10]-guess)/7,(x[10:16]-base[:,2:].ravel())/19,
           (x[16:]-base[[0,2],[0,1]])/18,
           np.minimum(0,dist.ravel()-12.17)*11,
           np.minimum(0,ports.ravel()-13.4)*8,
           np.minimum(0,dz.ravel()-12.)*2,
           np.maximum(0,np.abs(a[:,:,1]).ravel()-16.)*.25,
           np.maximum(0,x[4:10:2]-x[5:10:2]+15)*3,
           np.maximum(0,x[:10]+26)*4,np.minimum(0,x[:10]+67)*4,
           (x[10:16:2]-x[11:16:2])/13]
def seek():
    x=np.r_[guess,base[:,2:].ravel(),22,204]
    jobs=[]
    for s in product([0,1],repeat=3):
        a=least_squares(loss,x,args=(s,),max_nfev=260,ftol=1e-6)
        print(s,round(a.cost,2),np.round(a.x[:10],2),loss(a.x,s,True)[0].min().round(2))
        jobs.append((a.cost,s,a.x))
    _,s,h=min(jobs)
    print(h.round(3));print(loss(h,s,True)[0].round(2));print(layout(h,s).round(2))
if __name__=='__main__':seek()
