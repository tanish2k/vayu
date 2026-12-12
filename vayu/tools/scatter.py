"""Passive, strictly causal two-port reductions of the piston cavities.

Each lossless reciprocal two-port is a set of undamped modes with
real coupling vectors to the two aperture pressures. They need not have
the same reflection coefficient. Drive them with a bilinear transform,
leaving one explicit sample for the independent aperture scatter. Force
the two DC derivatives to their quasi-static values. Reconstruct internal
pressures and currents from these same states.
"""
from cavity import *
from scipy.optimize import least_squares
from drill import contours

rate=96000.
step=sound/rate
def data(i,h):
    q=np.load(out/'formed'/f'{i}-{h:.3f}.npz')
    assert np.array_equal(q['profile'],contours()[i//3,i%3])
    return q
def fields(q,f):
    K,M=q['K'],q['M']
    k=2*np.pi*f[:,None,None]/sound
    B=np.eye(len(K),2)
    D=K-k*k*M
    load=1j*k*area
    x=np.linalg.solve(D+load*(B@B.T),2*load*B)
    S=x[:,:2]-np.eye(2)
    p=q['P']@x
    u=np.array([[1.,0.]])-S[:,0:1]-1j*k/area*(q['U']@x)
    assert np.max(abs(u[:,-1]+np.array([0.,1.])-S[:,1]))<.000001
    return S,p,u

from scipy.optimize import brentq
rot=np.array([[1.,1.],[1.,-1.]])/np.sqrt(2.)
def poles(q,fmax=19700):
    # Remove a single sample of phase from both common wave pairs.
    # A change of sign of det(I-S)/sqrt(det(S)) locates a pole of
    # the impedance, including one between close resonances.
    def reference(w):
        f=np.array(w).reshape(-1)
        S=scattering(q['K'],q['M'],f)
        return S*np.exp(2j*np.pi*f/rate)[:,None,None]
    f=np.arange(1.,fmax+1,22.)
    I=np.eye(2)
    def function(S,phase):return np.real(np.linalg.det(I-S)*np.exp(-1j*phase*.5))
    target=reference(f)
    arg=np.unwrap(np.angle(np.linalg.det(target)))
    det=function(target,arg)
    oo=[];m=[]
    for i in np.flatnonzero(det[:-1]*det[1:]<0):
        # Remove the phase modulo pi by taking the real part along
        # one fixed direction over a very small frequency interval.
        def root(w):return float(function(reference(w)[0],arg[i]))
        if root(f[i])*root(f[i+1])>=0:continue
        w=brentq(root,f[i],f[i+1])
        nu=np.tan(np.pi*w/rate)
        # The residue of s*bb'/(s^2+nu^2) at j*nu is bb'/2.
        e=1.e-7
        z=reference(np.arctan(nu+np.array([-e,e]))*rate/np.pi)
        Z=2*np.linalg.inv(I-z)-I
        val,v=np.linalg.eigh((e*(Z[0]-Z[1]).imag))
        if val[-1]<1.e-8:continue
        t=rot@v[:,-1]*np.sqrt(val[-1])
        if t[np.argmax(abs(t))]<0:t=-t
        oo.append(nu);m.append(t)
    return np.array(oo),np.array(m).reshape(-1,2)

def synth(a,b,f):
    z=np.exp(-2j*np.pi*f/rate)
    s=1j*np.tan(np.pi*f[:,None]/rate)
    Z=np.einsum('ij,jx,jy->ixy',s/(s**2+a*a),b,b)
    return z[:,None,None]*(np.eye(2)-2*np.linalg.inv(np.eye(2)+Z))
def model(q,n=5,verbose=False):
    f=np.arange(37.,18501.,110.)
    z=np.exp(-2j*np.pi*f/rate)
    s=1j*np.tan(np.pi*f[:,None]/rate)
    S=scattering(q['K'],q['M'],f)
    a,b=poles(q)
    count=len(a);rest=n-count
    if rest<2:raise ValueError('Need two high frequency modes')
    C=1/(float(q['volume'])/step-1)
    L=float(q['mass'])/step-1
    # Initialise additional modes from the smooth remainder of the
    # immittance and its change between 400 and 13 500 Hz.
    Z=rot@(2*np.linalg.inv(np.eye(2)-S/z[:,None,None])-np.eye(2))@rot
    G=(Z/s[:,:,None]).real
    G[:,0,0]-=C/(s[:,0]**2).real
    G-=np.einsum('ij,jx,jy->ixy',1/(s**2+a*a),b,b).real
    low,high=G[2],G[122]
    inputs=np.linalg.cholesky(low)
    beta=b/a[:,None]
    alpha=a.copy()
    for j in range(rest):
        k=j%2;num=(rest+1-k)//2
        p=abs(s[122,0])/np.sqrt(np.clip(1-low[k,k]/high[k,k],.012,.9))
        alpha=np.r_[alpha,np.clip(p*1.5**(j//2),.79,5.4)]
        beta=np.vstack([beta,inputs[:,k]/np.sqrt(num)])
    weight=.15+1./(1+(f/9600)**3)
    target=rot@S@rot
    target=target/z[:,None,None]
    I=np.eye(2)
    def normalise(g):
        return g/np.linalg.norm(g)*np.sqrt(L)
    def parse(X):
        nu,x,y=X.reshape(3,n)
        W=np.stack([x,normalise(y)],axis=-1)
        return nu,W
    def loss(X):
        nu,W=parse(X)
        d=s/(1+(s/nu)**2)
        A=I+np.einsum('ij,jx,jy->ixy',d,W,W)
        A[:,0,0]+=C/s[:,0]
        H=I-2*np.linalg.inv(A)
        err=weight[:,None,None]*(H-target)
        return np.r_[err.real.ravel(),err.imag.ravel(),.0001*(X-X0)]
    X0=np.r_[alpha,beta.T.ravel()]
    # Never move a measured pole through another. Keep high modes
    # above the band used in the error calculation.
    lo=np.r_[a*.996,np.full(rest,.738),np.full(2*n,-4.)]
    hi=np.r_[a*1.004,np.full(rest,8.),np.full(2*n,4.)]
    sol=least_squares(loss,X0,bounds=(lo,hi),gtol=1.e-9,ftol=1.e-9,max_nfev=130)
    nu,m=parse(sol.x)
    G=np.vstack([[np.sqrt(C),0],nu[:,None]*m])@rot
    if verbose:print(sol.nfev,sol.cost,nu,G)
    return np.r_[0.,nu],G

def compare(q,n=5):
    a,b=model(q,n)
    f=np.arange(17.,18801.,19.)
    target=scattering(q['K'],q['M'],f)
    response=synth(a,b,f)
    diff=np.max(abs(response-target),axis=(1,2))
    err=[np.max(diff[f<limit]) for limit in [2500,7500,12000,16000,18000]]
    print(int(q['case']),n,*['%.2g'%x for x in err],flush=True)
    return a,b
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--size',type=float,default=.35)
    cli.add_argument('--modes',nargs='+',type=int,default=[5])
    opt=cli.parse_args()
    for n in opt.modes:
        for i in range(9):compare(data(i,opt.size),n)

def vectors(a,b,f):
    # Independent frequency-domain version of Resonator::tick. At
    # the end of the current step the old two incident waves and the
    # new canonical coordinates form a lossless observation basis.
    z=np.exp(-2j*np.pi*f[:,None,None]/rate)
    s=1j*np.tan(np.pi*f[:,None]/rate)
    d=1/(s*s+a*a)
    S=synth(a,b,f)
    current=np.eye(2)-S/z
    drive=(b@current)/(1+z)
    state=np.stack([s*d,a*d],axis=2)[...,None]*drive[:,:,None,:]
    return np.concatenate([S,state[:,0,0:1],state[:,1:].reshape(len(f),-1,2)],axis=1)

def readings(q,f):
    _,p,u=fields(q,f)
    return np.stack([p[:,1:-1],u[:,1:-1]],axis=2).reshape(len(f),-1,2)
def observe_model(q,a,b):
    f=np.r_[.05,np.arange(60.,16600.,55.)]
    weight=1/(1+(f/10000.)**6)
    V=vectors(a,b,f)
    W=readings(q,f)
    # Constrain the spatially constant pressure and constant current
    # solutions exactly. Fit small dispersive deviations below cutoff.
    A=V[0].real.T
    fixed=A.T@np.linalg.solve(A@A.T,W[0].real.T)
    N=linalg.null_space(A)
    def flat(X):
        y=(X.transpose(0,2,1)*weight[:,None,None]).reshape(len(f)*2,-1)
        return np.concatenate([y.real,y.imag])
    H=flat(V)
    U=H@N
    penalty=2.e-7*len(f)
    y=np.linalg.solve(U.T@U+penalty*np.eye(U.shape[1]),U.T@(flat(W)-H@fixed))
    return (fixed+N@y).T

def validation(q,n,verbose=False):
    a,b=model(q,n,verbose)
    P=observe_model(q,a,b)
    f=np.arange(11.,18500.,37.)
    V=vectors(a,b,f)
    W=readings(q,f)
    delta=np.abs(W-P@V)
    S=np.abs(synth(a,b,f)-scattering(q['K'],q['M'],f))
    if verbose:print('max observation weight',abs(P).max())
    windows=[2300.,7700.,12000.,15000.]
    errors=np.array([[r[f<limit].max() for limit in windows] for r in [S,delta[:,::2],delta[:,1::2]]])
    return a,b,P,errors
