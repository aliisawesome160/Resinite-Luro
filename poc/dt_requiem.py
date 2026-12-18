"""PS5 RE Requiem save reader. GPL-3.0. Adapted from kvasszn/ree-save-editor
3de477f, src/save/{mod,types,crypto/mandarin}.rs. Fixed PS5 game profile only.
Preserve all headers, field layout, unknown data, padding and original length.
"""
from struct import unpack_from, pack_into, pack
from cityhash import CityHash64
from mmh3 import hash as murmur
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

MASK = (1 << 64) - 1
MAX_BYTES = 16 * 1024 * 1024


def check(ok):
    if not ok:
        raise ValueError("Unsupported or damaged Requiem save")


def hash32(data):
    return murmur(data, 0xffffffff, signed=False)


def step(s):
    s = (s + 0x9e3779b97f4a7c15) & MASK
    s = ((s ^ (s >> 30)) * 0xbf58476d1ce4e5b9) & MASK
    s = ((s ^ (s >> 27)) * 0x94d049bb133111eb) & MASK
    return s ^ (s >> 31)


def blocks(data):
    check(156 < len(data) <= MAX_BYTES and data[:12] == pack('<4sII', b'DSSS', 2, 16))
    length, checksum = unpack_from('<QI', data, len(data)-12)
    check(0 < length < len(data) and hash32(data[:-4]) == checksum)
    sizes = []
    state = 0x61f6868699c14dfa
    for _ in range((length+16383)//16384):
        sizes.append((1+(state & 7))*16384)
        state = step(state)
    state = (state + (~394424879635983)) & MASK
    pos = 16
    for size in sizes:
        check(pos+528+size <= len(data)-140)
        stream = []
        for _ in range(544):
            state = step(state)
            stream.append(state)
        key = bytes(n & 255 for n in stream[:16])
        iv = bytes((n >> 8) & 255 for n in stream[:16])
        mask = int.from_bytes(bytes(n & 255 for n in stream[528:536]), 'little')
        yield pos, min(size,length), key, iv, mask
        pos += 528+size
        length -= size
        if length <= 0:
            break
    check(pos == len(data)-140 and length <= 0)


def payload(data, replacement=None):
    result = bytearray()
    out = bytearray(data)
    for pos, n, key, iv, mask in blocks(data):
        start = pos+528
        cipher = Cipher(algorithms.AES(key), modes.OFB(iv))
        chunk = cipher.decryptor().update(data[start:start+n])
        check(CityHash64(chunk) ^ mask == unpack_from('<Q', data, pos+512)[0])
        if replacement is not None:
            changed = bytes(replacement[len(result):len(result)+n])
            check(len(changed) == n)
            if chunk != changed:
                out[start:start+n] = cipher.encryptor().update(changed)
                pack_into('<Q', out, pos+512, CityHash64(changed) ^ mask)
        result.extend(chunk)
    if replacement is None:
        return result
    check(len(replacement) == len(result))
    pack_into('<I', out, len(out)-4, hash32(bytes(out[:-4])))
    return bytes(out)


class Reader:
    def __init__(self, data):
        self.data = data
        self.pos = 0
        self.fields = []
        self.count = 0

    def take(self, size, align=1):
        pos = ((self.pos+16+align-1) & -align)-16
        self.pos = pos+size
        check(self.pos <= len(self.data))
        return pos

    def word(self, align=4):
        return unpack_from('<I', self.data, self.take(4,align))[0]

    def scalar(self, path, kind, size):
        if kind == 15:
            self.take(self.word(4)*2)
            return
        check(0 < size <= 4096)
        pos = self.take(size,size)
        self.fields.append((path,kind,size,pos))

    def obj(self, path):
        check(len(path)<40)
        count, cls = self.word(), self.word()
        self.count += count+1
        check(self.count < 300000)
        for _ in range(count):
            field, kind = self.word(), self.word()
            child = path+((cls,field),)
            if kind == 17:
                self.obj(child)
            elif kind == 0xffffffff:
                typ, size, length, mode = self.word(4),self.word(),self.word(),self.word()
                check(mode in (0,1) and length <= MAX_BYTES)
                if mode == 1:
                    if self.data[self.pos:self.pos+4] == b'\xee\xff\xee\xff':
                        self.take(4+4*length)
                    for i in range(length):
                        self.obj(child+(i,))
                elif typ != 15:
                    check(size>0 and size<=4096)
                    if length:
                        if size & (size-1):
                            for _ in range(length):
                                self.take(size,size)
                        else:
                            self.take(size*length,size)
                else:
                    for _ in range(length):
                        self.scalar(child,typ,size)
            else:
                check(1 <= kind <= 16)
                self.scalar(child, kind, None if kind==15 else self.word(4))

    def parse(self):
        while self.pos < len(self.data)-7:
            self.word()
            self.obj(())
        return self.fields
