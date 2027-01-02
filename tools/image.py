#!/usr/bin/env python3
"""Puts the machine as it is after loading the library into the program (see image.blood): image.py <program> [where Node's library lies]
It is made twice. The program lies somewhere else each time, so what differs by just that much points into the program."""
import os, struct, subprocess, sys, tempfile, time
exe = os.path.realpath(sys.argv[1]); b = open(exe, "rb").read()
KINDS = ("malloc", "free", "realloc", "calloc", "posix_memalign")
def elf_slots(b):
    phoff, n = struct.unpack_from("<Q", b, 32)[0], struct.unpack_from("<H", b, 56)[0]; segs = [struct.unpack_from("<IIQQQQQQ", b, phoff + 56 * i) for i in range(n)]
    at = lambda v: next(s[2] + v - s[3] for s in segs if s[0] == 1 and s[3] <= v < s[3] + s[5])
    dyn = next(s for s in segs if s[0] == 2); tags = {}
    for i in range(dyn[5] // 16): t, v = struct.unpack_from("<QQ", b, dyn[2] + 16 * i); tags.setdefault(t, v)
    out = []
    for table, size in ((7, 8), (23, 2)):
        if table in tags:
            for i in range(tags[size] // 24):
                where, info, _ = struct.unpack_from("<QQq", b, at(tags[table]) + 24 * i); sym = info >> 32
                if sym:
                    name = at(tags[5]) + struct.unpack_from("<I", b, at(tags[6]) + 24 * sym)[0]; name = b[name:b.index(b"\0", name)].decode()
                    if name in KINDS: out.append((KINDS.index(name), where))
    return out
slots = elf_slots(b); assert not any(b[10:14]), "there is an image already"
def key_of(pid):
    # What the C library turns the addresses kept by `setjmp` into something else with, in this run: the second of two numbers the system gives to it at the start.
    # It may not have become the other program yet, or not have been given them.
    for _ in range(4000):
        try:
            if os.path.realpath(f"/proc/{pid}/exe") == exe:
                aux = open(f"/proc/{pid}/auxv", "rb").read(); at = next((v for t, v in struct.iter_unpack("<QQ", aux[:len(aux) // 16 * 16]) if t == 25), 0)
                if at:
                    with open(f"/proc/{pid}/mem", "rb") as m: m.seek(at + 8); return struct.unpack("<Q", m.read(8))[0]
        except (OSError, struct.error): pass
        time.sleep(0.0002)
    return None
keys = []
def make():
    with tempfile.NamedTemporaryFile() as f:
        c = subprocess.Popen([exe, *(["--node-image", sys.argv[2]] if len(sys.argv) > 2 else ["--image"]), f.name, *(str(x) for s in slots for x in s)], env={"BLOOD_RT_NOCACHE": "1"}, cwd="/"); keys.append(key_of(c.pid)); assert c.wait() == 0; d = open(f.name, "rb").read()
    base, top, stack = struct.unpack_from("<QQQ", d); at, pieces = 24, {}
    while at < len(d): off, n = struct.unpack_from("<QQ", d, at); pieces[off] = d[at + 16:at + 16 + n]; at += 16 + n
    return base, top, pieces, stack >> 32, stack
plain = lambda v: (v >> 17 | v << 47) & (1 << 64) - 1
# The first to read the library's files changes the time each was last read at, which the next ones are told.
make(); keys.clear()
began = int(time.time()); one = make(); two = make()
# With the same upper half in both, a whole address could not be told from what has only the lower half of one.
while two[0] >> 32 == one[0] >> 32: two = make()
keys = (keys[0], keys[-1]); hidden = lambda p, q: None not in keys and all(1 << 32 < plain(v) ^ k < 1 << 47 for v, k in zip((p, q), keys))
assert one[1] == two[1] and [(k, len(v)) for k, v in one[2].items()] == [(k, len(v)) for k, v in two[2].items()], "two runs were not alike"
places, body, left, lows, shift, guards, halves, askew, thirds, pairs = [], [], [], [], two[0] - one[0], 0, 0, set(), set(), set()
for off, x in one[2].items():
    y = two[2][off]; x = bytearray(x)
    if x != y:
        a, c = struct.unpack(f"<{len(x) // 8}Q", x), struct.unpack(f"<{len(y) // 8}Q", y)
        for i, (p, q) in enumerate(zip(a, c)):
            if p == q: continue
            # The time in seconds, where one of the two ran into the next.
            if all(began <= v <= time.time() + 1 for v in (p, q)): struct.pack_into("<Q", x, 8 * i, 0); continue
            # The addresses of the C library's functions stand at the beginning and are written anew at every start.
            if off == 0 and i < 4: struct.pack_into("<Q", x, 8 * i, 0); continue
            # A small field and, behind it, half of some address, be it of a library: the field is the same in both runs, and stays. A whole address would differ there.
            if q - p != shift and (q ^ p) & 0xffffffff == 0: struct.pack_into("<Q", x, 8 * i, int.from_bytes(bytes(s if s == t else 0 for s, t in zip(p.to_bytes(8, "little"), q.to_bytes(8, "little"))), "little")); halves += 1; continue
            # Between small fields there may be anything, such as half of an address on the stack or in the program. A whole address would differ in its lower bytes too.
            if q - p != shift and (q ^ p) & 0xffffff == 0 and p >> 32 in (one[3], one[0] >> 32, one[0] + len(b) >> 32) and q >> 32 in (two[3], two[0] >> 32, two[0] + len(b) >> 32): struct.pack_into("<Q", x, 8 * i, int.from_bytes(bytes(s if s == t else 0 for s, t in zip(p.to_bytes(8, "little"), q.to_bytes(8, "little"))), "little")); continue
            # Or the lower half of an address on the stack, before a small field that is the same.
            if q - p != shift and p >> 32 == q >> 32 < 1 << 20 and abs((p & 0xffffffff) - (one[4] & 0xffffffff)) < 1 << 20 and abs((q & 0xffffffff) - (two[4] & 0xffffffff)) < 1 << 20: struct.pack_into("<Q", x, 8 * i, p >> 32 << 32); continue
            # Or a single byte of one, the first or the second.
            if q - p != shift and all(s == t or s in one[0].to_bytes(6, "big")[:2] and t in two[0].to_bytes(6, "big")[:2] for s, t in zip(p.to_bytes(8, "little"), q.to_bytes(8, "little"))): struct.pack_into("<Q", x, 8 * i, int.from_bytes(bytes(s if s == t else 0 for s, t in zip(p.to_bytes(8, "little"), q.to_bytes(8, "little"))), "little")); continue
            # A value that is only its first byte (undefined, null, a hole) may have an address on the stack in the others.
            if q - p != shift and p & 255 == q & 255 and p & 255 in (0, 1, 9) and p >> 48 == q >> 48 and p >> 32 & 0xffff == one[3] and q >> 32 & 0xffff == two[3]: struct.pack_into("<Q", x, 8 * i, int.from_bytes(bytes(s if s == t else 0 for s, t in zip(p.to_bytes(8, "little"), q.to_bytes(8, "little"))), "little")); continue
            # The same with the upper half of such an address right behind that byte.
            if q - p != shift and p & 255 == q & 255 and p & 255 in (0, 1, 9) and p >> 40 == q >> 40 and abs((p >> 8 & 0xffffffff) - (one[4] >> 16)) < 64 and abs((q >> 8 & 0xffffffff) - (two[4] >> 16)) < 64: struct.pack_into("<Q", x, 8 * i, p & ~0xffffffff00); continue
            # Or all six bytes of an address on the stack, before one or two that are the same.
            if q - p != shift and p >> 48 == q >> 48 != 0 and all(abs((v & (1 << 48) - 1) - at) < 1 << 20 for v, at in ((p, one[4]), (q, two[4]))): struct.pack_into("<Q", x, 8 * i, p >> 48 << 48); continue
            # Or the lower half of such an address, two bytes that are the same and two of something else that differ: a whole address has nothing there.
            if q - p != shift and p >> 48 != q >> 48 and p >> 32 & 0xffff == q >> 32 & 0xffff and all(abs((v & 0xffffffff) - (at & 0xffffffff)) < 1 << 20 for v, at in ((p, one[4]), (q, two[4]))): struct.pack_into("<Q", x, 8 * i, p & 0xffff << 32); continue
            # What a field without a value has in it may be left from the stack, or point into a library. Nothing refers to those of a run that is over.
            if p >> 40 in (0x7e, 0x7f) and q >> 40 in (0x7e, 0x7f) and q - p != shift: struct.pack_into("<Q", x, 8 * i, 0); continue
            # Or be one of two addresses next to each other as `setjmp` keeps them: turned by 17 bits, after a number that is another in every run was put over both.
            if q - p != shift and any(0 <= k < len(a) and 0 < plain(p) ^ plain(a[k]) < 1 << 40 and 0 < plain(q) ^ plain(c[k]) < 1 << 40 for k in (i - 1, i + 1)): struct.pack_into("<Q", x, 8 * i, 0); continue
            # The same where only one of the two is left.
            if q - p != shift and hidden(p, q): struct.pack_into("<Q", x, 8 * i, 0); continue
            # Or the number that guards the stack, another in every run: its lowest byte is always 0, and the others are nothing in particular.
            if q - p != shift and p & 255 == q & 255 == 0 and p >> 56 and q >> 56 and (p >> 8 & 255) and (q >> 8 & 255) and guards < 3: guards += 1; struct.pack_into("<Q", x, 8 * i, 0); continue
            # The same from the C library's heap, which lies behind the program. More than a few would be something real.
            if q - p != shift and 0 < p - one[0] < 1 << 38 and 0 < q - two[0] < 1 << 38 and (q ^ p) & 0xfff == 0 and len(left) < 3: left.append(off + 8 * i); struct.pack_into("<Q", x, 8 * i, 0); continue
            # Or only the lower half of an address, next to a small number that was put over its upper half.
            if p >> 32 == q >> 32 < 1 << 16 and (q - p - shift) & 0xffffffff == 0: struct.pack_into("<Q", x, 8 * i, p >> 32 << 32); continue
            # Or an address on the stack that began one byte earlier, with a small field over its last byte.
            if q - p != shift and p >> 56 == q >> 56 and all(abs(((v & (1 << 56) - 1) << 8) - at) < 1 << 20 for v, at in ((p, one[4]), (q, two[4]))): struct.pack_into("<Q", x, 8 * i, p >> 56 << 56); continue
            # Or its middle four bytes, where the field behind was written over the last ones and the one before over the first.
            if q - p != shift and p >> 32 == q >> 32 == 0 and all(abs(v - (at >> 8 & 0xffffffff)) < 1 << 12 for v, at in ((p, one[4]), (q, two[4]))): struct.pack_into("<Q", x, 8 * i, 0); continue
            # Or the upper bytes of one in the program that began one byte earlier; what follows is the first byte of something else. Fields that the same code left without a value all have the same one; more than a few different ones would be something real.
            if q - p != shift and p >> 40 & 0xffff == q >> 40 & 0xffff == 0 and (q & (1 << 40) - 1) - (p & (1 << 40) - 1) == shift >> 8 and 0 <= (p & (1 << 40) - 1) - (one[0] >> 8) < len(b) >> 7 and len(askew | {p & (1 << 40) - 1}) < 4: askew.add(p & (1 << 40) - 1); struct.pack_into("<Q", x, 8 * i, p >> 56 << 56 if p >> 56 == q >> 56 else 0); continue
            # Or the lower half of an address in a library, before a small field that is the same: libraries lie elsewhere every time, but by whole pages. More than a few would be something real.
            if q - p != shift and p >> 32 == q >> 32 < 1 << 16 and (p ^ q) & 0xfff == 0 and p & 0xfff and len(lows) < 4: lows.append(off + 8 * i); struct.pack_into("<Q", x, 8 * i, p >> 32 << 32); continue
            # The same where the small field is two bytes long and the rest is from another such address, which began one byte earlier: its page is another, and its place in there the same. More than a few different ones would be something real.
            if q - p != shift and p >> 32 & 0xfffff == q >> 32 & 0xfffff and p >> 52 != q >> 52 and (p ^ q) & 0xfff == 0 and p & 0xfff and len(pairs | {p & 0xfff}) < 3: pairs.add(p & 0xfff); struct.pack_into("<Q", x, 8 * i, (p >> 32 & 0xffff) << 32); continue
            # Or its lower three bytes, where a field that is the same was put over the fourth: as far from where the stack begins in both runs.
            if q - p != shift and p >> 24 == q >> 24 < 1 << 40 and abs(((p - one[4]) - (q - two[4]) + (1 << 23) & 0xffffff) - (1 << 23)) < 1 << 12: struct.pack_into("<Q", x, 8 * i, p >> 24 << 24); continue
            # The same of one in the program or a library, which lie elsewhere every time, but by whole pages. More than a few different ones would be something real.
            if q - p != shift and p >> 24 == q >> 24 < 1 << 40 and (p ^ q) & 0xfff == 0 and p & 0xfff and len(thirds | {p & 0xffffff}) < 5: thirds.add(p & 0xffffff); struct.pack_into("<Q", x, 8 * i, p >> 24 << 24); continue
            # Or its upper four, where such a field was put over the first of them.
            if q - p != shift and p >> 32 == q >> 32 and p & 255 == q & 255 and all(abs((v >> 8 & 0xffffff) - (at >> 24 & 0xffffff)) < 2 for v, at in ((p, one[4]), (q, two[4]))): struct.pack_into("<Q", x, 8 * i, p & ~0xffffff00); continue
            # Or the second to fourth byte of one in the program with a small field behind them that is the same, and as the last byte the first of an address on the stack:
            # the three are as far apart as the program lies in the two runs, and the last one is as far apart as the stack.
            low = (p >> 56) - (q >> 56) & 255 in (0, one[4] - two[4] & 255)
            if q - p != shift and low and p >> 24 & 0xffffffff == q >> 24 & 0xffffffff < 256 and (q - p - (shift >> 8)) & 0xffffff == 0 and (p - (one[0] >> 8)) & 0xffffff < len(b) >> 7:
                struct.pack_into("<Q", x, 8 * i, (p & 0xff000000) | (p >> 56 << 56 if p >> 56 == q >> 56 else 0)); continue
            # Or the upper bytes of an address on the stack, and as the last byte the first of another.
            if q - p != shift and low and all(abs(((v & (1 << 56) - 1) << 8) - at) < 1 << 20 for v, at in ((p, one[4]), (q, two[4]))): struct.pack_into("<Q", x, 8 * i, 0); continue
            assert q - p == shift, f"not alike at {off + 8 * i:#x}: {p:#x} {q:#x}"
            places.append(off // 8 + i); struct.pack_into("<Q", x, 8 * i, p - one[0])
    body.append((off, x))
late = [s for s in slots if s[0] in (1, 2)]; size = 128 + 24 * len(body) + 4 * len(places); pages = (size + 4095) // 4096; assert size < 1 << 20
head = struct.pack("<QQQQQQ20I", 0x31306e696576, pages, one[1], len(body), len(places), len(late), *([k << 28 | s for k, s in late] + [0] * (20 - len(late)))); at = pages
for off, x in body: head += struct.pack("<QQQ", off, len(x), at); at += len(x) // 4096
head += struct.pack(f"<{len(places)}I", *places); out = bytearray(b + bytes(-len(b) % 4096)); page = len(out) // 4096
struct.pack_into("<I", out, 10, page); out += head + bytes(-len(head) % 4096) + b"".join(bytes(x) for _, x in body)
open(exe + ".new", "wb").write(out); os.chmod(exe + ".new", 0o755); os.replace(exe + ".new", exe)
print(f"image: {len(body)} pieces, {(len(out) - len(b)) / 1e6:.1f} MB, {len(places)} places, {(one[1] - (1 << 45)) >> 20} MB of addresses" + (f", {halves} small fields before half an address" if halves else "") + (f", left over at {[hex(x) for x in left]}" if left else ""))
