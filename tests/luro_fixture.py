from pathlib import Path
import tempfile, json, hashlib, gzip
from poc.dt_console_manifest import publish_save, transfer_header, FORMAT
from poc.dt_luro import verify
from poc.dt_layout import payload_directory, entry_manifest
import cryptography, psutil
from cryptography.hazmat.primitives import cmac
from poc import dt_backend
import poc.dt_luro
root=Path(poc.dt_luro.__file__).parent.parent
with gzip.open(root/'data/PS5_Titles.tsv.gz','rt',encoding='utf8') as titles:
    title=next(line.split('_')[0] for line in titles if line.split('\t')[2].lower()=='resident evil requiem')
with tempfile.TemporaryDirectory() as td:
    base=Path(td)
    user='00000001'
    account='1234567800001234'
    def profile(host):
        p=base/'Transfer-Metadata'/host
        p.mkdir(parents=True)
        (p/'manifest.json').write_text(json.dumps(dict(format=FORMAT,version=2,consoleId=host,users={user:dict(accountId=account)},deviceInfo=[])))
        return p
    p=profile('AABBCCDDEEFF')
    key=f'{account}/{title}'
    stage=base/'stage'
    source=f'/user/home/{user}/savedata_prospero/{title}/sample.bin'
    target=payload_directory(stage,1,source)/'sample.bin'
    target.parent.mkdir(parents=True)
    target.write_bytes(b'synthetic fixture')
    manifest=entry_manifest(stage,1,for_write=True)
    manifest.parent.mkdir(parents=True)
    item=dict(path=source,file=target.name,size=target.stat().st_size,sha256=hashlib.sha256(target.read_bytes()).hexdigest())
    final=transfer_header(1,final=True)
    manifest.write_text(json.dumps({'1':dict(files=[item],final_header=final if isinstance(final,str) else final.hex())}))
    publish_save(p,stage,1)
    verify(p,key,user)
    def reject(*args):
        try: verify(*args)
        except (KeyError,ValueError,OSError): return
        raise AssertionError("unsafe approval")
    reject(profile('ABCDEF001122'),key,user)
    reject(p,key,'00000002')
    save=base/'Saves'/key/'sample.bin'
    save.write_bytes(b'changed')
    reject(p,key,user)
    save.write_bytes(target.read_bytes())
    original=next(base.glob('Luro Backups/**/Original/sample.bin'))
    original.write_bytes(b'damaged')
    reject(p,key,user)
    print('PASS: publish, verify, console, owner, changed save and damaged original')
