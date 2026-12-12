"""Adjust the section inside a piston without moving the port faces."""
from cavity import *

class Contour(Passage):
    def __init__(self,i,h,params=None):
        holes=channels(routes[i//3])
        super().__init__(holes[i%3],holes,i%3,params)
        self.h=h
    def test(self,order=3,f=np.arange(1,14100,250.)):
        m=grid(self,self.h,near=.006)
        K,M,v=assemble(m)
        A,B,t=project(K,M,order)
        C=B[:2,:2].sum()/area
        L=area/A[0,0]
        td=np.linalg.norm(self.pair[1]-self.pair[0])
        s=scattering(A,B,f)
        d=-np.unwrap(np.angle(s[:,0,1]))*sound/(2*np.pi*f)
        return np.array([C,L,(C/L)**.5,(C+L)*.5-td,d[-6:-2].mean()-td,*[np.max(abs(s[f<j,0,0])) for j in [1900,5500,11900]]])

from scipy.optimize import least_squares
start=np.array([.65,1.18,1.65,.32,2.33,1.73,.94,1.55,1.26])
def fit(i,h=1.112,n=18,seed=None):
    x0=np.array([start[i],2.,0.,0.,0.,0.])
    path=Contour(i,h,x0)
    f=np.array([300.,750.,1300.,2100.,3100.,4400.,5500.,7100.,8500.,10200.,11900.,13400.])
    w=np.array([1.9,1.9,1.5,1.5,1.45,1.25,1.1,.91,.85,.65,.48,.27])
    L=np.linalg.norm(path.pair[1]-path.pair[0])
    penalty=np.array([.03,.018,.019,.022,.016,.021])
    def loss(y):
        path.params=y
        try:
            mesh=grid(path,h,near=.012)
            K,M,v=assemble(mesh)
            A,B,t=project(K,M,3)
            s=scattering(A,B,f)
            C=B[:2,:2].sum()/area
            J=area/A[0,0]
            d=-np.unwrap(np.angle(s[:,0,1]))*sound/(2*np.pi*f)
            # Mean of the two reflections in the frame of transmission.
            refl=np.imag(.5*(s[:,0,0]+s[:,1,1])*np.exp(-1j*np.angle(s[:,0,1])))
            return np.r_[w*refl,.77*(np.log(J/C)-.026),.038*(d[0]-L),.014*(d[5:]-d[0]),penalty*(y-x0)]
        except (AssertionError,ArithmeticError):return np.ones(len(f)+2+len(f)-5+len(x0))*2.
    def jac(y):
        a=loss(y)
        d=.028
        return np.stack([(loss(y+c*d)-a)/d for c in np.eye(len(y))],axis=1)
    lo=[.05,1.,-2.45,-2.35,-2.8,-2.6]
    hi=[3.5,4.5,3.,2.0,3.,2.7]
    y=least_squares(loss,seed if seed is not None else x0,bounds=(lo,hi),max_nfev=n,ftol=4.e-5,jac=jac).x
    value=loss(y)
    print(i,np.round(y,4),'loss',round(np.linalg.norm(value),4),np.round(path.test(),3),flush=True)
    return y

def design(i):
    a=fit(i,1.1,24)
    result=fit(i,.786,14,a)
    # Leave a small impedance change at each window. The open and
    # diverted paths have different starting mismatches. See the
    # synthetic pulse check. These are fixed fabrication choices.
    result[[0,2,3,4,5]]*=.922 if i%3 else .82
    return np.round(result,5)
if __name__=='__main__':
    import json
    from concurrent.futures import ProcessPoolExecutor
    parser=argparse.ArgumentParser()
    parser.add_argument('--workers',type=int,default=2)
    opt=parser.parse_args()
    out.mkdir(exist_ok=True,parents=True)
    with ProcessPoolExecutor(max_workers=opt.workers) as pool:
        contours=list(pool.map(design,range(9)))
    profile=np.array(contours).reshape(3,3,6).tolist()
    (out/'candidate.json').write_text(json.dumps(dict(profile=profile),indent=2)+'\n')
