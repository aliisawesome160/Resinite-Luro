# Luro adaptation, 2026-12-17. Selected local JSAV operations only. See NOTICE.
# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
import re
import featurelib as fl
CHAR, LOOKS = 0x22a87829, 0x9653b39d
K_SETS, K_NAME, K_ATTRS, K_PROFILE = '$0xdad204f6', '$0xacec22be', '$0x749dbb9e', '$0x177caa16'
K_REL, K_REL_CAP, K_REL_LOW, K_REL_LEVEL = '$0xab1347a3', '$0x41319109', '$0xe32a3fbf', '$0x650b110b'
K_REL_OFF, K_REL_LOCKED = '$0xa166f47a', '$0x5a51aa09'
K_OUTFITS, K_PARTS, K_ARMOUR, K_MAX, K_PART_FLAG, K_CACHED = ('$0x32fe6867', '$0x5e8a4ee1', '$0x45b925e3', '$0x9f8e2fa0',
                                                              '$0x8034969a', '$0x65be54f8')
# ActiveOutfitSlot, SavedOutfits, IncludedKits and KitName: the kits of the outfit a character has on
K_ACTIVE, K_SAVED, K_KITS, K_KIT = '$0x6a7e136d', '$0x05d6ce7c', '$0xfb5bb20d', '$0x65121749'
K_KIT_STATE, KIT_BASE = '$0x3eaddcd7', 0x44e21c90          # a kit's StateName; BASE is the state a worn garment's kit has
CHARACTERS = (('lucia', 'Lucia'), ('jason', 'Jason'))
NAME = dict(CHARACTERS)
SET_NAME = {'lucia': fl.joaat('lucia'), 'jason': fl.joaat('jason')}                     # attributeSet Name
N_ATTRS = 37
METER_SLOT, METER_FULL = 24, 100
SKILL_SLOTS = (9, 10, 13, 15, 19, 20, 35)
SKILL_MIN, SKILL_MAX = 1, 99
SKILL_CHOICES = (60, 99)         # the most the game wrote in any save checked; what GarlicSaves writes
_INT = re.compile(rb'-?(?:0|[1-9][0-9]*)')
_FLOAT = re.compile(rb'-?[0-9]+\.[0-9]+')
_HASH = re.compile(rb'"0x([0-9a-fA-F]{8})"')


# ---------------------------------------------------------------- finding the values
def _spans(t, s):
    """{key: (start, end)} of the object at s. A repeated key is a layout this module doesn't know."""
    m = fl.members(t, s)
    d = {k: (vs, ve) for k, vs, ve in m}
    if len(d) != len(m):
        raise fl.FeatureError('layout_changed')
    return d


def _hash_of(t, span):
    """A typed hash {"$data":"0x2fe5af54"} or a "0x…" string -> int, else None."""
    vs, ve = span
    if t[vs] == ord('{'):
        m = _spans(t, vs)
        if set(m) != {'$data'}:
            return None
        vs, ve = m['$data']
    g = _HASH.fullmatch(t[vs:ve])
    return int(g.group(1), 16) if g else None


def _root(t):
    s, _ = fl.walk(t, fl.CODE, fl.key(CHAR))
    return _spans(t, s)


def _sets(t, root):
    """{character: spans of its attribute set}. Exactly one set per character, or attributes_layout."""
    if K_SETS not in root or t[root[K_SETS][0]] != ord('['):
        raise fl.FeatureError('attributes_layout')
    who_of = {h: who for who, h in SET_NAME.items()}
    out = {}
    for es, _ in fl.elements(t, root[K_SETS][0]):
        if t[es] != ord('{'):
            raise fl.FeatureError('attributes_layout')
        m = _spans(t, es)
        who = who_of.get(_hash_of(t, m[K_NAME])) if K_NAME in m else None
        if who is None:
            continue                                   # a set for someone else is left alone
        if who in out:
            raise fl.FeatureError('attributes_layout')
        out[who] = m
    if set(out) != set(SET_NAME):
        raise fl.FeatureError('attributes_layout')
    return out


def _attributes(t, m):
    """(start of the int_array object, its 37 tokens), or attributes_layout."""
    if K_ATTRS not in m or t[m[K_ATTRS][0]] != ord('{'):
        raise fl.FeatureError('attributes_layout')
    obj = m[K_ATTRS][0]
    om = _spans(t, obj)
    if t[slice(*om.get('$content', (0, 0)))] != b'"int_array"':
        raise fl.FeatureError('attributes_layout')
    _, toks = fl.typed_values(t, obj)
    if len(toks) != N_ATTRS or not all(_INT.fullmatch(x) for x in toks):
        raise fl.FeatureError('attributes_layout')
    return obj, toks
