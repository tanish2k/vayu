"""Fit the five lobes of an adult atlas to the glass player.

Derived from Jakob Wasserthal, University Hospital Basel, TotalSegmentator
v3.0.0 (2026), https://doi.org/10.5281/zenodo.22688904 (CC BY 4.0).
https://creativecommons.org/licenses/by/4.0/
Wasserthal et al. 2023 https://doi.org/10.1148/ryai.230024
Changes include closing, regularization, fitting, decimation, the seam
field and construction of a synthetic conducting tree. This is visual
geometry for the simulation, unsuitable for patient measurements.
"""
import gzip
import hashlib
from pathlib import Path
import struct
import subprocess
import zlib
import fast_simplification
import nibabel as nib
import numpy as np
from scipy import ndimage as ndi
import trimesh
from skimage.measure import marching_cubes

root = Path(__file__).resolve().parents[2]
cache = root / 'lab/cache/vayu/atlas'
cache.mkdir(parents=True, exist_ok=True)
source = 'https://zenodo.org/records/22688904/files/Totalsegmentator_dataset_v300.zip'
digest = 'f9bc0d5f079fa7811b4c1f020fe6211a9e92e830a1bf184b9145813c54b2ab94'
parts = ['upper_lobe_left', 'lower_lobe_left', 'upper_lobe_right',
         'middle_lobe_right', 'lower_lobe_right']


def masks():
    # Read exactly five consecutive public labels. No CT intensities,
    # facial data or other organs are needed.
    path = cache / 's0315.lobes'
    if not path.exists():
        subprocess.run(['curl', '--fail', '--silent', '--show-error',
                        '--location', '--max-filesize', '350718', '--range',
                        '478846777-479197494', source, '--output', path], check=True)
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'Wrong atlas digest. Remove {path} and check the source.')
    i = 0
    for part in parts:
        header = struct.unpack_from('<4s5H3I2H', data, i)
        name = data[i + 30:i + 30 + header[-2]].decode()
        assert header[0] == b'PK\x03\x04' and header[3] == 8
        assert name.endswith('/segmentations/lung_' + part + '.nii.gz')
        start = i + 30 + header[-2] + header[-1]
        i = start + header[7]
        packet = zlib.decompress(data[start:i], -15)
        assert zlib.crc32(packet) == header[6]
        image = nib.as_closest_canonical(nib.Nifti1Image.from_bytes(gzip.decompress(packet)))
        assert np.allclose(image.header.get_zooms(), 1.5)
        yield np.asarray(image.dataobj) > 0
    assert i == len(data)


def registration(ijk, side):
    """Match the atlas to the seated chest. x is positive on player left."""
    i, j, k = np.asarray(ijk).T
    h = (k - 97.) / 199.
    x = side * (144. - i)
    z = j - 144.
    # Keep the mediastinum open and reserve space for the hilum.
    x = 1.375 * x + 8.8 * np.exp(-(x / 29)**2) + 1.
    y = 339 + 286 * h + 17 * np.sin(np.pi * h)
    top = np.exp(-((y - 610) / 49)**2)
    low = np.exp(-((y - 363) / 87)**2)
    z = 1.428 * z * (1 - .255 * low - .210 * top) + 20. - 19. * h**3 + 16. * (1. - h)**3
    x *= 1. - .132 * low - .057 * top
    x *= 1. - .069 * np.maximum(z/115,0)**2 * low
    z += 6 * np.exp(-((y - 437) / 115)**2) * np.minimum(z/64, 0)
    y += 9 * np.maximum(z/110, 0)**2 * low
    # The rib cage narrows beneath the axillae and again at the waist.
    pectoral = np.exp(-((y - 548) / 75)**2 - ((x - 108) / 53)**2)
    x *= 1. - .043 * low - .075 * pectoral * (side < 0)
    z -= 10 * np.exp(-((y - 398) / 44)**2) * np.clip(z / 113, 0, 2)**2
    z -= 4 * np.exp(-((y - 573) / 47)**2) * (side < 0)
    z -= 7.3 * np.exp(-((y - 492) / 86)**2) * np.maximum(-z/79,0)
    x -= 6.5 * np.exp(-((x - 52) / 37)**2 - ((y - 474) / 78)**2)
    # Adapt a supine outline to a seated, domed diaphragm.
    dome = np.exp(-((y - 342) / 90)**2)
    y += dome * (43 * np.exp(-((x - 13) / 54)**2) - 3.)
    y -= 4.0 * np.clip((y - 543) / 83, 0, 1)**2
    y -= 17 * np.exp(-((y - 412) / 58)**2 - ((x - 104) / 49)**2) * np.clip((z + 5) / 98, 0, 1)
    x += 5 * np.exp(-((y - 414) / 87)**2 - ((x - 7) / 31)**2)
    z -= 5 * np.exp(-((y - 519) / 48)**2 - ((x - 88) / 59)**2) * np.clip((z - 60) / 43, 0, 1)
    x *= 1. - .067 * np.exp(-((y - 392) / 43)**2 - ((z - 99) / 48)**2)
    z *= 1. - .044 * np.exp(-((y - 398) / 53)**2 - ((x - 96) / 39)**2)
    y -= 6 * np.exp(-((y - 410) / 67)**2 - ((x - 59) / 46)**2) * (side < 0)
    x -= 7.5 * np.exp(-((y - 502) / 35)**2 - ((x - 115) / 35)**2 - ((z - 80) / 33)**2) * (side < 0)
    x -= 3.6 * np.exp(-((y - 387) / 52)**2 - ((x - 134) / 30)**2)
    z -= 5.9 * np.exp(-((y - 439) / 90)**2 - ((x - 58) / 42)**2 - ((z + 32) / 47)**2) * (side < 0)
    # The inferior edge turns upward medially along the domes.
    y += (8. + 12. * (side < 0)) * np.exp(-((x - 29) / 59)**2 - ((y - 372) / 46)**2)
    x += 5. * np.exp(-((x - 18) / 37)**2 - ((y - 402) / 54)**2)
    x += 5.4 * np.exp(-((x - 107) / 44)**2 - ((y - 487) / 74)**2 - ((z + 10) / 78)**2) * (side < 0)
    z -= 3.5 * np.exp(-((x - 101) / 39)**2 - ((y - 421) / 30)**2 - ((z - 109) / 33)**2) * (side < 0)
    return np.column_stack([side * x, y, z])


def grid(side):
    path = cache / f'raw{side}.npz'
    if path.exists():
        return dict(np.load(path))
    layers = list(masks())
    if side > 0:
        layers = layers[:2]
    else:
        layers = layers[2:]
    union = np.logical_or.reduce(layers)
    b = ndi.find_objects(union, max_label=1)[0]
    offset = np.array([s.start for s in b]) - 9
    box = tuple(slice(o, s.stop + 9) for o, s in zip(offset, b))
    layers = [a[box] for a in layers]
    union = ndi.binary_closing(union[box], structure=ndi.generate_binary_structure(3, 2),
                               iterations=3)
    labels, _ = ndi.label(ndi.binary_fill_holes(union))
    union = labels == np.argmax(np.bincount(labels.ravel())[1:]) + 1
    field = ndi.gaussian_filter(union.astype('f'), 2.32)
    # Keep the two boundaries on the right separate, including
    # where the minor fissure joins the major one.
    labels = np.argmax(np.stack(layers), axis=0)
    mask = np.logical_or.reduce(layers)
    zones = labels[tuple(ndi.distance_transform_edt(~mask, return_indices=True,
                                                     return_distances=False))]
    def distance(region):
        d = ndi.distance_transform_edt(region) - ndi.distance_transform_edt(~region)
        return ndi.gaussian_filter(d.astype('f'), 2.2)
    major = distance(zones == len(layers) - 1)
    minor = distance(zones == 1) if side < 0 else np.full_like(major, 60)
    # Distances inside the hilum will guide the daughter branches.
    depth = ndi.distance_transform_edt(field > .5) - ndi.distance_transform_edt(field <= .5)
    data = dict(field=field, major=major, minor=minor, depth=depth.astype('f'),
                zones=zones.astype('u1'), offset=offset)
    np.savez(path, **data)
    return data


def pleura(data, side):
    path = cache / f'triangles{side}.npz'
    if not path.exists():
        points, triangles, *_ = marching_cubes(data['field'], .5, allow_degenerate=False)
        vertices, faces = fast_simplification.simplify(points.astype('d'), triangles,
                                                        target_count=26000, agg=5.)
        mesh = trimesh.Trimesh(vertices, faces)
        mesh.fix_normals()
        assert mesh.is_volume and mesh.euler_number == 2
        trimesh.smoothing.filter_taubin(mesh, lamb=.47, nu=.49, iterations=12)
        np.savez(path, vertices=mesh.vertices, faces=mesh.faces)
    obj = np.load(path)
    points = obj['vertices']
    x = registration(points + data['offset'], side)
    major = ndi.map_coordinates(data['major'], points.T, order=1) * 1.34
    minor = ndi.map_coordinates(data['minor'], points.T, order=1) * 1.34
    minor[major > 3] = -np.maximum(major[major > 3], 1)
    minor = np.where(major > -1, np.minimum(minor, -major), minor)
    mesh = trimesh.Trimesh(x, obj['faces'], process=False)
    mesh.fix_normals()
    groove = np.exp(-(major / 3.4)**2)
    if side < 0:
        groove = np.maximum(groove, np.exp(-(minor / 3.2)**2) * np.clip(-major / 5, 0, 1))
    mesh.vertices -= mesh.vertex_normals * (1.18 * groove[:, None])
    assert mesh.is_volume
    print('Left' if side > 0 else 'Right', round(mesh.volume / 1e6, 4), 'L',
          np.round(mesh.bounds).astype(int).tolist(), len(x))
    def fixed(a, factor=32):
        assert abs(a).max() * factor < 32767
        return np.rint(a * factor).astype('<i2')
    vertices = np.column_stack([fixed(mesh.vertices), fixed(major), fixed(minor)])
    faces = mesh.faces.astype('<u2')
    return struct.pack('<2I', len(vertices), len(faces)) + vertices.tobytes() + faces.tobytes()


def bronchi(data, side):
    """Volume-filling tree with explicit hilar, lobar and lingular splits.

    The geometry uses the spatial masks. Pressure and volume velocity
    are still supplied by the nine acoustically equivalent generations.
    """
    rng = np.random.default_rng(73474 + side)
    clouds = []
    for i in range(2 + int(side < 0)):
        ijk = np.argwhere((data['zones'] == i) & (data['depth'] > 5.25))
        draw = rng.choice(len(ijk), 12600, replace=False)
        clouds.append(registration(ijk[draw] + data['offset'], side))
    # In each hemisphere a breadth-first binary index 1..2047 places
    # a parent at i//2. Distances below are in millimetres.
    hubs = {
        -1: {1: [-12, 532, 25], 2: [-56, 537, 21], 3: [-50, 497, 10],
             4: [-65, 559, 4], 5: [-65, 544, 54],
             6: [-65, 494, 49], 7: [-53, 478, -6]},
        +1: {1: [39, 523, 20], 2: [62, 531, 40], 3: [67, 493, -2],
             4: [65, 554, 27], 5: [77, 508, 67]},
    }[side]
    root = np.array([0., 552., 29.])
    points = {0: root}
    route = np.zeros((2047, 8), '<i2')

    def unit(x):
        return x / max(1.e-8, np.linalg.norm(x))

    def grow(index, cloud, lobe=-1):
        parent = index // 2
        level = index.bit_length()
        p = points[parent]
        old = unit(p - points[parent // 2]) if parent else np.array([0., -1., 0.])
        if index in hubs:
            end = np.array(hubs[index], float)
        else:
            centre = cloud.mean(0)
            delta = centre - p
            # A daughter retains some of the momentum of the current
            # direction. Leave room for the next two bifurcations.
            length = np.clip(np.linalg.norm(delta), 1., 59.)
            r = .447 + .072 * rng.random()
            if level >= 8:
                r = (.535, .585, .64, .968)[level - 8]
            direct = unit(delta)
            turn = max(0., .20 - direct @ old) * .59
            end = p + length * r * unit(direct + turn * old)
        points[index] = end
        toward = unit(end - p)
        reach = np.linalg.norm(end - p)
        bend = unit(np.cross(toward, rng.normal(size=3)))
        steer = old - (old @ toward) * toward
        mid = p + .46 * (end - p) + reach * (.11 * steer + .048 * rng.uniform(-1, 1) * bend)
        route[index - 1] = [lobe, level, *np.rint(32 * mid), *np.rint(32 * end)]
        if level == 11:
            return
        if index == 1:
            grow(2, clouds[0], 0)
            grow(3, clouds[1], 1 if side > 0 else -1)
            return
        if index == 3 and side < 0:
            grow(6, clouds[1], 1)
            grow(7, clouds[2], 2)
            return
        centre = cloud.mean(0)
        v = unit(centre - end)
        spread = np.eye(3) - .71 * np.outer(v, v)
        _, axes = np.linalg.eigh(spread @ np.cov(cloud.T) @ spread)
        axis = axes[:, -1]
        # Fix the sign ambiguity of the principal axis.
        axis *= np.sign(axis[np.argmax(abs(axis))])
        if index == 2:
            # The left anterior-inferior region is the lingula.
            axis = np.array([0., -.21, 1.]) if side < 0 else np.array([.08, -1., .53])
        order = np.argsort(cloud @ axis)
        share = (.638 if side > 0 else .59) if index == 2 else rng.uniform(.44, .56)
        keep = 2**(10 - level)
        cut = min(len(cloud)-keep, max(keep, round(len(cloud) * share)))
        grow(2 * index, cloud[order[:cut]], lobe)
        grow(2 * index + 1, cloud[order[cut:]], lobe)

    grow(1, None)
    return route.tobytes()


def write():
    out = bytearray()
    for side in (-1, 1):
        data = grid(side)
        out += pleura(data, side)
        out += bronchi(data, side)
    file = root / 'vayu/art/lobes.gz'
    file.write_bytes(gzip.compress(out, compresslevel=9, mtime=0))
    print(f'{file.name} {file.stat().st_size / 1024:.1f} KiB')


if __name__ == '__main__':
    write()
