"""Axisymmetric smooth directivity model calibrated to the TU Berlin study.
Data stay in lab/cache. The design variables are dimensionless time scales
and high-frequency gains, not measured spectral coefficients.
"""
from pathlib import Path
import io,zipfile,h5py
from scipy.optimize import least_squares
import numpy as np
keys='11bc7c3e-1092-494c-8999-3595e05b207c'
def read(name='Trumpet_modern'):
    q=zipfile.ZipFile(Path('lab/cache')/(keys+'.zip'))
    a=next(n for n in q.namelist() if '/'+name+'_' in n)
    with h5py.File(io.BytesIO(q.read(a)),'r') as z:
        return z['ReceiverPosition'][()],z['N'][()],abs(z['Data.Real'][0]+1j*z['Data.Imag'][0])
def direction(angle):
    az,el=np.radians(angle[:2])
    return [np.cos(az)*np.cos(el),np.sin(az)*np.cos(el),np.sin(el)]
def model(p,positions,freq):
    axis=direction(p)
    g=np.array([direction(v) for v in positions])
    # Chord distance on the unit sphere. The path along the axis is flat.
    v=np.maximum(.00001,np.sqrt(np.clip(2-2*g@axis,0,4)))[:,None]
    ka=(2*48000*.0615/346.2)*np.tan(np.pi*freq/48000)
    h=0.
    for scale,exponent,depth in p[2:].reshape(-1,3):
        q=(ka*scale*v**exponent)**2
        h+=10*np.log10((1+depth**2*q)/(1+q))
    return h
def fit():
    pos,freq,m=read()
    data=20*np.log10(m/np.maximum(1.e-14,m.max(axis=0))+1.e-7)
    select=(freq>=315)&(freq<=10000)
    # Reserve a quarter of the directions as a check on the smooth approximation.
    training=np.arange(len(pos))%4!=0
    def error(x):
        return (model(x,pos,freq)-data)[training][:,select].ravel()
    initial=[-4,-13,1.38,1,.58,.45,1.64,.28,.44,1.,.24]
    bounds=([-17,-30]+[.005,.12,.035]*3,[17,5]+[6.,2.5,.99]*3)
    opt=least_squares(error,initial,bounds=bounds,loss='soft_l1')
    x=np.round(opt.x,5)
    print(x)
    pred=model(x,pos,freq)
    for test in [training,~training]:
        a=(pred-data)[test][:,select]
        print('rms %5.2f dB  median %5.2f'%(np.sqrt(np.mean(a*a)),np.median(np.abs(a))))
    print(freq[12:28:3])
    for j in [3,25,7,2,0,17,22,19,14,18]:
        print(pos[j,:2].round().astype(int),data[j,12:28:3].round().astype(int),pred[j,12:28:3].round().astype(int))
    return x
if __name__=='__main__':fit()
