"""Optional retrieval of the unmodified CC0 maps. Keep URLs and authors with the assets."""
import json,subprocess,hashlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
root=Path(__file__).resolve().parents[2]
folder=root/'lab/cache/vayu'
def curl(url):
    return subprocess.check_output(['curl','--retry','2','-fsSL','--user-agent','VayuStudio/0.1',url])
def read(id):
    return json.loads(curl('https://api.polyhaven.com/files/'+id))
def fetch(item):
    name,fields=item
    info=read(name)
    for field in fields.split():
        kind,size=field.split(':') if ':' in field else (field,'1k')
        spec=info[kind][size]['jpg']
        file=folder/spec['url'].split('/')[-1]
        if not file.exists():
            data=curl(spec['url'])
            if hashlib.md5(data).hexdigest()!=spec['md5']:raise ValueError(spec['url'])
            file.write_bytes(data)
        print(file.name,file.stat().st_size)
if __name__=='__main__':
    names={'brown_leather':'Diffuse nor_gl arm','fabric_leather_01':'Diffuse nor_gl','grey_plaster_02':'Diffuse nor_gl','smoked_walnut_veneer':'Diffuse','herringbone_parquet':'Diffuse:2k nor_gl arm','poly_wool_herringbone':'Diffuse nor_gl'}
    folder.mkdir(parents=True,exist_ok=True)
    with ThreadPoolExecutor(3) as pool:list(pool.map(fetch,names.items()))
