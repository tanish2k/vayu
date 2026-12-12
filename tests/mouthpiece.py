"""Linear response of the exact 96 kHz bowl and a common terminal backbore."""
from receiver import *
from pathlib import Path
import json,sys
shape=[68.45,3.957,-.395]
def run():
    curves=compare(mid,*shape)
    def extract():
        return {k:{'peak_Hz':p[0][:5].round(1).tolist(),'dip_Hz':p[1][:5].round(1).tolist()}
                for k,c in curves.items() for p in [points(*c)]}
    s=extract()
    p=lambda n:np.r_[s[n]['peak_Hz'],s[n]['dip_Hz']]
    diff=abs(p('Distributed')/p('Analytic')-1.)
    print('Cylindrical approximation with distributed loss. Max error on first 5 peaks and dips %.2f%%'%(diff.max()*100))
    assert diff.max()<.011
    f=np.arange(1,12000)
    for k in [-.84,0.,.84]:
        q,x=observe({**mid,'curvature':k},n=12000)
        # Power-normalized scattering matrix. The experiment uses
        # volume velocity and the returning wave as independent inputs.
        (z,t),(h,r)=x[:,:,f]
        S=np.stack([(z-1)/(z+1),h/(z+1),2*t/(z+1),r-t*h/(z+1)],axis=-1).reshape(-1,2,2)
        peak=np.linalg.svd(S,compute_uv=False).max()
        print('shape',k,'cup depth (mm)',q[12,0]*1000,'max singular value',peak)
        assert peak<=1.0001
    if '--measured' in sys.argv:
        curves.update(document())
        show(curves)
        Path('docs/results/mouthpiece.json').write_text(json.dumps({
            'assumed_backbore_length_mm_end_radius_mm_curvature':shape,'test':mid,**extract()
        },indent=2)+'\n')
if __name__=='__main__':run()
