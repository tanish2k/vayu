"""Test repairs of the lowest register by transferring a nearby trajectory."""
from loudness import *
def amend(n,j=1,source=55,knots=10,opts=None):
    p=fixed(n)
    x=np.load(file(source,j))['x'].copy()
    if opts:
        for i,k,v in opts:x[i,corr.index(k)]+=v
    rows=optimize(n,j,p,k=knots,start=x,loops=4)
    z=render(n,j,p,rows[-1][0][None],23,295)[0]
    arc=fit_path(n)
    arc[j]=rows[-1][0]
    a=study(n,x=arc)
    print(n,'from',source,knots,str(opts),'costs',np.round([h[2] for h in rows],2),'final',np.round(max(abs(dev(n,z))),1),np.min(np.diff(db(z[:,1]))).round(2),'sweep',np.round(a[:,0],1),flush=True)
    loc=dest/f'test{n}-{j}-{source}-{knots}.npz'
    np.savez(loc,x=arc[j],z=z,a=a,cost=rows[-1][2])
def all():
    tests=[(54,1,56,11),(53,1,55,12),(57,1,57,12,[(0,'hz',-.61)]),
           (54,1,55,8),(53,1,56,10),(54,1,56,10,[(0,'quality',-.45),(0,'hz',-.35)]),
           (53,1,55,10,[(0,'quality',-.43),(0,'hz',-.34)])]
    with ThreadPoolExecutor(2) as pool:list(pool.map(lambda q:amend(*q),tests))
if __name__=='__main__':all()
