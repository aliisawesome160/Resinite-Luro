"""Local named-field editor. Only mapped fields can be requested by the renderer."""
import base64
from datetime import datetime, timedelta

# Item IDs and conservative editing caps. See README for sources.
RESERVES = {
    'it40_00_000': ('Handgun ammo', 50),
    'it40_01_000': ('Shotgun shells', 15),
    'it40_02_000': ('Requiem ammo', 15),
    'it40_03_000': ('Machine gun ammo', 100),
    'it40_05_000': ('Rifle ammo', 10),
}
# Never infer capacity from a weapon's current load or from a nearby stack.
GUNS = {
    'it10_00_000': ('Matilda IMP', 'it40_00_000', 15),
    'it10_00_001': ('S&S M232', 'it40_00_000', 9),
    'it10_00_002': ('Silencer 9', 'it40_00_000', 10),
    'it10_00_003': ('B934', 'it40_00_000', 7),
    'it10_00_006': ('Alligator Snapper', 'it40_00_000', 9),
    'it10_02_000': ('Requiem', 'it40_02_000', 5),
}
ITEMS = {'it00_01_000':'Medical injector', 'it00_00_000':'Green herb',
         'it99_50_005':'Antique coin', 'it10_20_001':'Hatchet', 'it99_50_003':'Ink ribbon'}

import hashlib
import json
from pathlib import Path
import struct
import sys

HERE = Path(__file__).resolve().parent


def require(condition):
    if not condition:
        raise ValueError('Unrecognized save or invalid edit')


def requiem(raw, changes):
    from poc.dt_requiem import payload, Reader, hash32
    buf = payload(raw)
    labels = json.loads((HERE / 'dt_re9_labels.json').read_text())
    rows = {}
    for path, kind, size, offset in Reader(buf).parse():
        cls, key = path[-1]
        row = rows.setdefault((path[:-1], cls), {})
        row[key] = (kind, size, offset)
    players = {p[:3] for (p, cls), row in rows.items()
               if cls == 0x05cfdfb4 and hash32('_ConsumptionAmmoCount') in row}
    leon = {p[:3] for p,cls in rows if cls == 0x33d50742}
    fields = []
    options = {}
    selections = []

    def get(name, kind=8):
        k, size, off = row[hash32(name)]
        require(k == kind and size == {2:1, 7:4, 8:4, 10:8}[kind])
        return int.from_bytes(buf[off:off+size], 'little', signed=k == 7)

    def code(value):
        return labels.get(str(value), str(value))

    def add(name, group, label, detail, kind=7, maximum=None, minimum=0, **extras):
        value = get(name, kind)
        if not 0 <= value <= 2**53-1:
            return
        _, size, off = row[hash32(name)]
        key = 'r' + str(off)
        readonly = maximum is None or value > maximum or value < minimum
        fields.append(dict(id=key, group=group, label=label, detail=detail,
                           value=value, min=minimum, max=maximum, readonly=readonly, **extras))
        if key in changes:
            new = changes[key]
            require(not readonly and minimum <= new <= maximum)
            if 'options' in extras:
                require(str(new) in extras['options'])
            buf[off:off+size] = new.to_bytes(size, 'little')

    def linked(path, cls, name, kind):
        field = rows.get((path, cls), {}).get(hash32(name))
        if not field or field[:2] != (kind,4):
            return None
        off = field[2]
        return int.from_bytes(buf[off:off+4], 'little', signed=kind==7)

    def panel(path):
        return (len(path)==5 and path[1]==(0x3a83076c,hash32('_InventoryData'))
                and path[3]==(0x6dc40103,hash32('_PanelItems'))
                and type(path[2]) is int and type(path[4]) is int)

    for (p, cls), row in rows.items():
        if cls == 0x6dc40103:
            add('_Moneys','Money','Credits',f'Inventory {p[2]+1}',7,9999999)
        elif cls == 0x92470294:
            add('_SaveCount','Progress','Save count','Story',8)
            who = code(get('_ControlCharacterKindIdHash'))
            add('_ControlCharacterKindIdHash','Players','Controlled character','Character ID',8,
                display={'cp_A000':'Leon', 'cp_A100':'Grace'}.get(who, who))
            tick = row.get(hash32('_LastUpdatedTimeTicks'))
            if tick and tick[:2] == (9,8):
                ticks = struct.unpack_from('<q',buf,tick[2])[0]
                if 0 < ticks < 3155378976000000000:
                    date = datetime.min + timedelta(microseconds=ticks//10)
                    fields.append(dict(id='saved',group='Progress',label='Saved in game',detail='Save header',
                                       display=date.strftime('%Y-%m-%d %H:%M:%S'),readonly=True,value=ticks//10000000))
            if hash32('_IsNewGamePlus') in row:
                add('_IsNewGamePlus','Progress','New Game Plus','Story',2,
                    display='Yes' if get('_IsNewGamePlus',2) else 'No')
        elif cls in (0xe603ebf1,0x04896dda,0x05cfdfb4) and p[:3] in players:
            detail = ('Leon' if p[:3] in leon else 'Player') + f' / Record {p[2]}'
            if cls == 0xe603ebf1:
                limit = get('_CurrentMaxHP',7)
                if (limit > 0 and len(p)==5 and p[1]==(0xb3b29efb,hash32('_CharacterSaves'))
                        and p[3]==(0x9d98c4ce,hash32('_StructureDatas')) and get('_IsSetuped',2)==1):
                    add('_CurrentHP','Health','Current HP',detail,7,limit,1)
            elif cls == 0x04896dda:
                add('_ModelID','Players','Model ID',detail)
                add('_PresetID','Players','Preset ID',detail)
            else:
                add('_ConsumptionAmmoCount','History','Ammo used',detail,8)
        elif cls == 0x02b429d0:
            detail = code(get('_WeaponIDHash'))
            for name, label in [('_ShotCount','Shots fired'),('_EquipCount','Times equipped'),('_KilledCount','Kills')]:
                add(name,'History',label,detail+f' / Record {p[2]}',7)
        elif cls == 0xb00026aa:
            item = code(get('_ItemIDHash'))
            if not panel(p):
                continue
            detail = f'Inventory {p[2]+1} / Stack {p[4]+1}'
            if item in RESERVES:
                name, cap = RESERVES[item]
                add('_Stock','Ammo',name+' reserve',detail,7,cap,1)
            elif item in ('it00_01_000','it99_50_005'):
                add('_Stock','Supplies',ITEMS[item],detail,7,2 if item=='it00_01_000' else 9,1)
            else:
                name = GUNS[item][0] if item in GUNS else ITEMS.get(item,item)
                add('_Stock','Inventory',name,detail)
        elif (cls==0x491d1396 and len(p)==8 and panel(p[:5])
              and p[5:]==((0xb00026aa,hash32('_LoadingItems')),0,(0x6b8482e9,hash32('_AmountSaveData')))):
            gun = code(linked(p[:5],0xb00026aa,'_ItemIDHash',8))
            ammo = code(get('_ItemIDHash'))
            chamber = linked(p[:-1],0x6b8482e9,'_ChamberStock',7)
            if gun in GUNS and ammo==GUNS[gun][1] and chamber in (0,1):
                name, _, cap = GUNS[gun]
                detail = f'Inventory {p[2]+1} / Weapon {p[4]+1}'
                add('_Stock','Ammo',name+' loaded',detail,7,cap)
                if gun != 'it10_02_000':
                    row = rows[(p[:-1],0x6b8482e9)]
                    add('_ChamberStock','Ammo',name+' chamber',detail)
        elif cls == 0x187cd802:
            add('ClearPoint','Money','Clear points','System profile',10,9999999)
        elif cls == 0x66038d7e:
            selections.append((p,row))
        elif cls == 0xce5ec358:
            bonus = get('BonusIDHash')
            valid, owned = get('IsValid',2), get('Unlocked',2)
            require(valid in (0,1) and owned in (0,1))
            if valid and owned:
                options.setdefault(p[:-2],{})[str(bonus)] = code(bonus)
            state = 'Unavailable' if not valid else 'Unlocked' if owned else 'Locked'
            add('Unlocked','Customization',code(bonus),f'Set {p[2]+1}' if len(p)>2 else 'Customization',2,
                1 if valid and not owned else None, display=state, unlock=True)
        elif cls == 0x239d83eb:
            add('Received','Bonus shop',code(get('BonusIDHash')),'Shop record',2,
                display='Received' if get('Received',2) else 'Unclaimed')
    for p,row in selections:
        choices = options.get(p,{})
        current = get('SelectedIDHash')
        if str(current) in choices:
            add('SelectedIDHash','Loadout',f'Customization set {p[2]+1}','Unlocked choices',
                8, 0xffffffff, options=choices)
    priority = {'Health':0, 'Ammo':1, 'Supplies':2, 'Money':3}
    fields.sort(key=lambda f: (priority.get(f['group'],4), -f['value'] if f['group']=='Money' else 0))
    return fields, payload(raw,buf) if changes else raw


def gta(raw, changes):
    if str(HERE / 'garage') not in sys.path:
        sys.path.insert(0,str(HERE / 'garage'))
    import money
    import featurelib as fl
    import player
    require(raw[:4] == b'JSAV')
    n = sum(struct.unpack_from('<II',raw,8))
    end = 16+20*n
    require(0 < n <= 1024 and end <= len(raw))
    for i in range(n):
        start, length = struct.unpack_from('<II',raw,28+20*i)
        require(end <= start <= start+length <= len(raw))
        end = start+length
    require(end+4 <= len(raw) and not any(raw[end+4:]))
    fields, edits = [], []
    names = dict(cash='Cash',bank='Bank',savings='Family savings',stash='Stash')
    for item in money.scan(raw)['items']:
        kind, inv = item['kind'], item['inv']
        if kind not in names or item.get('experimental'):
            continue
        key = f'{kind}-{inv}-{item["idx"]}'
        value, limit = item['value'], min(item['max'],2147483647)
        require(0 <= value <= 2**53-1 and 0 <= limit <= 2**53-1)
        fields.append(dict(id=key,group='Money',label=names[kind],
                           detail={0:'Lucia',1:'Jason'}.get(inv,f'Inventory {inv+1}'),
                           value=value,min=0,max=limit,readonly=value>limit))
        if key in changes:
            require(value <= limit and 0 <= changes[key] <= limit)
            edits.append({**item,'stacks':False,'newValue':changes[key]})
    if edits:
        raw,_ = money.patch(raw,edits)
    save = fl.Save(raw)
    try:
        text = save.text(player.CHAR)
        sets = player._sets(text,player._root(text))
        attrs = {who:player._attributes(text,sets[who])[1] for who in sets}
    except (fl.FeatureError, money.SaveError, KeyError):
        return fields,raw
    changed = False
    for who,tokens in attrs.items():
        for i in (player.METER_SLOT,*player.SKILL_SLOTS):
            value = int(tokens[i])
            key = f'{who}-{i}'
            meter = i == player.METER_SLOT
            limit = 100 if meter else 99
            if not (0 if meter else 1) <= value <= limit:
                continue
            fields.append(dict(id=key,group='Players',label='Ability meter' if meter else f'Skill {i}',
                               detail=player.NAME[who],value=value,min=value,max=limit,readonly=value==limit))
            if key in changes:
                require(value < changes[key] <= limit)
                obj,_ = player._attributes(text,player._sets(text,player._root(text))[who])
                text = fl.typed_set(text,obj,i,tokens[i],b'%d'%changes[key])
                changed = True
    if changed:
        save.set_text(player.CHAR,text)
        raw = save.build()
    return fields,raw


def process(data, changes=None, digest=None):
    require(16 <= len(data) <= 8*1024*1024)
    read = {b'DSSS':requiem,b'JSAV':gta}[data[:4]]
    before = hashlib.sha256(data).hexdigest()
    if changes is not None:
        require(before == digest and type(changes) is dict and 0 < len(changes) <= 2048)
        require(all(type(x) is int for x in changes.values()))
    fields,out = read(data,changes or {})
    require(0 < len(fields) <= 4096 and len({f['id'] for f in fields}) == len(fields))
    result = dict(fields=fields,digest=before,game='Resident Evil Requiem' if read == requiem else 'Grand Theft Auto VI')
    if changes:
        expected = {f['id']:changes.get(f['id'],f['value']) for f in fields}
        require(changes.keys() <= expected.keys())
        updated = process(out)
        require(expected == {f['id']:f['value'] for f in updated['fields']})
        updated['data'] = base64.b64encode(out).decode()
        return updated
    return result


if __name__ == '__main__':
    try:
        req = json.loads(sys.stdin.buffer.read(12*1024*1024))
        print(json.dumps(process(base64.b64decode(req['data'],validate=True),req.get('changes'),req.get('digest'))))
    except Exception:
        print('{"unsupported":true}')
