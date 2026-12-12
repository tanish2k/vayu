"""Learn physical gestures to traverse register boundaries. This experiment
uses only motor state and interval as inputs. Observe timing on a finite set
of experiments and keep the best broad plateau of successful gestures."""
from leap import *
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import least_squares
def combine():
    return np.concatenate([dataset(k) for k in ['step0','step1'] if any(dest.glob(k+'-*.npy'))])
def optimal(a):
    m,n,d,gap=a[0,:4]
    u=a[:,4]
    # Smaller gestures for a neighbouring step. A strong movement is
    # acceptable when it substantially improves timeliness or reliability.
    span=abs(n-m)
    approach=np.clip(span*.042,0.,.281 if n<m else .192)*np.sign(n-m)
    dt=a[:,15];bad=dt>105.
    distance=(u-approach)/.104
    loss=dt+np.maximum(-16.-a[:,16],0.)*1.26+np.minimum(1.,abs(distance))*.7+2.1*distance**2
    quality=loss+bad*280.
    regret=gaussian_filter1d(quality,.685,mode='nearest')
    choice=(loss*.26+regret*.74).argmin()
    lo=hi=choice
    while lo>0 and dt[lo-1]<100.:lo-=1
    while hi+1<len(a) and dt[hi+1]<100.:hi+=1
    mid=.5*(u[lo]+u[hi])
    inset=min(.042,.41*(u[hi]-u[lo]))
    return np.array([u[choice],u[lo]+inset if lo else -1.,u[hi]-inset if hi<len(u)-1 else 1.,dt[choice],mid])
def quantities(m,n,d,old=None,past=None,p=None):
    old=m if old is None else old
    past=standard(m,d) if past is None else past
    p=standard(n,d) if p is None else p
    def valves(p):return sum(p[f'valve{i}']*i for i in range(1,4))  # see correction below
    def partial(j):return 2 if j<59 else 3 if j<66 else 4 if j<71 else 5 if j<75 else 6 if j<78 else 8
    ratio=past['hz']/p['hz']
    demand=past['pressure']/p['pressure']
    # The target effort and the resting frequency describe the muscle
    # balance. The previous control values include recent slurs and releases.
    return [m,n,d,partial(m),partial(n),ratio,demand,p['hz']/hz_of(n),p['pressure']*.001,p['gap'],p['stretch'],p['quality'],p['lean'],p['pivot']]
def tableFor(a):
    x=np.array([quantities(int(m),int(n),d) for m,n,d in a[:,0,:3]])
    y=np.array([optimal(v) for v in a])
    return x,y
def domain(a):
    m,n,d,r,q,h,p,w,e,g,s,k,l,b=a.T
    span=abs(m-n)
    slope=(1-h)/np.maximum(h,.638)**.41
    impulse=np.clip((span+.3)/6.,0,1)
    degree=np.clip(abs(q-r),0,1)
    t=(w-.919)*8.
    u=np.clip((n-67.)/10.,0.,1.)
    lo=np.clip((62.-n)/6.,0.,1.)
    return np.c_[np.ones(len(n)),slope,impulse,degree,t,u,lo,g*6.,(s-1.11)*16.,(k-4.79),l-1.,(b-.86)*5.,p-1.,(e-5.)*.26,(q-4.)*.36]
def extend(x,order=2):
    a=x[:,1:]
    if order==1:return x
    i,j=np.triu_indices(a.shape[1])
    return np.c_[x,a[:,i]*a[:,j]*.464]
def fit(v,y,reg=.18,ity=10):
    t,lo,hi,late,mid=y.T
    dim=v.shape[1]
    eye=np.eye(dim)
    c=np.zeros(dim)
    for j in range(ity):
        pred=v@c
        weight=((pred<lo)|(pred>hi))*14.
        targ=np.minimum(np.maximum(pred,lo),hi)
        rhs=v.T@(t+weight*targ)
        c=np.linalg.solve((v.T*(weight+1.))@v+eye*reg,rhs)
    return c
def train(raw,order=2,reg=.18,post=True):
    x,y=tableFor(raw)
    w=extend(domain(x),order)
    R=[]
    for direction in (False,True):
        ids=(x[:,1]>x[:,0])==direction
        c=fit(w[ids],y[ids],reg)
        if post:print(np.round(c[:15],3))
        R.append(c)
    return np.array(R)
def infer(raw,R,order=2):
    x,y=tableFor(raw)
    z=np.maximum(-.423,np.minimum(.314,np.sum(extend(domain(x),order)*R[(x[:,1]>x[:,0]).astype(int)],axis=1)))
    return x,y,z
def check(raw,R,order=2,examples=10):
    x,y,z=infer(raw,R,order)
    ids=np.argmin(abs(raw[:,:,4]-z[:,None]),axis=1)
    a=raw[np.arange(len(z)),ids]
    print('N',len(a),'outside',sum((z>y[:,2])|(z<y[:,1])),'failed',sum(a[:,15]>=110),'t (ms)',np.percentile(a[:,15],[50,90,95,99,100]).round(1))
    if examples:
        rows=np.c_[x[:,:3],y[:,:3],z,a[:,15]]
        print(rows[a[:,15]>=110][:examples].round(2))
    return z
if __name__=='__main__':
    v=dataset();w=dataset('step1')
    for k in [1,2]:
        R=train(v,k)
        check(v,R,k,examples=4)
        check(w,R,k,examples=4)
# A bounded table for crossing the modal hysteresis region. It holds one
# number, in percent change in tension frequency, for each movement.
spans=np.array([1.,2.,3.,5.,8.,12.,19.])
def basis(t,k):
    j=np.clip(np.searchsorted(k,t)-1,0,len(k)-2)
    u=np.clip((t-k[j])/(k[j+1]-k[j]),0.,1.)
    return np.eye(len(k))[j]*(1-u[:,None])+np.eye(len(k))[j+1]*u[:,None]
def surface(a,order=2,reg=.36):
    x,y=tableFor(a)
    base=train(a,order,reg,False)
    values=np.zeros((31,5,2,len(spans)))
    levels=np.arange(5)*.5
    pressure=np.zeros((31,5))
    for n in range(52,83):
        pressure[n-52]=np.array([standard(n,d)['pressure'] for d in levels])
        for i in range(2):
            ids=(x[:,1]==n)&((x[:,0]<n)==i)
            knots=np.array([quantities(int(np.clip(n+round(k)*(1-2*i),52,82)),n,d) for d in levels for k in spans])
            guess=extend(domain(knots),order)@base[i]
            # Interpolation in interval and effort. Only the steady part
            # is used here. A short second motion can be added separately.
            w=(basis(x[ids,2],levels)[:,:,None]*basis(abs(x[ids,0]-n),spans)[:,None,:]).reshape(ids.sum(),len(guess))
            fit_target,lo,hi,dt,mid=y[ids].T
            unwrapped=np.arange(len(guess)).reshape(len(levels),-1)
            eye=np.eye(len(guess))
            diff=np.diff(eye[unwrapped],axis=1).reshape(-1,len(guess))
            crossdiff=np.diff(eye[unwrapped],axis=0).reshape(-1,len(guess))
            gram=diff.T@diff*.46+crossdiff.T@crossdiff*.16+eye*.37
            def fg(z):
                r=w@z
                g=160.*(r-np.clip(r,lo,hi))
                b=z@gram@z-.74*(z@guess)
                cost=b+np.sum(np.square(r-fit_target))+(g@g)/160.
                return cost,2.*(w.T@(r-fit_target+g)+gram@z-.37*guess)
            values[n-52,:,i]=least_surface(guess,fg).reshape(5,-1)
    return np.clip(values,-.476,.339),pressure
def least_surface(guess,fg):
    from scipy.optimize import minimize
    return minimize(fg,guess,jac=True,method='L-BFGS-B',options=dict(maxiter=120,ftol=1.e-12)).x
def forecast(n,k,d,h):
    vals,p=h
    u=basis(np.array([d]),np.arange(5)*.5)[0]
    v=basis(np.array([abs(k)]),spans)[0]
    return u@vals[n-52,:,int(k>0)]@v
def verify(a,h):
    r=np.array([forecast(int(n),n-m,d,h) for m,n,d in a[:,0,:3]])
    y=np.array([optimal(v) for v in a])
    ids=np.argmin(abs(a[:,:,4]-r[:,None]),axis=1)
    v=a[np.arange(len(a)),ids]
    lost=(v[:,15]>=110)
    print('N',len(v),'outside',sum((r>y[:,2]+.01)|(r<y[:,1]-.01)),'failed',lost.sum(),'t',np.percentile(v[:,15],[50,90,95,99,100]).round(1))
    if lost.any():print(np.c_[v[:,:3],r,v[:,15]][lost][:12].round(2))
def emit(h,path='lib/Route.inc'):
    val,p=h
    rows=['// Fitted emboûchure movements. See lab/transfer.py.',
        '// Supply pressure (Pa), descending / ascending lip lead in 0.1%.',
        'struct Route {int p[kLevels];short move[kLevels][2][kSpan];};',
        'static constexpr Route routes[31]={']
    def group(a):
        return ('{'+','.join(map(group,a))+'}') if np.ndim(a) else str(round(a))
    rows.extend('    {'+group(x)+','+group(y*1000.)+'},' for x,y in zip(p,val))
    rows.append('};')
    Path(path).write_text('\n'.join(rows)+'\n')
def synthesize():
    a=combine();h=surface(a);verify(a,h);emit(h);return h
