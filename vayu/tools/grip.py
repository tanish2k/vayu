"""Fit a hand to the assembled instrument. All distances in mm.

The optimizer uses the same dual quaternion weights and Catmull-Clark
stencil as the browser. Only the final rigid transforms travel to the GPU.
Run grip-field.ts and grip_field.py first. See VAYU.md for the fitting
sequence, limits of the contact model and verification with MeshBVH.
"""
import argparse
import json
import time
import numpy as np
from scipy.optimize import least_squares, minimize
from scipy.spatial.transform import Rotation
from scipy.sparse import coo_matrix
import jax
jax.config.update('jax_enable_x64',True)
import jax.numpy as j
from jax import jit, grad, value_and_grad
from hand import human, basis
from atelier import ART, frame, reach, sculpt, skin
from grip_field import WORK,read

def stencils(f,n):
    """One subdivision. Emit edge masks, weights, vertices and midpoints."""
    i=np.arange(len(f))
    a=f.flatten()
    b=np.roll(f,-1,axis=1).flatten()
    edges,match,count=np.unique(np.sort(np.c_[a,b],axis=1),axis=0,return_inverse=True,return_counts=True)
    match=match.ravel()
    c,d=edges.T
    m=len(edges)
    def matrix(a,b,x,h,w):
        return coo_matrix((np.full(len(a),x) if np.isscalar(x) else x,(a,b)),shape=(h,w)).tocsr()
    centre=matrix(np.repeat(i,4),a,.25,len(f),n)
    ef=matrix(match,np.repeat(i,4),1./count[match],m,len(f))
    ev=matrix(np.arange(m).repeat(2),edges.flatten(),1.,m,n)
    edge=.25*ev+.5*ef@centre
    s=np.bincount(a,minlength=n).astype(float)
    s[edges[count==1].ravel()]=np.inf
    s=1./np.maximum(1,s)
    point=matrix(np.arange(n),np.arange(n),1-3*s,n,n)+matrix(np.arange(n),np.arange(n),s*s,n,n)@(4*centre.T@centre+ev.T@ev)
    from scipy.sparse import vstack
    return vstack((point,centre,edge),format='csr')

def prod(q,r):
    u,s=q[...,:3],q[...,3:]
    v,t=r[...,:3],r[...,3:]
    return j.concatenate((u*t+v*s+j.cross(u,v),s*t-j.sum(u*v,axis=-1,keepdims=True)),axis=-1)
def inv(q):return q*j.array([-1.,-1.,-1.,1.])
def rot(q,v):
    z=q[...,:3]
    return v+2*j.cross(z,q[...,3:]*v+j.cross(z,v))
def quat(k,a):
    t=j.zeros_like(a)
    x=[t]*3+[j.cos(.5*a)]
    x[k]=j.sin(.5*a)
    return j.stack(x,axis=-1)
def ori(angles):
    x,y,z=angles
    return prod(prod(quat(0,x),quat(1,y)),quat(2,z))
def directions(a):
    # alpha: abduction at the MCP. beta: rotate the curl plane.
    # theta: successive flexions, roll: nail twist around each tangent.
    return prod(prod(quat(2,-a[...,0]),quat(1,a[...,1])),prod(quat(0,a[...,2]),quat(1,a[...,3])))
def length(x):return j.sqrt(j.sum(x*x,axis=-1)+1.e-14)
def square(x):return j.sum(j.square(x))
def unit(x):return x/j.maximum(length(x)[...,None],1.e-8)
def limit(x,lo,hi):return j.maximum(j.asarray(lo)-x,0.)+j.maximum(x-j.asarray(hi),0.)
def xyz(a):return np.asarray(a,dtype=float)
def err(a,b,w):return (a-j.asarray(b))/j.asarray(w)
def sumres(r):return j.concatenate([j.ravel(q) for q in r])

class Hand:
    def __init__(self,side,posture='classic'):
        self.posture=posture
        self.bow=posture=='bow'
        self.high=posture=='high' or self.bow
        self.fold=posture in ('fold','palm')
        self.support=posture=='palm'
        self.side=side
        self.right=side=='R'
        self.sign=-1 if self.right else 1
        p,f,b,w=frame()
        p=reach(p,b,w)
        layout,index=skin(sculpt(p,w),f,b,w)
        a,m,T=human(b,side)
        self.native=m
        elbow=b['lowerarm01.'+side][0]
        self.forearm=j.asarray(((a-elbow)@T)/np.linalg.norm(a-elbow))
        self.lengths=j.asarray(np.linalg.norm(np.diff(m,axis=1),axis=2))
        self.anchor=j.asarray((m[:,0]-a)@T)
        self.base=j.asarray(a)
        # The root of each finger is fixed to the palm.
        d=np.diff(m,axis=1)@T
        x=-np.arctan2(d[...,0],d[...,1])
        y=np.arctan2(d[...,2],np.hypot(d[...,0],d[...,1]))
        z=np.zeros_like(x)
        qT=j.asarray(Rotation.from_matrix(T).as_quat())
        self.rest=inv(prod(qT,prod(quat(2,x),quat(0,y))))
        self.palm=inv(qT)
        self.pivots=j.asarray(np.concatenate((a[None],m[:,:3].reshape(-1,3))))
        # One rigid wrist and fifteen phalanges. Restrict the fit to
        # vertices that no longer need the forearm's axial twist.
        k=8 if self.right else 29
        ids=layout[:,3:7].astype(int)-k
        weights=layout[:,7:]
        bb=(ids>=0)&(ids<=15)
        support=(bb*weights).sum(axis=1)
        patch=support>.02
        stencil=stencils(index,len(layout))
        self.vertices=np.where(stencil@support>.99)[0]
        st=stencil[self.vertices][:,patch]
        packed=int(np.max(np.diff(st.indptr)))
        indices=np.zeros((len(self.vertices),packed),np.int32)
        coef=np.zeros_like(indices,float)
        for i in range(len(indices)):
            t=slice(st.indptr[i],st.indptr[i+1])
            indices[i,:len(st.indices[t])]=st.indices[t]
            coef[i,:len(st.data[t])]=st.data[t]
        self.indices,self.coef=j.asarray(indices),j.asarray(coef)
        self.raw=j.asarray(layout[patch,:3])
        self.joint=j.asarray(np.where(bb,ids,0)[patch])
        self.weight=j.asarray(weights[patch])
        label=(stencil@np.eye(16)[np.where(bb,ids,0)[:,0]])[self.vertices].argmax(1)
        self.label=label
        ids=np.full(stencil.shape[0],-1)
        ids[self.vertices]=np.arange(len(self.vertices))
        m=len(layout)
        a=index.ravel()
        b=np.roll(index,-1,axis=1).ravel()
        mask=np.unique(np.sort(np.c_[a,b],axis=1),axis=0,return_inverse=True)[1].reshape(-1,4)+m+len(index)
        q=ids[np.stack([index,mask,np.tile(np.arange(len(index))[:,None]+m,(1,4)),np.roll(mask,1,axis=1)],axis=-1).reshape(-1,4)].astype(int)
        self.faces=q[np.all(q>=0,axis=1)]
        self.rest_surface=stencil[self.vertices]@layout[:,:3]
        self.tips=[np.where(label==3*(i+1))[0] for i in range(5)]
        self.pad=[np.where((label>=3*i+2)&(label<=3*i+3))[0] for i in range(5)]
        self.key=j.asarray([[210.,42.5,-20.],[234.,42.5,-20.],[258.,42.5,-20.]])
        self.setup()
    def setup(self):
        if self.right:
            self.origin=xyz([151,-21,83]) if self.high else xyz([174,-21,83])
            W=basis([.98,-.24,.36],[.46,.72,-.64])
            if self.bow:
                self.origin=xyz([142,-25,68])
                W=basis([.74,-.12,.67],[.31,.86,-.45])
        else:
            self.origin=xyz([217,-115,-109])
            W=basis([.06,-.7,.70],[.59,.57,.57])
        self.wrist=j.asarray(Rotation.from_matrix(W).as_quat())
        self.params=j.asarray([
            [-36,15,35,23,17,0],
            [-10,0,16,52,26,0],
            [0,0,18,54,30,0],
            [10,0,16,56,32,0],
            [19,0,23,55,24,0]])*j.pi/180
        self.seed=np.zeros(36+(15 if self.right else 0))
    def bones(self,x,down=0.):
        w=self.origin+x[:3]*17
        q=prod(ori(x[3:6]*.32),self.wrist)
        angles=self.params+x[6:36].reshape(5,6)*.35
        if self.right:
            delta=x[36:].reshape(3,5)*.21
            angles=angles.at[1:4,:5].add(delta*down)
        sigma=self.sign
        phi=angles[:,0,None]+j.zeros((1,3))
        beta=angles[:,1,None]+j.zeros((1,3))
        theta=sigma*j.cumsum(angles[:,2:5],axis=-1)
        roll=angles[:,5,None]+j.zeros((1,3))
        G=prod(q,directions(j.stack([phi,sigma*beta,theta,roll],-1)))
        v=rot(G,j.array([0.,1.,0.]))
        start=w+rot(q,self.anchor)
        joints=j.concatenate([start[:,None],start[:,None]+j.cumsum(self.lengths[...,None]*v,axis=1)],1)
        bones=j.concatenate([prod(q,self.palm)[None],prod(G,self.rest).reshape(15,4)])
        positions=j.concatenate([w[None],joints[:,:3].reshape(15,3)])
        t=positions-rot(bones,self.pivots)
        return bones,t,joints,v,w,q,angles
    def surface(self,bones,t):
        # Normalized dual quaternion skinning followed by one refinement.
        dual=.5*prod(j.pad(t,((0,0),(0,1))),bones)
        q=bones[self.joint]
        wt=self.weight*j.where(j.sum(q*q[:,:1],-1)<0.,-1.,1.)
        b=j.sum(q*wt[...,None],1)
        c=j.sum(dual[self.joint]*wt[...,None],1)
        r=1/length(b)[:,None]
        p=rot(b*r,self.raw)+2*prod(c*r,inv(b*r))[...,:3]
        return j.sum(p[self.indices]*self.coef[...,None],axis=1)
    def objectives(self,x,down=0.,mode=0):
        b,t,p,d,w,q,a=self.bones(x,down)
        targets=j.asarray([
            [[154,5,32],[180,-14,20],[211,-16,5]],
            [[189,89,-12],[204,70,-15],[210,44,-24]],
            [[216,96,-1],[233,72,-12],[234,44,-24]],
            [[239,82,12],[254,67,-4],[258,44,-24]],
            [[263,60,20],[281,47,14],[297,33,1]]]
        if self.right else [
            [[190,-51,-68],[179,-22,-40],[181,-14,-7]],
            [[275,-8,-62],[276,-7,-34],[277,-13,-12]],
            [[303,-26,-61],[305,-11,-43],[305,-12,-15]],
            [[302,-73,-36],[292,-75,-11],[269,-75,-2]],
            [[284,-92,-33],[281,-91,-15],[266,-93,-4]]],dtype=j.float64)
        if self.high:
            targets=targets.at[0].set(j.array([[151,8,30],[171,-15,17],[201,-16,2]]))
            targets=targets.at[4].set(j.array([[228,93,38],[243,82,31],[259,65,22]]))
        if self.bow:
            targets=targets.at[0].set(j.array([[161,-15,34],[189,-16,18],[213,-16,6]]))
            targets=targets.at[4].set(j.array([[214,84,34],[229,82,23],[246,69,15]]))
        if self.fold:
            targets=targets.at[3:].set(j.array([[[299,-46,-56],[301,-54,-57],[281,-60,-57]],[[282,-68,-51],[287,-75,-35],[269,-76,-15]]]))
        if self.right:
            targets=targets.at[1:4,:,1].add(-down*j.array([5.,10.,14.7955]))
        r=[err(p[:,1:],targets,j.array([14.,12.,11.])[:,None]),x[:3]*.72,x[3:6]*1.45]
        # Moderate abduction, a flexed PIP and no reverse distal bend.
        # Values are soft regularizers, not measurements of this player.
        deg=j.pi/180.
        ranges=j.asarray([[33,43,31,39,33,33]]+[[24,23,37,39,25,20]]*4)*deg
        r.append(.68*(a-self.params)/ranges)
        r.append(.78*(a[1:,3]*.57-a[1:,4])/(22*deg))
        r.append(.85*j.diff(a[1:,0])/(24*deg))
        r.append(.77*j.diff(a[1:,1])/(33*deg))
        r.append(.83*(a[1:,1]*self.sign+a[1:,5])/(41*deg))
        r.append(.81*j.diff(a[1:,5])/(32*deg))
        lo=j.asarray([[-110,-97,-56,-13,-17,-155]]+[[-47,-47,-18,-3,-7,-71]]*4)*deg
        hi=j.asarray([[35,100,92,95,80,155]]+[[47,47,99,110,82,71]]*4)*deg
        r.append(limit(a,lo,hi)/(4*deg))
        if self.right:
            delta=x[36:].reshape(3,5)
            r.append(delta*j.array([2,1.7,.94,.72,.74]))
            # The three fingertips descend along independent piston axes.
            t=self.key+j.array([0.,1.4-14.7955*down,-2.6])
            r.append(err(p[1:4,3],t,j.array([2.9,2.4,3.2]) if not mode else j.array([6,5,6])))
            r.append((p[1:4,2,1]-t[:,1]-22)/6.)
            r.append(limit(d[1:4,2,1],-.98,-.65)/.16)
            r.append((p[0,3]-targets[0,-1])/4.9)
            r.append(limit(p[0,1:,2],j.array([26.,16.,4.]),j.array([58.,34.,11.]))/3.)
            edge=j.array([.86,.74,.5])*p[0,1:,2]-j.array([.42,.68,.87])*p[0,1:,1]
            r.append(j.minimum(0.,edge-j.array([19.,19.7,15.6]))/1.33)
            r.append((p[4,3]-targets[4,-1])/5.4)
            if self.high:
                r.append(err(p[1:,0],[[162,64,2],[186,66,19],[206,64,35],[225,62,43]],10.5))
                r.append(limit(p[4,:,1],60.,96.)/2.7)
                r.append(limit(a[3,2]-a[4,2],-.47,.55)/.064)
                r.append(limit(a[3,0]-a[4,0],-.51,.02)/.048)
                r.append(limit(p[4,1,0],p[3,1,0]+4.,298.)/2.35)
                if self.bow:
                    r.append(err(p[1:,0],[[153,64,5],[177,65,24],[195,65,35],[208,57,46]],4.6))
                    r.append(limit(p[4,1:,1],69.,94.)/3.)
                    r.append((p[0,1]-j.array([161,-15,34]))/7.7)
                    r.append(limit(p[0,1:,1],-29.,-8.)/3.1)
                    r.append(limit(p[0,-1,0],208.,219.)/2.7)
            # Approaching from above, arch the proximal digit over
            # its neighbour. Keep the palm clear of the leadpipe.
            r.append(limit(p[1:4,1,1],74.-down*7.,103.)/4.)
            r.append(limit(p[1:4,0,2],6.,56.)/5.)
        else:
            if self.support:
                r.append(err(rot(q,self.forearm),[.28,.935,.18],.126))
                r.append(limit(a[3,4],-.14,1.15)/.063)
                r.append(limit(a[3,2],-.035,1.3)/.053)
                r.append(limit(a[4,3],.18,1.35)/.096)
            # Bridge the first-valve saddle and third-slide ring. A
            # useful thumb pad on the near rail, middle finger through
            # the ring. Nothing may enter the neighbouring leadpipe.
            axis=j.array([[181.,-14.82,-10.32],[305.,-10.2,-30.2]])
            distal=p[j.array([0,2]),3]
            tangent=d[j.array([0,2]),2]
            station=(distal[:,2]-axis[:,2])
            r.append(err((distal-axis)[:,:2]*tangent[:,2,None],station[:,None]*tangent[:,:2],j.array([[2.,2.],[1.,1.]])))
            r.append(err(distal,targets[j.array([0,2]),2],j.array([[4.,3.6,4.7],[3.1,4.,4.3]])))
            r.append(limit(tangent[:,2],.89,1.)/.062)
            r.append(limit(p[1,-1,0],273.,287.)/3.)
            r.append((p[1,3,1:]-j.array([-11.,-10.]))/5.)
            if self.fold:
                r.append(err(p[2,1],[305,-17,-71],7.8))
                r.append(limit(length(p[2,1:]-p[3,1:]),11.,[31.,44.,66.])/2.5)
                r.append(limit(p[3,3,0],283.5,301.)/2.6)
                r.append(limit(p[3,3,2],-54.,-42.3)/1.5)
                r.append(limit(a[3,3],0.,1.7)/.083)
                r.append(limit(a[4,2]-a[3,2],-.47,.46)/.045)
                r.append(limit(a[3,1]-a[4,1],-.16,.1)/.061)
        # Closest centreline distances between the five digits.
        samples=j.array([.33,.66,1.])
        centre=(p[:,:-1,None]+samples[None,None,:,None]*j.diff(p,axis=1)[:,:,None]).reshape(5,9,3)
        span=j.array([10.4,8.23,8.68,8.1,6.96])[:,None]*j.array([1.,1.,1.,1.,.98,.93,.89,.78,.49])
        I,J=np.triu_indices(5,1)
        dist=length(centre[I,:,None]-centre[J,None,:])
        r.append(j.minimum(0.,dist-span[I,:,None]-span[J,None,:])/1.83)
        return sumres(r)
    def rough(self,x):
        a=self.objectives(x,0)
        return j.concatenate([a,self.objectives(x,1)]) if self.right else a
    def guess(self,x=None):
        fn=jit(self.rough);deriv=jit(jax.jacfwd(self.rough))
        seed=self.seed if x is None else x
        r=least_squares(lambda y:np.array(fn(y)),seed,jac=lambda y:np.array(deriv(y)),max_nfev=170,xtol=.00002,ftol=.000003)
        print('Initial skeleton fit',r.cost,r.message,flush=True)
        return r.x
    def report(self,x,down=0.):
        b,t,p,v,w,q,a=self.bones(j.asarray(x),down)
        verts=np.asarray(self.surface(b,t))
        print('wrist',np.asarray(w).round(2),'rotation',np.round(Rotation.from_quat(q).as_rotvec(),2))
        for d in range(5):
            cloud=verts[self.tips[d]]
            print(d+1,np.round(p[d]).astype(int).tolist(),np.round(a[d]*180./j.pi).astype(int).tolist(),
                'tip',np.round(cloud.mean(0),1),'lowest',np.round(cloud[cloud[:,1].argmin()],1))
        print(flush=True)
    def pose(self,x):
        res={}
        for k in range(2 if self.right else 1):
            b,t,p,v,w,q,a=self.bones(j.asarray(x),k)
            poses=np.c_[b,t+rot(b,self.pivots),self.pivots].round(8).tolist()
            if not k:res['wrist']=poses[0]
            data=np.array(poses[1:]).reshape(5,3,10)
            if k:res['down']=data[1:4].tolist()
            else:res['up']=data.tolist()
        return res
    def write(self,x,name):
        res=self.pose(x)
        (WORK/(name+'.json')).write_text(json.dumps(res,separators=(',',':'))+'\n')
        np.save(WORK/(name+'.npy'),x)

def trilinear(field,point):
    pos=(point-j.array([92.,-110.,-64.]))*2.
    valid=j.all((pos>=0)&(pos<j.asarray(field.shape)-1),axis=-1)
    grid=j.floor(pos).astype(j.int32)
    edges=j.asarray(np.indices((2,2,2)).reshape(3,8).T,dtype=j.int32)
    corner=grid[:,None,:]+edges
    # Skip distant vertices instead of extending the texture at its edges.
    off=pos-grid
    factors=j.where(edges==0,1.-off[:,None,:],off[:,None,:])
    values=field[corner[...,0],corner[...,1],corner[...,2]]
    val=j.sum(j.prod(factors,axis=2)*values,axis=1)
    return j.where(valid,val,60.)

class Fit(Hand):
    def prepared(self):
        h=read()
        assert h['pitch']==.5 and h['origin']==[92,-110,-64]
        self.sdf=j.asarray(np.load(WORK/'grip-sdf.npy'))
        self.press=j.asarray([.04,.035,.04])
        self.compression=j.asarray([.085,.095,.08])
        self.board=j.asarray([0.,0.,0.])
        return self
    def normals(self,y):
        f=self.faces
        p=y[f]
        n=np.cross(p[:,2]-p[:,0],p[:,3]-p[:,1])
        out=np.zeros_like(y)
        for i in range(4):
            np.add.at(out,f[:,i],n)
        return out/np.maximum(np.linalg.norm(out,axis=-1,keepdims=True),1.e-8)
    def crossings(self,y,debug=False,margin=.48):
        # Generate supporting half-planes from both surfaces. Keep
        # proximal contacts at the web out of the collision problem.
        from scipy.spatial import cKDTree
        region=(self.label+2)//3
        if self.right:
            y=np.asarray(y).reshape(2,-1,3)
            active=np.vstack((region,region))
            active[1,(region==0)|(region==1)|(region==5)]=-1
        else:
            y=np.asarray(y).reshape(1,-1,3)
            active=region.copy()
        n=np.concatenate([self.normals(pts) for pts in y])
        raw=np.tile(self.rest_surface,(len(y),1))
        y=y.reshape(-1,3)
        active=active.ravel()
        I,J=cKDTree(y).query_pairs(5.5,output_type='ndarray').T
        select=(active[I]>=0)&(active[J]>=0)&(active[I]!=active[J])
        I,J=I[select],J[select]
        select=(np.linalg.norm(raw[I]-raw[J],axis=-1)>12)&((n[I]*n[J]).sum(1)<.24)
        I,J=I[select],J[select]
        direction=n[J]-n[I]
        direction/=np.maximum(np.linalg.norm(direction,axis=1,keepdims=True),.001)
        difference=y[I]-y[J]
        # Correct for curvature by retaining pairs near each other
        # tangentially. Deep intersections remain active to push out.
        separation=(direction*difference).sum(1)
        sq=np.maximum(0,(difference**2).sum(1)-separation**2)
        target=margin-.046*sq
        selected=(separation<target+1.1)&(sq<12)
        if debug:
            for a in range(5):
                for b in range(a+1,6):
                    choose=selected&(np.minimum(active[I],active[J])==a)&(np.maximum(active[I],active[J])==b)
                    if choose.any():
                        k=np.argmin(np.where(choose,separation-target,np.inf))
                        print(a,b,int(choose.sum()),'worst',round(separation[k],3),np.round(y[I[k]],1),np.round(y[J[k]],1),direction[k].round(2))
        h=2048
        data=np.zeros((h,6))
        order=np.argsort(np.where(selected,separation-target,np.inf))[:min(selected.sum(),h)]
        data[:len(order)]=np.c_[I,J,direction,target][order]
        return j.asarray(data)
    def cloud(self,x):
        def pose(u):
            b,t,*_=self.bones(x,u)
            return self.surface(b,t)
        return j.vstack((pose(0.),pose(1.))) if self.right else pose(0.)
    def values(self,x,down,field):
        b,t,p,d,w,q,a=self.bones(x,down)
        y=self.surface(b,t)
        distance=trilinear(field,y)
        base=square(self.objectives(x,down,1))
        intrusions=square(j.minimum(distance-.092,0.))*.87
        # Body contact at the saddle and finger ring, and against the
        # underside of the leadpipe. A compliant pad spreads the load.
        contact=0.
        keys=0.
        def touch(i,spot,radius=9.,separation=-.007):
            pts=y[self.pad[i]]
            r=length(pts-j.asarray(spot))
            gap=distance[self.pad[i]]
            return (j.min(gap+.23*j.maximum(0.,r-radius))-separation)**2
        if self.right:
            contact=touch(0,[203,-6,0],23.,.354)
            # A central collision constraint avoids trapping a tube
            # entirely inside the thumb during unconstrained fitting.
            lines=p[0,:-1,None]+j.linspace(0.,1.,16)[None,:,None]*j.diff(p[0],axis=0)[:,None]
            radial=length(lines[...,1:])
            soft=limit(radial,15.8,1.e3)
            intrusions+=square(soft)*.6
            if not self.high:contact+=touch(4,[298,30,0],8.)
            key=self.key-j.array([0.,14.7955*down,0.])
            # Upper envelope of the pearl, metal rim and the side of the button.
            for k in range(3):
                tip=y[self.tips[k+1]]-key[k]
                radius=j.sqrt(tip[:,0]**2+tip[:,2]**2+1.e-12)
                height=.47*j.maximum(0,1-radius/5.3)+.35*j.maximum(0,radius-6.97)
                h=tip[:,1]+height+2*j.maximum(0.,radius-7.4)
                top=j.min(h)
                pad=j.square(j.maximum(0.,1.8-h+top))
                mid=(pad@tip)/j.maximum(j.sum(pad),.001)
                keys+=square((mid[j.array([0,2])]-self.board[:2])/1.42)
                contact+=8.5*(top+self.press[k]+self.compression[k]*down)**2
                q=y-key[k]
                planar=length(q[:,[0,2]])
                side=j.maximum(planar-8.5,j.maximum(-7.1-q[:,1],q[:,1]-.008))
                stem=j.maximum(planar-3.4,j.maximum(-24.-q[:,1],q[:,1]+6.))
                keys+=.35*square(j.minimum(0.,side+.09))
                intrusions+=square(j.minimum(stem,.0))
        else:
            contact=touch(0,[181,-20,-11],13.)+touch(2,[305,-10.2,-30.2],12.)
            contact+=touch(1,[269,-13,-20],15.)
            contact+=touch(4,[269,-81,-18],23.)*.46
        return j.stack([base,keys,contact,intrusions]),y
    def combined(self,x,field,planes):
        out,p=self.values(x,0.,field)
        if self.right:
            b,q=self.values(x,1.,field)
            out=out+b
            p=j.concatenate([p,q],axis=0)
        dist=p[planes[:,0].astype(j.int32)]-p[planes[:,1].astype(j.int32)]
        short=j.minimum(0.,j.sum(dist*planes[:,2:5],axis=1)-planes[:,5])
        return j.append(out,.018*square(short))
    def run(self,x,schedule=None):
        if schedule is None:schedule=[([1,2,.6,.2,1],100),([1,3,3,1,3],100),([1,4,7,3,4],110),([1,5,45,13,15],120),([1,5,200,51,42],132),([1,6,680,98,97],161),([1,6,850,145,111],198)]
        def loss(y,w,field,planes):
            a=self.combined(y,field,planes)
            return j.dot(w,a),a
        fn=jit(value_and_grad(loss,has_aux=True))
        points=jit(self.cloud)
        since=time.time()
        for weights,steps in schedule:
            v=j.asarray(weights,dtype=j.float64)
            planes=self.crossings(np.asarray(points(j.asarray(x))))
            n=0
            def objective(z):
                nonlocal n
                ((val,details),diff)=fn(z,v,self.sdf,planes)
                if n==0 or n%200==0:
                    print('fit',round(time.time()-since,1),n,round(float(val),4),np.asarray(details).round(5),np.round(np.linalg.norm(diff),2),flush=True)
                n+=1
                return float(val),np.asarray(diff)
            y=minimize(objective,np.array(x),method='L-BFGS-B',jac=True,
                    options={'ftol':3.e-10,'gtol':3.e-5,'maxiter':steps,'maxcor':43,'maxls':40})
            x=y.x
            print('step',n,np.asarray(fn(x,v,self.sdf,planes)[0][1]).round(6),round(y.fun,4),y.message,flush=True)
        return x
    def check(self,x,down):
        b,t,*_=self.bones(j.asarray(x),down)
        y=self.surface(b,t)
        depth=np.asarray(trilinear(self.sdf,y))
        k=np.argmin(depth)
        print('Contact',int(down),depth.min().round(3),int((depth<0).sum()),'at',np.round(y[k],2),'bone',self.label[k])
        for i in range(5):
            mask=self.pad[i]
            k=mask[np.argmin(depth[mask])]
            print(i+1,'min',depth[k].round(3),'at',np.asarray(y[k]).round(1))
if __name__=='__main__':
    options=argparse.ArgumentParser()
    options.add_argument('side',choices=['L','R'])
    options.add_argument('name')
    options.add_argument('--start')
    options.add_argument('--posture',default='classic')
    options.add_argument('--guess',action='store_true')
    options.add_argument('--schedule',type=json.loads,default=None)
    args=options.parse_args()
    h=Fit(args.side,args.posture).prepared()
    x=h.guess() if not args.start else np.load(WORK/(args.start+'.npy'))
    if not args.guess:x=h.run(x,args.schedule)
    h.write(x,args.name)
    h.report(x)
    h.check(x,0.)
    if h.right:h.check(x,1.)
