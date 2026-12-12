"""Convert MPFB wrist and finger landmarks into a palm frame."""
import numpy as np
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
