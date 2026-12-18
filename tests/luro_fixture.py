from pathlib import Path
import tempfile, json, hashlib, gzip
from poc.dt_console_manifest import publish_save, transfer_header, FORMAT
from poc.dt_luro import verify, inventory
from poc.dt_layout import payload_directory, entry_manifest
import cryptography, psutil
from cryptography.hazmat.primitives import cmac
from poc import dt_backend
import poc.dt_luro
root=Path(poc.dt_luro.__file__).parent.parent
compressed=root/'data/PS5_Titles.tsv.gz'
with (gzip.open(compressed,'rt',encoding='utf8') if compressed.exists() else (root/'data/PS5_Titles.tsv').open(encoding='utf8')) as titles:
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
    published=[]
    publish_save(p,stage,1,published=published)
    assert published==[dict(account=account,title=title,files=['sample.bin'])], published
    verify(p,key,user)
    def reject(*args):
        try: verify(*args)
        except (KeyError,ValueError,OSError): return
        raise AssertionError("unsafe approval")
    reject(profile('ABCDEF001122'),key,user)
    reject(p,key,'00000002')
    save=base/'Saves'/key/'sample.bin'
    save.write_bytes(b'changed')
    record=inventory(p,key,user)
    assert record['files'][target.name] == item['sha256']
    assert record['current'][target.name] == hashlib.sha256(b'changed').hexdigest()
    reject(p,key,user)
    # Generate real filtered upload metadata using a synthetic console profile.
    import sqlite3
    from contextlib import closing
    from poc.dt_console_upload import create_console_metadata
    from poc.dt_metadata import TEMPLATE
    with closing(sqlite3.connect(TEMPLATE)) as db:
        def blank(table):
            return {r[1]:0 if r[2]=='INTEGER' else '' for r in db.execute('pragma table_info('+table+')')}
        device=blank('device_info_tbl')
        owner=blank('user_info_tbl')
    owner.update(user_id=int(user,16),uuid=account)
    doc=json.loads((p/'manifest.json').read_text())
    doc['deviceInfo']=[device]
    doc['users'][user].update(userId=user,userInfo=owner)
    (p/'manifest.json').write_text(json.dumps(doc))
    create_console_metadata(base/'upload.db',user,base/'Saves',p,storage_root=base,storage_entries=[key],
                            manifest_output=base/'upload.json')
    staged=json.loads((base/'upload.json').read_text())
    assert len(staged)==1
    entry,=staged.values()
    staged_file,=entry['files']
    assert staged_file['sha256']==record['current'][target.name]
    assert staged_file['path']==source
    with closing(sqlite3.connect(base/'upload.db')) as db:
        for table in ['user_info_tbl','users_savedata_tbl','dir_entry_info_tbl']:
            assert db.execute('select count(*) from '+table).fetchone()[0]==1
    print('PASS: one owner, one staged entry, matching result hash and path')

    save.write_bytes(target.read_bytes())
    original=next(base.glob('Luro Backups/**/Original/sample.bin'))
    original.write_bytes(b'damaged')
    try: inventory(p,key,user)
    except ValueError: pass
    else: raise AssertionError('damaged original accepted')
    reject(p,key,user)
    print('PASS: publish, verify, console, owner, changed save and damaged original')
