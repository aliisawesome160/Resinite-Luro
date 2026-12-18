"""Synthetic fixtures. JSAV helpers adapted 2026-12-17 from Save Garage test_money_cash.py.
Copyright (C) 2026 NotHGM. GPLv3 with additional terms in poc/garage/NOTICE.
"""
import base64
import sys
import unittest
from pathlib import Path
from poc.dt_requiem import blocks, hash32, CityHash64, Cipher, algorithms, modes
import json,struct
from poc.dt_game import process
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'poc'/'garage'))
import money as M,player,featurelib as fl
def container(sections):
 attrs=[{player.K_NAME:'0x%08x'%h,player.K_ATTRS:col('int_array',[15]*37)} for h in player.SET_NAME.values()]
 sections.append((player.CHAR,json.dumps({fl.CODE:{fl.key(player.CHAR):{player.K_SETS:attrs}}},separators=(',',':')).encode()))
 head=b'JSAV'+struct.pack('<III',0,len(sections),0)
 body=b''
 for key,txt in sections:
  head+=struct.pack('<IIIII',key,0,0,16+20*len(sections)+len(body),len(txt))
  body+=txt
 return head+body+bytes(400)

def col(kind, vals):
    return {'$content': kind, '$data': list(vals)}


def inventory(cash, bank=None):
    """One protagonist: a wallet's cash row, and a checking account with one money row when bank is given."""
    rows = [(100, 0, M.joaat('sp_player'), M.joaat('slotid_none'), 1)]
    parents = [100]
    if bank is not None:
        box, slot, _ = M.CHECKING_BOXES[1]                  # the 85,000 box
        rows += [(101, 0, M.joaat('bank_checking'), M.joaat('slotid_banks'), 1), (102, 1, box, M.BOX_SLOT, 1),
                 (200, 2, M.MONEY_CAT, slot, bank)]
        parents += [101, 102]
    rows.append((201, 0, M.MONEY_CAT, M.CASH_SLOT, cash))
    return {M.K_MAIN: {M.K_GUID: col('int64_array', [r[0] for r in rows]), M.K_PARENT: col('int_array', [r[1] for r in rows]),
                       M.K_ITEM: col('int_array', [r[2] for r in rows]), M.K_SLOT: col('int_array', [r[3] for r in rows]),
                       M.K_QTY: col('int64_array', [r[4] for r in rows]), M.K_FLAG: [False] * len(rows)},
            M.K_ITEMS: col('int_array', [(k << 4) | 1 for k in range(len(rows))]), M.K_PARENTS: col('int64_array', parents)}


def save(cash, banks=(None, None), stats=(), names=None, rows=None):
    """cash: (Lucia's, Jason's) wallet; stats: [(base index, owner, value)] in the int64 group, in that order, or with
    rows (a number of rows) [(row, base index, owner, value)], the other rows empty; names: the base-name table, or None
    for a save without one."""
    invs = [inventory(c, b) for c, b in zip(cash, banks)]
    inv_txt = json.dumps({'$0x7a47cb05': {'$0xd3f59a5e': {'$0x789bdd41': invs}}}, separators=(',', ':')).encode()
    if rows is not None:
        table = [(0, 0, 0)] * rows
        for r, base, owner, value in stats:
            table[r] = (base, owner, value)
        stats = table
    group = {'$0x92f37a48': col('int_array', [s[0] for s in stats]), '$0x4d20ff5b': col('int_array', [0] * len(stats)),
             '$0x46be9d78': col('int_array', [s[1] for s in stats]), '$0x450ce2f0': col('int64_array', [s[2] for s in stats])}
    root = {'$0x97232209': group}
    if names is not None:
        root.update({M.K_STAT_NAMES: list(names), '$0x592f1d24': [0], '$0xe93457ea': [0, M.joaat('charlucia'), M.joaat('charjason')]})
    st_txt = json.dumps({'$0x7a47cb05': {'$0x0635cbd9': root}}, separators=(',', ':')).encode()
    return container([(M.SEC_INV, inv_txt), (M.SEC_STAT, st_txt)])



def profile(valid=True):
    # Clear points and a locked customization record.
    body=struct.pack('<6IQ',0,1,0x187cd802,hash32('ClearPoint'),10,8,250)
    body+=struct.pack('<7I',0,3,0xce5ec358,hash32('BonusIDHash'),8,4,42)
    body+=struct.pack('<IIIB3x',hash32('Unlocked'),2,1,0)
    body+=struct.pack('<IIIB',hash32('IsValid'),2,1,valid)
    raw=bytearray(16+528+3*16384+140)
    struct.pack_into('<4sII',raw,0,b'DSSS',2,16)
    struct.pack_into('<Q',raw,len(raw)-12,len(body))
    def seal():
        struct.pack_into('<I',raw,len(raw)-4,hash32(bytes(raw[:-4])))
        return bytes(raw)
    (pos,n,key,iv,mask),=blocks(seal())
    raw[pos+528:pos+528+n]=Cipher(algorithms.AES(key),modes.OFB(iv)).encryptor().update(body)
    struct.pack_into('<Q',raw,pos+512,CityHash64(body)^mask)
    return seal()


class GameFields(unittest.TestCase):
    def test_profile(self):
        raw=profile()
        result=process(raw)
        first=result['fields'][0]
        self.assertEqual((first['label'],first['value']),('Clear points',250))
        change={first['id']:350}
        done=process(raw,change,result['digest'])
        updated=base64.b64decode(done['data'])
        self.assertEqual(len(updated),len(raw))
        self.assertEqual(process(updated)['fields'][0]['value'],350)
        for bad in [{first['id']:-1},{first['id']:True},{'unknown':1},{first['id']:10**14}]:
            self.assertRaises(ValueError,process,raw,bad,result['digest'])
        self.assertRaises(ValueError,process,updated,change,result['digest'])
        self.assertRaises(ValueError,process,raw[:600]+bytes([raw[600]^1])+raw[601:])

    def test_unlock(self):
        for valid in (False,True):
            raw=profile(valid)
            result=process(raw)
            item=result['fields'][1]
            self.assertEqual(item['readonly'],not valid)
            if valid:
                done=process(raw,{item['id']:1},result['digest'])
                self.assertEqual(done['fields'][1]['display'],'Unlocked')
            else:
                self.assertRaises(ValueError,process,raw,{item['id']:1},result['digest'])

    def test_story(self):
        raw=save((250,450),banks=(4000,None),stats=[(265,1,250),(265,2,450)])
        result=process(raw)
        self.assertEqual(len(result['fields']),19)
        changes={x['id']:x['value']+1 for x in result['fields']}
        updated=process(raw,changes,result['digest'])
        self.assertEqual(changes,{x['id']:x['value'] for x in updated['fields']})
        self.assertRaises(ValueError,process,raw,{'lucia-24':1},result['digest'])


if __name__=='__main__':
    unittest.main()
