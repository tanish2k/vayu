"""Solve hand positions on the trumpet in millimetres. A partial press
changes three knuckles. The wrist remains free to follow the bell motion."""
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.optimize import least_squares
from atelier import frame
ip=np.array
def norm(x):
    return x/np.linalg.norm(x,axis=-1,keepdims=True)
def basis(u,v):
    v=norm(ip(v));w=norm(np.cross(u,v));u=np.cross(v,w)
    return np.stack([u,v,w],-1)
def human(b,side):
    wrist=b['wrist.'+side][0]
    p=np.array([[b[f'finger{i}-1.'+side][0]]+[b[f'finger{i}-{k}.'+side][1] for k in range(1,4)] for i in range(1,6)])
    m=p[1:,0]
    R=basis(m[-1]-m[0],m.mean(0)-wrist)
    return wrist,p,R
def start(b,side):
    a,p,T=human(b,side)
    if side=='R':
        wrist=[147,-42,61]
        W=basis([.94,.115,.26],[.398,.823,-.396])
    else:
        wrist=[252.36,-166.7,-92]
        W=basis([-.28,-.75,.59],[.32,.53,.78])
    rest=(p-a)@T@W.T+wrist
    return rest,T,W,wrist
if __name__=='__main__':
    _,_,b,w=frame()
    for side in 'RL':
        z,_,W,a=start(b,side);print(side,W.round(2))
        for t in z:print(t.round().astype(int).tolist())

# Targets on the centreline of the three phalanges. The endpoints include
# fingertip tissue. The three playing fingers get a second exact constraint
# on the lowest point of the skin over a moving key.
ARCH={
 'R':[
 [[141,  0,29],[169,-18,19],[195,-19,3]],
 [[195, 87,-9],[208, 69,-15],[210,44,-24]],
 [[218, 85, 4],[235, 69,-5],[234,44,-24]],
 [[233, 79, 17],[251, 66,1],[258,44,-24]],
 [[241, 63,38],[255, 53,33],[268,40,21]]],
 'L':[
 [[244,-99,-71],[225,-70,-48],[220.19,-54,-29.46]],
 [[288,-79,-2],[265,-76,2.62],[240,-73,-5.15]],
 [[270,-96,10],[241,-93,9],[216,-86,-3]],
 [[256,-110,8],[233,-104,-3],[221,-102.27,-25]],
 [[251,-128,6],[239,-122,-1],[224,-118,-19]]]
}
def unconstrained(s,d):
    t=np.array(ARCH[s][d],float)
    # Slightly flatter resting arc at the knuckle
    if s=='R' and d in (1,2,3):
        t[-1,0]=210+24*(d-1);t[-1,1]=42.5
    return t
def target(s,d,down):
    t=unconstrained(s,d)
    if s=='R' and d in (1,2,3):
        t[:,1]-=down*np.array([8,13,14.7955])
        t[:,2]+=down*np.array([5,5,0])
    return t
def arc(m,t,dv):
    # small unconstrained vectors on S^2 with length regularization
    a=norm(dv)
    return np.r_[m[:1],m[0]+np.cumsum(a*np.linalg.norm(np.diff(m,axis=0),axis=1)[:,None],axis=0)]
def rigid(m,t,reference):
    a=norm(np.diff(m,axis=0))
    b=norm(np.diff(t,axis=0))
    # Carry twist from the previous segment. The thumb also opposes the palm.
    R=reference
    out=[]
    for i in range(3):
        A=R@a[i];B=b[i]
        axis=np.cross(A,B)
        theta=np.arctan2(np.linalg.norm(axis),np.dot(A,B))
        C=Rotation.from_rotvec(theta*axis/(np.linalg.norm(axis)+1.e-14))
        R=C.as_matrix()@R
        out.append([*Rotation.from_matrix(R).as_quat(),*t[i]])
    return np.array(out)
def solve(p,b,w,s,d,down,render=False):
    wrist,humanP,T=human(b,s)
    rest,T,U,pos=start(b,s)
    m=rest[d];native=humanP[d]
    t=target(s,d,down)
    v0=norm(np.diff(np.r_[m[:1],t],axis=0))
    exact=(s=='R' and d in (1,2,3))
    j=np.where((w[f'finger{d+1}-3.{s}'][:13380]>.8))[0]
    pts=p[j]-native[2]
    def residual(v,detail=False):
        v=v.reshape(3,3)
        a=norm(v)
        z=arc(m,t,v)
        r=[(np.linalg.norm(v,axis=1)-1)*10,(z[1:]-t).ravel()/np.repeat([6,5,2.5],3),
           ((a-v0)*2).ravel(),(a[1]*2-a[0]-a[2])*.88]
        # Penalise hyperflexion.
        r.append(np.minimum(0,(a[0:2]*a[1:]).sum(1)-[.1,.42])*10)
        if exact:
            xf=rigid(native,z,U@T.T)[-1]
            cloud=pts@Rotation.from_quat(xf[:4]).as_matrix().T+xf[4:]
            band=np.clip(2.3-cloud[:,1]+cloud[:,1].min(),0.,2.3)**2
            mid=band@cloud/band.sum()
            r.append(np.array([(mid[0]-t[-1,0])/1.3,(cloud[:,1].min()-t[-1,1]+[0,.737+.12*down,1.34,.581+.319*down][d])/.11,(mid[2]+20)/1.7]))
        if detail:return z
        return np.concatenate(r)
    x=least_squares(residual,v0.ravel(),ftol=3.e-7,xtol=3.e-7)
    z=residual(x.x,True)
    if render:
        print(s,d+1,down,round(x.cost,2),' '.join(''.join('%4d'%i for i in r) for r in z.round()))
    return np.c_[rigid(native,z,U@T.T),native[:-1]]
def export(p,b,w,render=False):
    out={}
    for s in 'RL':
        rest,T,U,pos=start(b,s)
        wrist,humanP,_=human(b,s)
        def shot(d,v):return solve(p,b,w,s,d,v,render).round(7).tolist()
        out[s]=dict(wrist=[*Rotation.from_matrix(U@T.T).as_quat(),*pos,*wrist],up=[shot(i,0) for i in range(5)])
        if s=='R':out[s]['down']=[shot(i,1) for i in (1,2,3)]
    return out
