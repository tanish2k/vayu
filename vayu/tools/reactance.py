"""Test C++ impulse responses and their interior probes against the 3D FEM."""
from scatter import fields,readings,data,rate,np,out
test=np.memmap(out.parent/'test-cavity.bin',dtype=np.float64,mode='r',shape=(9,2,32768,14))
freq=np.fft.rfftfreq(test.shape[2],1/rate)[1:6464:9]
limits=[2300,7700,12000,15000]
errors=[]
for i,pair in enumerate(test):
    q=data(i,.35)
    actual=np.fft.rfft(pair,axis=1)[:,1:6464:9].transpose(1,2,0)
    target=fields(q,freq)[0]
    point=readings(q,freq)
    delta=abs(actual[:,0:2]-target)
    here=abs(actual[:,2:point.shape[1]+2]-point)
    # Independent checks for both drive directions and all four
    # scattering terms. The ports need not have equal reflections.
    unity=actual[:,:2]
    power=unity.conj().transpose(0,2,1)@unity-np.eye(2)
    reciprocity=np.max(abs(unity[:,0,1]-unity[:,1,0]))
    assert np.max(abs(power))<1.e-9 and reciprocity<1.e-9
    errors.append([[np.max(a[freq<f]) for f in limits] for a in (delta,here[:,::2],here[:,1::2])])
peak=np.max(errors,axis=0)
print('Hz',limits)
print('S, P, U peak error',peak.round(6))
assert peak[0,2]<.003 and peak[1:,2].max()<.01
