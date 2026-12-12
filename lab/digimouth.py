"""Offline comparison only. Read the open DigiMouth 2026 zip without unzipping
it into the project. No row in these measurements is played back by Sotto.
https://doi.org/10.5281/zenodo.18679877  CC BY 4.0. See docs/DigiMouth.md.
"""
import numpy as np
import soundfile as sf
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import hashlib,zipfile,csv,json,io,sys,os
from scipy import signal
from scipy.ndimage import gaussian_filter1d as smooth
from functools import lru_cache

root=Path('lab/cache')
source=root/'brass-source.zip'
work=root/'trials'
url='https://zenodo.org/api/records/18679877/files/Trombone%20Performance%20Dataset.zip/content'
def verify():
    with source.open('rb') as f:
        if hashlib.file_digest(f,'md5').hexdigest()!='0441e1dcc018405e43b998ebe21a572d':
            raise ValueError('Checksum mismatch in '+str(source))
@lru_cache(1)
def catalog():
    with zipfile.ZipFile(source) as z:
        paths=[n for n in z.namelist() if not n.endswith('/')]
        trials=sorted([n for n in paths if '/03_audio_recordings/' in n and n.endswith('.wav')])
        meta=next(k for k in paths if k.endswith('note_attributes_trb.csv'))
        notes={r['partID']:r for r in table(z,meta)}
        links=[]
        for n in trials:
            key=Path(n).stem
            matches=lambda num:next(p for p in paths if '/'+num+'_' in p and key in p)
            links.append((matches('02'),n,matches('04')))
        return links,notes
def table(z,path):
    return csv.DictReader(io.StringIO(z.read(path).decode('utf-8-sig')))
def batch(fn,n=6,items=None):
    with ThreadPoolExecutor(n) as p:
        return list(p.map(fn,range(len(catalog()[0])) if items is None else items))
def process(i):
    files,notes=catalog()
    sensor,wave,events=files[i]
    with zipfile.ZipFile(source) as z:
        audio=sf.SoundFile(io.BytesIO(z.read(wave)))
        rate=audio.samplerate
        samples=audio.read(dtype='float32',always_2d=True).mean(axis=1)
        r=np.loadtxt(z.open(sensor),skiprows=1,delimiter=',',dtype=[('v','f8',(7,)),('id','S14')])
        # A few trials have coarse millisecond timestamps, with more than
        # one sample in the same millisecond. Interpolate between unique stamps.
        t=r['v'][:,6]*1.e-6
        if np.any(np.diff(t)<0):raise ValueError('time reversal')
        if np.any(np.diff(t)==0):
            j=np.flatnonzero(np.r_[True,np.diff(t)>0])
            t=np.interp(np.arange(len(t)),j,t[j])
        ids=r['id']
        changes=np.flatnonzero(np.r_[True,ids[1:]!=ids[:-1],True])
        spans={}
        for a,b in zip(changes,changes[1:]):
            name=ids[a].decode().strip('"')
            if name not in notes or b-a<14:continue
            spans[name]=(t[a],t[b-1])
        obs=[]
        for item in table(z,events):
            k=item['noteID']
            if k not in spans:continue
            first=float(item['start']);dur=float(item['duration']);pitch=float(item['pitch'])
            left,right=spans[k]
            if not np.isfinite((first,dur,pitch)).all():continue
            obs.append(dict(id=k,sensor=left,duration=dur,end=right,time=first,key=int(round(pitch))))
        # Do not resample the sensor suite at the audio rate. Keep the
        # pressure headroom and the separate timebase for each channel.
        np.save(work/('%02d-v.npy'%i),r['v'][:,:6].astype('float32'))
        np.save(work/('%02d-t.npy'%i),t)
        np.save(work/('%02d-y.npy'%i),samples)
        (work/('%02d.json'%i)).write_text(json.dumps(dict(fs=rate,events=obs)))
        off=np.array([o['sensor']-o['time'] for o in obs])
        return (i,len(spans),len(obs),int(len(t)/t[-1]),rate,*np.round([np.min(off),np.max(off),np.median(off)],4))
def trial(i):
    meta=json.loads((work/('%02d.json'%i)).read_text())
    t,v,y=[np.load(work/('%02d-%s.npy'%(i,k)),mmap_mode='r') for k in 'tvy']
    return t,v,y,meta['fs'],meta['events']
def prepare():
    verify()
    work.mkdir(exist_ok=True)
    for row in batch(process,5):print(*row)
if __name__=='__main__':prepare()
