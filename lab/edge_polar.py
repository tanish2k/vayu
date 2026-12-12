"""Choose an onset path with room to vary. Score the harmonic competition
over a grid of frequency changes and independent hand states."""
from anacrusis import *
probes=[(625849,1.),(471104,.966),(123249,1.04),(71819,1.01),(491108,1.017),
        (72191,1.),(42843,.956),(481913,1.049),(80363,.969),(101111,1.034)]
def angles(n,d,x,steps=18,conditions=probes):
    z=np.tile(x,(steps+1,1))
    z[:,3]=np.clip(x[3]+np.linspace(-.085,.044,steps+1),-.15,.19)
    y=np.array([risk(n,d,z,*q) for q in conditions])
    return np.c_[z[:,3],y[:,:,0].T]
def evaluate(n=81,levels=np.arange(9)*.125,workers=4):
    x=unified(candidates()[3])
    def job(d):
        a=angles(n,d,x(d))
        np.save(dest/f'glide{n}-{d:.3f}',a)
        w=a[:,1:].max(1)
        print(d,('%04d'%round(a[0,0]*1e3)),*(min(9,round(v*.034)) for v in w),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,levels))
if __name__=='__main__':evaluate(workers=3)
