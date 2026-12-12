"""Sculpt and prepare a glass player. Source geometry and joint landmarks
from MakeHuman's MPFB2 CC0 asset collection. Coordinates in mm. +Y up, +Z
forward in the rest frame, player's right is -X. Only the head, upper body
and arms are used. See the art credits in VAYU.md.
"""
import numpy as np
import json, gzip, zipfile, io, urllib.request, os, re
from pathlib import Path
from collections import defaultdict, Counter
ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'lab/cache/vayu'
ART=ROOT/'vayu/art'
VERSION='3dd4b202ab5c2f1ac47e391d89302e0258ca3803'

def source():
    path=WORK/'mpfb.zip'
    if not path.exists():
        path.parent.mkdir(parents=True,exist_ok=True)
        urllib.request.urlretrieve(f'https://codeload.github.com/makehumancommunity/mpfb2/zip/{VERSION}',path)
    z=zipfile.ZipFile(path)
    prefix=z.namelist()[0]+'src/mpfb/data/'
    def file(name):
        b=z.read(prefix+name)
        if name.endswith('.gz'):return io.BytesIO(gzip.decompress(b))
        if name.endswith('.json'):return json.loads(b)
        return b.decode().splitlines()
    return file

def frame():
    file=source()
    p=[];faces=defaultdict(list)
    for line in file('3dobjs/base.obj'):
        parts=line.split()
        if not parts:continue
        if parts[0]=='v':p.append([float(x) for x in parts[1:]])
        if parts[0]=='g':group=parts[1]
        if parts[0]=='f':faces[group].append([int(k.split('/')[0])-1 for k in parts[1:]])
    p=np.array(p)
    def shape(name,f):
        data=file('targets/'+name+'.target.gz')
        if not data.getvalue().strip():return
        dx=np.loadtxt(data,ndmin=2)
        p[dx[:,0].astype(int)]+=f*dx[:,1:4]
    for a,w in [('caucasian',.6),('african',.24),('asian',.16)]:
        shape('macrodetails/'+a+'-male-young',w*.81)
        shape('macrodetails/'+a+'-male-old',w*.19)
    for age,u in [('young',.81),('old',.19)]:
        for muscles,v in [('max',.72),('average',.28)]:
            for weight,w in [('average',.87),('min',.13)]:
                part=f'male-{age}-{muscles}muscle-{weight}weight'
                shape('macrodetails/universal-'+part,u*v*w)
                shape('macrodetails/proportions/'+part+'-idealproportions',u*v*w*.32)
    shape('mouth/mouth-scale-horiz-decr',.1)
    shape('mouth/mouth-upperlip-volume-incr',.15)
    shape('mouth/mouth-lowerlip-volume-incr',.15)
    shape('mouth/mouth-angles-up',.1)
    p*=100
    f=np.array(faces['body'])
    rig=file('rigs/standard/rig.default.json')
    def landmark(rec):
        if rec['strategy']=='CUBE':ix=np.unique(faces[rec['cube_name']])
        if rec['strategy']=='VERTEX':ix=[rec['vertex_index']]
        if rec['strategy']=='MEAN':ix=rec['vertex_indices']
        return p[ix].mean(0)
    bones={k:np.array([landmark(v[a]) for a in ['head','tail']]) for k,v in rig.items()}
    w=file('rigs/standard/weights.default.json')['weights']
    weights={}
    for k,pairs in w.items():
        weights[k]=np.zeros(len(p))
        a=np.array(pairs).reshape(-1,2)
        weights[k][a[:,0].astype(int)]=a[:,1]
    return p,f,bones,weights

def show():
    p,f,b,w=frame()
    print(p[f].min((0,1)),p[f].max((0,1)),f.shape,f.max())
    for k,v in b.items():
        if k.endswith('.L') or any(k.startswith(name) for name in ('toe','tongue','levator','lowerleg','upperleg')):continue
        print('%-17s'%k, v[0].round(1),v[1].round(1),np.linalg.norm(v[1]-v[0]).round(1))


def ease(t):
    u=np.clip(t,0,1)
    return u*u*(3-2*u)

def sculpt(p,w):
    # Rotate the lids over the eyeball and soften the lower fold.
    p=p.copy()
    for side in ['R','L']:
        a=w['orbicularis03.'+side];c=w['orbicularis04.'+side]
        # Concentrate closure over the pupil. The canthi stay in place.
        x=np.abs(p[:,0])
        width=ease((x-17)/10)*ease((46-x)/12)
        t=(a*.371-c*.14)*width
        y,z=(p[:,1]-810.4),(p[:,2]-127.)
        p[:,1]=810.4+np.cos(t)*y-np.sin(t)*z
        p[:,2]=127.+np.cos(t)*z+np.sin(t)*y
    # Round the compressed opening. Meet the mouthpiece on the rim, with a
    # separate channel for the hidden lip surfaces within the cup.
    x,y,z=p.T
    u=np.abs(x);dist=np.hypot(x,y-739.5)
    tissue=ease((z-137)/15)*ease((25.-dist)/16.)
    z+=tissue*(157.-z)*.45+2.15*tissue*ease((10-dist)/4)
    # Gently reduce deltoid and waist bulk, retain the knuckles.
    p[:,0]*=1.-.046*ease((390.-u)/221.)*ease((657-y)/135.)
    return p
def skin(p,f,b,w):
    # Blend the relevant landmarks into a small set of rigid transforms.
    # Order is part of the format. See the matching joint array in player.ts.
    x,y,z=p.T
    arm=[]
    for side in ['R','L']:
        def take(k):return w[k+'.'+side].copy()
        hand=take('wrist')+sum(take('metacarpal%d'%i) for i in range(1,5))
        fingers=[take(f'finger{i}-{j}') for i in range(1,6) for j in range(1,4)]
        s=take('shoulder01');d=take('upperarm01');a=take('upperarm02')
        l=take('lowerarm01');m=take('lowerarm02')
        arm+=[s,d,a,l,m,hand,*fingers]
    trunk=np.clip(1-sum(arm),0,1)
    # Include the ears and chin, keep most of the base of the neck quiet.
    peel=ease((y-612+np.clip((z-18)*.57,-21,48))/123)
    neck=trunk*2*np.minimum(peel,1-peel)
    head=trunk*np.clip(2*peel-1,0,1)
    bones=np.stack([trunk-head-neck,neck,head,*arm],1)
    bones/=np.maximum(1e-9,bones.sum(1,keepdims=True))
    order=np.argsort(-bones,axis=1)[:,:4]
    influences=np.take_along_axis(bones,order,axis=1)
    influences/=influences.sum(axis=1,keepdims=True)
    # Hem runs inside the trousers.
    keep=(np.min(p[f,1],axis=1)>137)|(np.min(np.abs(p[f,0]),axis=1)>410)
    used,f=np.unique(f[keep].ravel(),return_inverse=True)
    # Store both original attachment points and their normalised weights.
    layout=np.c_[p[used],order[used],influences[used]]
    return layout,f.reshape(-1,4)

def reach(p,b,w):
    # Set the long bones independently of the finger and face proportions.
    # Carry the whole hand as a rigid patch and blend toward the shoulder.
    for side in ['R','L']:
        s,e,g=[b[k+'.'+side][0].copy() for k in ['upperarm01','lowerarm01','wrist']]
        u=(e-s)/np.linalg.norm(e-s)
        v=(g-e)/np.linalg.norm(g-e)
        j=sum(t for k,t in w.items() if k.endswith('.'+side) and re.search('arm|wrist|finger|metacarpal',k))
        r=(p-s)@u
        t=(p-e)@v
        scale=np.clip(j*1.2,0.,1.)
        m=np.clip((r-25)/211,0.,1.)
        n=np.clip((t-10)/221,0.,1.)*np.clip((r-90)/90,0,1)
        d,q=36*u,45*v
        # The distal edge of the forearm turns with the hand.
        nearWrist=np.linalg.norm(p-g,axis=1)<69
        n[nearWrist]=np.maximum(n[nearWrist],ease((t[nearWrist]-145)/75))
        p+=scale[:,None]*(m[:,None]*d+n[:,None]*q)
        for k,r in b.items():
            if k.endswith('.'+side):
                if re.search('wrist|finger|metacarpal',k):r+=d+q
                if 'lowerarm01' in k:r[0]+=d
    return p

def make():
    from grip import Hand
    p,f,b,w=frame()
    p=reach(p,b,w)
    fit=json.loads(Path(__file__).with_name('grasp.json').read_text())
    hands={s:Hand(s,q['posture']).pose(np.asarray(q['fit'])) for s,q in fit.items()}
    body=sculpt(p,w)
    data,idx=skin(body,f,b,w)
    pose=dict(hands=hands,arms={s:[b[name+'.'+s][0].round(6).tolist() for name in ['upperarm01','lowerarm01','wrist']] for s in 'RL'})
    pose.update(vertices=len(data),faces=len(idx))
    ART.mkdir(exist_ok=True,parents=True)
    (ART/'anatomy.json').write_text(json.dumps(pose,separators=(',',':'))+'\n')
    raw=data.astype('<f4').tobytes()+idx.astype('<u2').tobytes()
    (ART/'figure.gz').write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
    print('Figure',len(data),'points',len(idx),'patches')
if __name__=='__main__':make()

