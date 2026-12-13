"""Project the finite-element observations onto the live bell state.

The first 448 inputs are pressures arriving at the bell, newest first.
The next 96 inputs are the complex resonances of that very same wave.
Use an impulse-energy metric on the combined space when reducing rank.
"""
import gzip
import json
import struct
from pathlib import Path
import numpy as np
from scipy.fft import irfft, rfft
from scipy.linalg import eigh

from modes import basis, delay, length, modes
from observation import support, folder, lattice, bias_z, bias_r, shape, up, down, radial, rho, c, far
from scatter import fade, scatter


def rim_basis(g, air):
    # Map the discrete weak forces from the mesh onto radial probe hats.
    # Preserve their sum and integrate only across actual air at the rim.
    n = g['rim']
    xy = np.asarray(g['points'])[:n]
    assert np.all(xy[:,0]==0)
    r = xy[:,1]
    tri = np.asarray(g['tri']).reshape(-1,3)
    opening = np.zeros(n-1,dtype=bool)
    for a,b in [(0,1),(1,2),(2,0)]:
        pair = tri[:,[a,b]]
        span = np.sort(pair[(pair<n).all(1)],axis=1)
        assert np.all(np.diff(span,axis=1)==1)
        opening[span[:,0]] = True
    area = np.zeros(n)
    lo,hi = r[:-1],r[1:]
    area[:-1] += np.pi/3*(hi-lo)*(2*lo+hi)*opening
    area[1:] += np.pi/3*(hi-lo)*(2*hi+lo)*opening
    active = air.reshape(shape)[:,up]
    knots = lattice()[2][active]*r[-1]
    lift = np.zeros((shape[0],n))
    lift[active] = np.stack([np.interp(r,knots,f) for f in np.eye(len(knots))])
    np.testing.assert_allclose(lift.sum(axis=0),1)
    mass = lift@area
    assert (mass[active]>0).all()
    lift[active] /= mass[active,None]
    return lift, mass


def port(name):
    h = np.fromfile(folder/(name+'.bank'), '<f4').astype(float)
    coeff = h[28864:].reshape(65,2,modes)
    z = coeff[0,0]+1j*coeff[0,1]
    z = z[z!=0]
    # Bank port 41 is mean pressure, 42 is volume velocity in m^3/s.
    bank = h[640:28864].reshape(-1,length)
    reference = np.c_[bank[41:43],coeff[43:45].reshape(2,-1)]
    return z, reference


def model(name):
    g = json.loads((folder/(name+'.grid')).read_text())
    take,W,X,Y,air = support(g)
    raw = np.load(folder/(name+'.plane.npy'), mmap_mode='r')
    source = np.load(folder/(name+'.waves.npz'))
    transfer = scatter(source,projection=True)
    time = fade((np.arange(len(raw))+1248-len(raw))/1160)
    lift, mass = rim_basis(g,air)
    z, target = port(name)
    # Keep the poles of the audio solver, including its damping and phase.
    p = len(z)
    fit = np.linalg.pinv(basis(z,np.arange(32,4624)),rcond=1.e-6)
    overlap = basis(z,np.arange(length-delay))
    taper = fade(np.clip((np.arange(length)-length+80)/79,0,1))
    dc = 1/(1-z)
    remove = (1-np.cos(2*np.pi*np.arange(length)/length))/length
    def reduce(block, pressure):
        height = len(block)
        y = irfft(rfft(block*time, n=8192,axis=1)*transfer,axis=1)
        u = y[:,delay+32:delay+4624]@fit.T
        v = y[:,:length].copy()
        v[:,delay:] -= u@overlap.T
        v *= taper
        if pressure:
            v -= np.outer(v.sum(axis=1)+u@np.r_[dc.real,dc.imag],remove)
        out = np.zeros((height,length+2*modes))
        out[:,:length] = v
        out[:,length:length+p] = u[:,:p]
        out[:,length+modes:length+modes+p] = u[:,p:]
        return out

    grid = np.zeros((3,len(air),length+2*modes))
    fields = raw[:,:-g['rim']].reshape(len(raw),2,len(take))
    for k,operator in enumerate((W,-X,-Y)):
        values = np.ascontiguousarray(fields[:,int(k!=0)].T)
        for a in range(0,len(air),192):
            b = min(a+192,len(air))
            grid[k,a:b] = reduce(operator[a:b].astype('f4')@values,k==0)
        del values
    grid = grid.reshape(3,*shape,-1)
    grid[1,:,up] = reduce(lift@raw[:,-g['rim']:].T,False)
    grid[2,0] = 0
    # In the thin openings the observation spacing is coarser than the
    # solver. Give the section its exact area-mean pressure and net flow.
    area = mass.sum()
    actual = np.stack([mass@grid[0,:,up]/area, mass@grid[1,:,up]/(rho*c)])
    delta = target-actual
    active = mass>0
    grid[0,active,up] += delta[0]
    grid[1,active,up] += delta[1]*(rho*c/area)
    assert np.max(abs(grid.reshape(3,len(air),-1)[:,~air]))==0
    np.savez(folder/(name+'.compact.npz'), field=grid, mass=mass, delta=delta)
    return grid, mass, delta


def metric(z):
    # Exact covariance of the first part and a converged geometric
    # tail. Account for the shared input during the overlap, 320..447.
    live = len(z)
    J = np.r_[np.arange(length,length+live),np.arange(length+modes,length+modes+live)]
    G = np.eye(length+2*modes)
    Z = basis(z,np.arange(65536))
    G[delay:length,J] = Z[:length-delay]
    G[J,delay:length] = Z[:length-delay].T
    G[np.ix_(J,J)] = Z.T@Z
    # A tiny regularizer removes degeneracies among fast decays.
    return np.linalg.cholesky(G+1.e-8*np.eye(len(G)))


def errors(a,b):
    a = a.reshape(len(a),-1)
    b = b.reshape(len(b),-1)
    return np.linalg.norm(a-b,axis=1)/np.linalg.norm(a,axis=1)


def compress(name,rank=256,limit=2047,cache=False):
    if cache:
        saved = np.load(folder/(name+'.compact.npz'))
        grid, mass, delta = (saved[k] for k in ('field','mass','delta'))
    else:
        grid, mass, delta = model(name)
    z, target = port(name)
    gram = metric(z)
    # A diagonal equilibration removes unit and range differences.
    # Retain the strongest joint time patterns of both air components.
    raw = grid.reshape(-1,length+2*modes)
    a = raw@gram
    mag = np.linalg.norm(a,axis=1)
    gain = np.maximum(mag,1.e-11)
    scaled = a/gain[:,None]
    # Reserve the first two directions for aperture pressure and flow.
    fixed = np.linalg.qr((target@gram).T)[0].T
    rest = scaled-(scaled@fixed.T)@fixed
    _,V = eigh(rest.T@rest)
    v = np.vstack([fixed,V.T[::-1][:rank-2]])
    h = scaled@v.T
    scale = (np.maximum(np.max(abs(h),axis=0),1.e-12)/limit).astype('f4')
    quant = np.rint(h/scale).astype('<i2')
    recent = (scale[:,None]*np.linalg.solve(gram.T,v.T).T).astype('<f4')
    gain = mag.astype('<f4')
    coords = (quant*gain[:,None])@recent
    full = coords.reshape(grid.shape)
    rel = errors(a.reshape(3,-1),(coords@gram).reshape(3,-1))
    check = np.stack([mass@full[0,:,up]/mass.sum(),mass@full[1,:,up]/(rho*c)])
    ports = errors(target@gram,check@gram)
    before = errors(target@gram,(target-delta)@gram)
    print(name,rank,limit,'relative error %',np.round(100*rel,4),
          'rim before correction %',np.round(100*before,4),'stored rim %',np.round(100*ports,4), flush=True)
    if rel.max()>.02 or ports.max()>.012:
        raise ValueError('Increase field precision')
    # v2 appends one row of integration weights and the complex pole
    # locations. The main matrix still runs on the same SIMD projector.
    a,r,_ = lattice()
    header = struct.pack('<6I4f',2,up,down,radial,rank,length+2*modes,rho*c,bias_z,bias_r,far*500)
    header += (r*1.e3).astype('<f4').tobytes()+struct.pack('<f',a[0]*1.e3)
    poles = np.zeros((2,modes),dtype='<f4')
    poles[0,:len(z)], poles[1,:len(z)] = z.real,z.imag
    data = header+recent.tobytes()+gain.tobytes()+quant.tobytes()+mass.astype('<f4').tobytes()+poles.tobytes()
    dest = folder/(name+'.gz')
    dest.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    print(dest,dest.stat().st_size,'bytes',flush=True)


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('names',nargs='+')
    parser.add_argument('--cache',action='store_true')
    parser.add_argument('--rank',type=int,default=256)
    parser.add_argument('--limit',type=int,default=2047)
    args = parser.parse_args()
    for name in args.names:
        compress(name,args.rank,args.limit,args.cache)
