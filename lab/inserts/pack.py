"""Pack frozen little-endian coefficients into the experimental WASM build.
Only the standard library is needed when the meshes have already been solved.
"""
from pathlib import Path
import math
import struct
import sys

names = ("straight", "cup", "harmon")
size = 28864 + 2 * 48 * 65
root = Path(sys.argv[1] if len(sys.argv)>1 else 'engine/bell/mutes')
with open('build/inserts/Inserts.inc', 'w') as out:
    out.write('alignas(16) static constexpr float inserts[3][Bell::size+Bell::Cavity::size]={\n')
    for kind in names:
        v=struct.unpack('<%df'%size, (root/(kind+'.bank')).read_bytes())
        if not all(map(math.isfinite,v)): raise ValueError(kind)
        out.write('{\n')
        for start in range(0,size,12):
            out.write(''.join(float(x).hex()+'f,' for x in v[start:start+12])+'\n')
        out.write('},\n')
    out.write('};\n')
