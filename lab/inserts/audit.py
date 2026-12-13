"""Bound the actual float32 return in each bank and check field diagnostics."""
from pathlib import Path
import sys
import numpy as np
from scipy.signal import find_peaks
from modes import bound, modes, tail, channels, length, fs


def audit(folder, name):
    bank = np.fromfile(folder / (name+'.bank'), '<f4').astype(float)
    assert len(bank) == tail+(channels-1)*length+2*modes*(channels+1)
    assert np.isfinite(bank).all()
    rows = bank[tail+(channels-1)*length:].reshape(channels+1, 2, modes)
    z = rows[0, 0]+1j*rows[0, 1]
    active = z != 0
    assert active.any() and (rows[:, :, ~active] == 0).all()
    z = z[active]
    assert np.all((0 < abs(z)) & (abs(z) < 1))
    assert np.all((0 < np.angle(z)) & (np.angle(z)*fs/(2*np.pi) < 12800))
    assert np.max(-1/np.log(abs(z))/fs) < .0421
    assert np.max(-np.angle(z)/(2*np.log(abs(z)))) < 140.1
    peak, delta = bound(bank[:tail], z, rows[1][:, active].ravel())
    if peak+delta >= .9999:
        raise ValueError(f'Reflection bound violated for {name}')
    print(f'{name} • {len(z)} pairs • |R| ≤ {peak+delta:.8f}')
    wave = folder / (name+'.waves.npz')
    if wave.exists():
        diag = np.load(wave)['info']
        assert abs(diag[0]-1.) < 1e-9 and .98 < diag[1]+diag[2] < 1.000001
        assert diag[5] < 1e-9
        current = Path('engine/bell/mutes') / (name+'.bank')
        print('Exact match to checked bank' if current.read_bytes()==(folder/(name+'.bank')).read_bytes()
              else 'Coefficients differ. Check the mesh resolution, toolchain and BLAS before replacing.')


def peaks(folder):
    for name, low in [('release',None),('straight',144.5),('cup',144.),('harmon',156.)]:
        y = np.fromfile(folder/(name+'.z'), '<f4')
        assert len(y)==96*512 and np.max(abs(y))>0
        spectrum = np.abs(np.fft.rfft(y, 192000))[:2000]
        maxima = find_peaks(spectrum,prominence=.75)[0]/2
        extra = maxima[(maxima>120)&(maxima<185)]
        if low is None:
            assert not len(extra)
        else:
            assert len(extra)==1 and abs(extra[0]-low)<=1.0
        assert 75<maxima[0]<86
        assert (220<maxima[1 if low is None else 2]<245)
        print(name,'mouthpiece peaks (Hz)',*maxima[:7])


if __name__=='__main__':
    folder=Path(sys.argv[1] if len(sys.argv)>1 else 'engine/bell/mutes')
    for name in ('straight','cup','harmon'):
        audit(folder,name)
    if len(sys.argv)>2:
        peaks(Path(sys.argv[2]))
