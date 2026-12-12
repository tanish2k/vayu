"""Axisymmetric, lossless FEM reference for the last part of the bell.
Linear triangles in a meridional plane. The boundary in the exterior is
a spherical Dirichlet-to-Neumann map with outgoing partial waves.
e^(j omega t), SI units within the solver. No recorded sounds.
"""
from dataclasses import dataclass
from pathlib import Path
from time import perf_counter
import numpy as np
from scipy.spatial import Delaunay,cKDTree
from scipy.optimize import brentq
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu
from scipy.special import spherical_jn,spherical_yn
from numpy.polynomial.legendre import legvander

rho=1.176
c=346.2
pi=np.pi
mm=.001
z0=np.array([0,32,67,99,121,139,150,156,160])*c/96000
z0-=z0[-1]
r0=np.array([5.825,6.05,7.24,9.31,11.01,13.83,17.5,31.66,61.5])*mm

def line(start,end,h):
    length=np.linalg.norm(np.subtract(end,start))
    return np.linspace(start,end,max(2,1+int(np.ceil(length/h))))

def wall(z,r,h,a,b):
    knot=np.r_[a,z[(z>a)&(z<b)],b]
    q=np.stack([knot,np.interp(knot,z,r)],axis=-1)
    return np.concatenate([line(x,y,h)[:-1] for x,y in zip(q,q[1:])]+[q[-1:]])

def grid(x1,x2,R,h):
    hz=.8660254*h
    z=(np.arange(int(np.floor(x1/hz)),int(np.ceil(x2/hz)))+.5)*hz
    r=(np.arange(int(np.ceil(R/h)))+.33)*h
    Z,r=np.meshgrid(z,r)
    r[:,1::2]+=h*.5
    return np.stack([Z.ravel(),r.ravel()],axis=-1)

class Mesh:
    def __init__(self,z=z0,r=r0,h=.0025,R=.145,wall_mm=.54,outer=None):
        assert z[-1]==0. and z[0]<-R and np.all(np.diff(z)>0)
        self.z=z;self.r=r;self.h=h; self.R=R
        pts=[];tri=[]
        def push(p):
            j=len(pts)
            pts.extend(p)
            return np.arange(j,len(pts))
        def fill(side,inside,cloud):
            # Keep the wall vertices and discard points close to them.
            side=np.unique(side)
            points=np.array(pts)[side]
            use=cloud[inside(*cloud.T)]
            d=cKDTree(points).query(use)[0]
            ids=np.r_[side,push(use[d>.72*h])]
            q=np.array(pts)[ids]
            t=Delaunay(q).simplices
            a,b,c1=q[t].transpose(1,0,2)
            area=(b[:,0]-a[:,0])*(c1[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c1[:,0]-a[:,0])
            ok=(area>1.e-12)&inside(*((a+b+c1)/3.).T)
            tri.extend(ids[t[ok]])
        # The aperture is common to the two air volumes. The back wall
        # continues through a small patch on the truncation sphere.
        a=r[-1]
        rim=push(line((0.,0.),(0.,a),h))
        inlet=push(line((z[0],0.),(z[0],r[0]),min(.39*r[0],h)))
        bore=push(wall(z,r,min(.42*r[0],h),z[0],0)[1:-1])
        axis=push(line((z[0],0.),(0.,0.),h)[1:-1])
        def interior(x,y):
            return (x<0)&(x>z[0])&(y>0)&(y<np.interp(x,z,r))
        fill(np.r_[rim,inlet,bore,axis],interior,grid(z[0],0.,a,h))

        # Optional second meridian for a wall with normal thickness.
        zo,ro=(z,r+wall_mm*mm) if outer is None else outer
        assert zo[-1]==0. and zo[0]<-R and np.all(np.diff(zo)>0)
        tail=brentq(lambda x:x*x+np.interp(x,zo,ro)**2-R*R,-R,-.1*R)
        last=np.arccos(tail/R)
        half=int(np.ceil(R*pi/(2*h)))
        self.angles=np.r_[np.linspace(0,pi/2,half+1),np.linspace(pi/2,last,half+1)[1:]]
        theta=self.angles
        shell=R*np.stack([np.cos(theta),np.sin(theta)],-1)
        shell[half]=[0,R]
        dome=push(shell)
        outside=push(wall(zo,ro,h,tail,0)[1:])
        ahead=push(line((0.,0.),(R,0.),h)[1:-1])
        divider=push(line((0.,ro[-1]),(0.,R),h)[1:-1])
        def rear(x,y):
            return (x<0)&(x*x+y*y<R*R)&(y>np.interp(x,zo,ro))
        def front(x,y):
            return (x>0)&(x*x+y*y<R*R)&(y>0)
        fill(np.r_[dome[half:],outside,divider],rear,grid(-R,0.,R,h))
        fill(np.r_[rim,dome[:half+1],outside[-1],divider,ahead],front,grid(0.,R,R,h))
        self.xy=np.array(pts)
        self.t=np.array(tri)
        self.rim=rim;self.inlet=inlet;self.dome=dome
        # A single closed meridional boundary, touching the axis at both ends.
        contour=np.r_[inlet,bore,rim[-1],outside[::-1],dome[::-1],ahead[::-1],rim[0],axis[::-1]]
        edges=np.concatenate([self.t[:,[0,1]],self.t[:,[1,2]],self.t[:,[2,0]]])
        count=len(pts)
        pairs=lambda q:np.minimum(*q.T)*count+np.maximum(*q.T)
        u,num=np.unique(pairs(edges),return_counts=True)
        expected=np.sort(pairs(np.stack([contour,np.roll(contour,-1)],-1)))
        diff=np.setxor1d(expected,u[num==1])
        if diff.size or num.max()>2:
            raise ValueError(('mesh boundary discrepancy',len(diff),self.xy[diff[:4]//count],self.xy[diff[:4]%count]))
        assert len(self.t)==2*count-len(contour)-2
        self.assemble()

    def assemble(self):
        # Exact element integration of the axisymmetric volume factor 2 pi r.
        p=self.xy[self.t]
        rad=p[:,:,1]
        edges=np.roll(p,-1,axis=1)-np.roll(p,1,axis=1)
        A=.5*(edges[:,1,0]*edges[:,2,1]-edges[:,2,0]*edges[:,1,1])
        assert A.min()>0
        stiff=(2*pi*rad.mean(axis=-1)/A*.25)[:,None,None]*(edges@edges.transpose(0,2,1))
        density=(rad.sum(axis=1)[:,None,None]+rad[:,None,:]+rad[:,:,None])/5.
        mass=(2*pi*A/12.)[:,None,None]*(np.eye(3)+1.)*density
        I=np.broadcast_to(self.t[:,:,None],mass.shape).ravel()
        J=np.broadcast_to(self.t[:,None,:],mass.shape).ravel()
        n=len(self.xy)
        matrix=lambda x:coo_matrix((x.ravel(),(I,J)),shape=(n,n)).tocsc()
        self.K=matrix(stiff); self.M=matrix(mass)
        self.normals=polar_integrals(self.angles,82)
        def mean(nodes):
            a=self.xy[nodes,1]
            x,y=a[:-1],a[1:]
            return ((np.r_[(y-x)*(2*x+y),0.]+np.r_[0.,(y-x)*(x+2*y)])/(3.*a[-1]**2))
        self.forcing=np.zeros(n)
        self.forcing[self.inlet]=mean(self.inlet)
        self.face=mean(self.rim)
        self.row=np.repeat(self.dome,len(self.dome))
        self.col=np.tile(self.dome,len(self.dome))
    def solve(self,f,order=None):
        freq=2.*pi*f
        k=freq/c
        alpha=k*self.R
        if order is None:order=int(np.ceil(alpha+11))
        assert 0<order<len(self.normals)
        n=np.arange(order+1)
        m=2*n+1
        h=spherical_jn(n,alpha)-1j*spherical_yn(n,alpha)
        dh=spherical_jn(n,alpha,True)-1j*spherical_yn(n,alpha,True)
        # Integral with the trial and test functions at the free boundary.
        y=-k*dh/h
        B=self.normals[:order+1]
        C=4.*pi*self.R**2*B.T@((m*y)[:,None]*B)
        bc=coo_matrix((C.ravel(),(self.row,self.col)),shape=self.M.shape).tocsc()
        matrix=self.K-k*k*self.M+bc
        p=splu(matrix,permc_spec='MMD_AT_PLUS_A').solve(1j*rho*freq*self.forcing)
        b=(B@p[self.dome])
        z=p@self.forcing
        bell=p[self.rim]@self.face
        radiated=4.*pi*self.R**2*np.sum(y.imag*m*abs(b)**2)/(freq*rho)
        extrap=(1j**(n+1)*m*b)/(k*h)
        return Field(f,z,bell,extrap,p,radiated)

def polar_integrals(theta,order):
    # At the tiny missing pole where the back of the horn pierces the
    # integration surface, extrapolate the value at the nearest point.
    angle=np.r_[theta,pi]
    u,w=np.polynomial.legendre.leggauss(8)
    result=np.zeros((order+1,len(angle)))
    for v,mass in zip((1.+u)*.5,w*.5):
        h=np.diff(angle)
        a=angle[:-1]+h*v
        q=legvander(np.cos(a),order).T*(.5*h*mass*np.sin(a))
        result[:,:-1]+=q*(1-v)
        result[:,1:]+=q*v
    result[:,-2]+=result[:,-1]
    return result[:,:-1].copy()

@dataclass
class Field:
    frequency:float
    imped:complex
    bell:complex
    modes:np.ndarray
    pressure:np.ndarray
    radiated:float
    def far(self,angle=0.):
        return np.polynomial.legendre.legval(np.cos(np.radians(angle)),self.modes)
    def reflection(self,r=r0[0]):
        z=rho*c/(pi*r*r)
        return (self.imped-z)/(self.imped+z)
    def efficiency(self):
        return 4*pi*sum(abs(self.modes)**2/(2*np.arange(len(self.modes))+1))/(rho*c*self.imped.real)
def check(g,freq):
    for f in freq:
        start=perf_counter()
        out=g.solve(f)
        print('%5d Hz |R| %.5f ph %5.1f Z %.3f MΩ bell %6.1f far %5.1f Pa eff %.3g t %.3g'%(
            f,abs(out.reflection()),np.angle(out.reflection())*180/pi,abs(out.imped)*1.e-6,
            abs(out.bell),abs(out.far()),out.efficiency()-1,perf_counter()-start),flush=True)
if __name__=='__main__':
    import sys
    g=Mesh(h=float(sys.argv[1] if len(sys.argv)>1 else 2.5)*mm)
    print(len(g.xy),'nodes')
    check(g,[231.,400.,900.,1200.,1600.,1900.,2400.,3600.,6200.,10000.])
