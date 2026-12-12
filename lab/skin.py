from posture import *
from etudes import copper_song
from phasors import vector,summary_line
def choose(file='newskin',n=0):
    a,m=unpack(file)
    return a[np.argsort(merit(m))[n]]
def record(p,seed=45363,save=None,**options):
    x=copper_song(p,**options)
    y,z=synth(x,seed,True)
    if save:sf.write('lab/cache/'+save+'.wav',y,fs,subtype='PCM_24')
    return y,z
def compact(y,z):
    a=y.mean(1).astype(float)
    # short exposure. Identify multiple blooms, interruptions and pitch motion.
    rows=[]
    for i in np.arange(1.2,8.5,.24):
        b,e=round(i*fs),round((i+.21)*fs)
        q=a[b:e]; p=z[b:e]
        rms=db(q.std())
        f=pitch(*spectrum(p[:,4],fs))
        h=abs(np.fft.rfft(q*np.hanning(len(q))))**2
        c=np.sum(h*np.arange(len(h)))*fs/len(q)/h.sum()
        rows.append((i,rms,f,c,db(p[:,4].std())))
    r=np.array(rows)
    return r
def batch(file='newskin',n=8,prefix='soft',**options):
    cfg,m=unpack(file)
    ix=np.argsort(merit(m))[:n]
    def one(pair):
        i,j=pair
        y,z=record(cfg[j],save=prefix+str(i),**options)
        a=compact(y,z)
        valid=(a[:,4]>49.)
        return f'{i} {j} {abs(y).max():.2f} air {z[-1,12]:.2f} ' + ''.join(' .:;+=o0#@'[int(np.clip((v+59)/5.,0,9))] for v in a[:,1])+' | '+(
               ' '.join('%d'%round(x) for x in np.percentile(a[valid,2],[5,50,95])) if valid.any() else '—')
    with ThreadPoolExecutor(8) as pool:
        for message in pool.map(one,enumerate(ix)):print(message,flush=True)
if __name__=='__main__':batch(*sys.argv[1:])
