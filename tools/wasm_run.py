#!/usr/bin/env python3
"""Writes wasm_run.blood: the loop that runs what wasm_code.blood makes."""
A = []
def arm(op, body): A.append((op, body))
def x32(k): return f"rd(fp + i.{k}.to_u64() * 8).to_u32()"
def x64(k): return f"rd(fp + i.{k}.to_u64() * 8)"
F = {'f32': (lambda k: f"std.f32.from_bits({x32(k)})"), 'f64': (lambda k: f"std.f64.from_bits({x64(k)})")}
def out(e): return f"wr(fp + i.a.to_u64() * 8, {e})"
def flag(e): return out(f"if {e} {{ 1 }} else {{ 0 }}")
arm(0x45, flag(f"{x32('b')} == 0")); arm(0x50, flag(f"{x64('b')} == 0"))
CMP = ['==', '!=', '<s', '<', '>s', '>', '<=s', '<=', '>=s', '>=']
def cmp(o, x, y, s): return f"{x}.to_{s}() {o[:-1]} {y}.to_{s}()" if o.endswith('s') else f"{x} {o} {y}"
for n, o in enumerate(CMP):
    arm(0x46 + n, flag(cmp(o, x32('b'), x32('c'), 'i32'))); arm(0x146 + n, flag(cmp(o, x32('b'), 'i.c', 'i32')))
    arm(0x51 + n, flag(cmp(o, x64('b'), x64('c'), 'i64'))); arm(0x151 + n, flag(cmp(o, x64('b'), 'wide(i.c)', 'i64')))
JUMP = """{ pc = to(pc, i.c)
                if i.c >= 0x8000_0000 {
                    fuel -= 1
                    if fuel == 0 { return stop(s, pc, fp, inst, csp, 3) }
                }
            }"""
for n, o in enumerate(CMP):
    arm(0x246 + n, f"if {cmp(o, x32('a'), x32('b'), 'i32')} {JUMP}"); arm(0x346 + n, f"if {cmp(o, x32('a'), 'i.b', 'i32')} {JUMP}")
arm(0x402, JUMP); arm(0x403, f"if {x32('a')} != 0 {JUMP}"); arm(0x404, f"if {x32('a')} == 0 {JUMP}")
for t, at in (('f32', 0x5b), ('f64', 0x61)):
    for n, o in enumerate(['==', '!=', '<', '>', '<=', '>=']): arm(at + n, flag(f"{F[t]('b')} {o} {F[t]('c')}"))
for w, at, x, ext in (('u32', 0x67, x32, '.to_u64()'), ('u64', 0x79, x64, '')):
    n = w[1:]; m = int(n) - 1; b, c = x('b'), x('c')
    arm(at, out(f"{b}.leading_zeros(){ext}")); arm(at + 1, out(f"{b}.trailing_zeros(){ext}")); arm(at + 2, out(f"ones({x64('b')})"))
    def two(k, f, imm=False):
        arm(at + k, out(f(b, c) + ext))
        if imm: arm(at + k + 0x100, out(f(b, 'i.c' if w == 'u32' else 'wide(i.c)') + ext))
    two(3, lambda p, q: f"std.{w}.wrapping_add({p}, {q})", 1); two(4, lambda p, q: f"std.{w}.wrapping_sub({p}, {q})", 1); two(5, lambda p, q: f"std.{w}.wrapping_mul({p}, {q})", 1)
    s = 'i' + n; low = '0x8000_0000' if n == '32' else '0x8000_0000_0000_0000'; ones = '0xffff_ffff' if n == '32' else 'NO_LIMIT'
    arm(at + 6, f"""{{
                let (x, y) = ({b}, {c})
                if y == 0 {{ return trap(s, pc, fp, inst, csp, 2) }}
                if x == {low} && y == {ones} {{ return trap(s, pc, fp, inst, csp, 3) }}
                {out(f'(x.to_{s}() / y.to_{s}()).to_{w}()' + ext)}
            }}""")
    arm(at + 7, f"""{{
                let y = {c}
                if y == 0 {{ return trap(s, pc, fp, inst, csp, 2) }}
                {out(f'({b} / y)' + ext)}
            }}""")
    arm(at + 8, f"""{{
                let (x, y) = ({b}, {c})
                if y == 0 {{ return trap(s, pc, fp, inst, csp, 4) }}
                {out(f'if y == {ones} {{ 0 }} else {{ (x.to_{s}() % y.to_{s}()).to_{w}()' + ext + ' }')}
            }}""")
    arm(at + 9, f"""{{
                let y = {c}
                if y == 0 {{ return trap(s, pc, fp, inst, csp, 4) }}
                {out(f'({b} % y)' + ext)}
            }}""")
    two(10, lambda p, q: f"({p} & {q})", 1); two(11, lambda p, q: f"({p} | {q})", 1); two(12, lambda p, q: f"({p} ^ {q})", 1)
    two(13, lambda p, q: f"({p} << ({q} & {m}))", 1)
    two(14, lambda p, q: f"({p}.to_{s}() >> ({q} & {m}).to_{s}()).to_{w}()", 1)
    two(15, lambda p, q: f"({p} >> ({q} & {m}))", 1)
    two(16, lambda p, q: f"{p}.rotate_left({q} & {m})"); two(17, lambda p, q: f"{p}.rotate_right({q} & {m})")
for t, at in (('f32', 0x8b), ('f64', 0x99)):
    x = x32 if t == 'f32' else x64; e = '.to_u64()' if t == 'f32' else ''; sign = '0x8000_0000' if t == 'f32' else '0x8000_0000_0000_0000'
    b, c = F[t]('b'), F[t]('c')
    def put(v): return out(f"{v}.to_bits(){e}")
    arm(at, out(f"({x('b')} & ~{sign}){e}")); arm(at + 1, out(f"({x('b')} ^ {sign}){e}"))
    for k, f in ((2, 'ceil'), (3, 'floor'), (4, 'trunc'), (5, 'round_ties_even'), (6, 'sqrt')): arm(at + k, put(f"{b}.{f}()"))
    for k, o in ((7, '+'), (8, '-'), (9, '*'), (10, '/')): arm(at + k, put(f"({b} {o} {c})"))
    arm(at + 11, put(f"{b}.minimum({c})")); arm(at + 12, put(f"{b}.maximum({c})"))
    arm(at + 13, out(f"({x('b')} & ~{sign} | {x('c')} & {sign}){e}"))
arm(0xa7, out(f"{x64('b')} & 0xffff_ffff"))
# From floating point: `lo < x < hi` is what fits.
R = {'i32': ('-2147483649.0', '2147483648.0'), 'u32': ('-1.0', '4294967296.0'), 'i64': ('-9223372036854777856.0', '9223372036854775808.0'), 'u64': ('-1.0', '18446744073709551616.0')}
MIN = {'i32': '0x8000_0000', 'u32': '0', 'i64': '0x8000_0000_0000_0000', 'u64': '0'}; MAX = {'i32': '0x7fff_ffff', 'u32': '0xffff_ffff', 'i64': '0x7fff_ffff_ffff_ffff', 'u64': 'NO_LIMIT'}
def cut(op, sat, t, f):
    lo, hi = R[t]; x = F[f]('b') + ('.to_f64()' if f == 'f32' else ''); u = 'u' + t[1:]; e = '.to_u64()' if u == 'u32' else ''
    val = f"x.trunc().to_{t}()" + (f".to_{u}()" if t[0] == 'i' else '') + e
    if sat: body = out(f"if x != x {{ 0 }} else if x <= {lo} {{ {MIN[t]} }} else if x >= {hi} {{ {MAX[t]} }} else {{ {val} }}")
    else: body = f"if !(x > {lo} && x < {hi}) {{ return trap(s, pc, fp, inst, csp, 5) }}\n                {out(val)}"
    arm(op, f"{{\n                let x = {x}\n                {body}\n            }}")
for op, t, f in ((0xa8, 'i32', 'f32'), (0xa9, 'u32', 'f32'), (0xaa, 'i32', 'f64'), (0xab, 'u32', 'f64'), (0xae, 'i64', 'f32'), (0xaf, 'u64', 'f32'), (0xb0, 'i64', 'f64'), (0xb1, 'u64', 'f64')): cut(op, 0, t, f)
for k, (t, f) in enumerate((('i32', 'f32'), ('u32', 'f32'), ('i32', 'f64'), ('u32', 'f64'), ('i64', 'f32'), ('u64', 'f32'), ('i64', 'f64'), ('u64', 'f64'))): cut(0xe0 + k, 1, t, f)
arm(0xac, out(f"{x32('b')}.to_i32().to_i64().to_u64()")); arm(0xad, out(f"{x64('b')} & 0xffff_ffff"))
for op, f, e in ((0xb2, 'f32', x32('b') + '.to_i32()'), (0xb3, 'f32', x32('b')), (0xb4, 'f32', x64('b') + '.to_i64()'), (0xb5, 'f32', x64('b')), (0xb7, 'f64', x32('b') + '.to_i32()'), (0xb8, 'f64', x32('b')), (0xb9, 'f64', x64('b') + '.to_i64()'), (0xba, 'f64', x64('b'))):
    arm(op, out(f"{e}.to_{f}().to_bits()" + ('.to_u64()' if f == 'f32' else '')))
arm(0xb6, out(f"{F['f64']('b')}.to_f32().to_bits().to_u64()")); arm(0xbb, out(f"{F['f32']('b')}.to_f64().to_bits()"))
for op in (0xbc, 0xbe): arm(op, out(f"{x64('b')} & 0xffff_ffff"))
for op in (0xbd, 0xbf): arm(op, out(x64('b')))
arm(0xc0, out(f"{x64('b')}.to_u8().to_i8().to_i32().to_u32().to_u64()")); arm(0xc1, out(f"{x64('b')}.to_u16().to_i16().to_i32().to_u32().to_u64()"))
for op, w in ((0xc2, 8), (0xc3, 16), (0xc4, 32)): arm(op, out(f"{x64('b')}.to_u{w}().to_i{w}().to_i64().to_u64()"))
def mem(op, size, k, act): arm(op, f"""{{
                let at = {x64(k)} + i.c.to_u64()
                if at + {size} > mlen {{
                    mlen = rd(mem - FAR_HEAD)
                    if at + {size} > mlen {{ return trap(s, pc, fp, inst, csp, 1) }}
                }}
                {act}
            }}""")
for op, size, v in ((0x28, 4, 'r32(mem + at).to_u64()'), (0x29, 8, 'r64(mem + at)'), (0x2a, 4, 'r32(mem + at).to_u64()'), (0x2b, 8, 'r64(mem + at)'),
    (0x2c, 1, 'r8(mem + at).to_i8().to_i32().to_u32().to_u64()'), (0x2d, 1, 'r8(mem + at).to_u64()'), (0x2e, 2, 'r16(mem + at).to_i16().to_i32().to_u32().to_u64()'), (0x2f, 2, 'r16(mem + at).to_u64()'),
    (0x30, 1, 'r8(mem + at).to_i8().to_i64().to_u64()'), (0x31, 1, 'r8(mem + at).to_u64()'), (0x32, 2, 'r16(mem + at).to_i16().to_i64().to_u64()'), (0x33, 2, 'r16(mem + at).to_u64()'),
    (0x34, 4, 'r32(mem + at).to_i32().to_i64().to_u64()'), (0x35, 4, 'r32(mem + at).to_u64()')): mem(op, size, 'b', out(v))
for op, size, w in ((0x36, 4, 32), (0x37, 8, 64), (0x38, 4, 32), (0x39, 8, 64), (0x3a, 1, 8), (0x3b, 2, 16), (0x3c, 1, 8), (0x3d, 2, 16), (0x3e, 4, 32)):
    mem(op, size, 'a', f"w{w}(mem + at, {x64('b')}" + (f".to_u{w}()" if w < 64 else '') + ")")
arm(0x400, out(x64('b'))); arm(0x401, out("i.b.to_u64() | i.c.to_u64() << 32"))
RET = """csp -= 32
                pc = rd(csp)
                if pc == 0 { return stop(s, 0, fp, inst, csp, 0) }
                fp = rd(csp + 8)
                let back = rd(csp + 16)
                if back != inst {
                    inst = back
                    mem = rd(inst) + FAR_HEAD
                    mlen = if mem == FAR_HEAD { 0 } else { rd(mem - FAR_HEAD) }
                }"""
arm(0x405, "{\n                " + RET + "\n            }")
arm(0x406, f"{{\n                wr(fp, {x64('a')})\n                " + RET + "\n            }")
arm(0x407, f"{{\n                for k in 0..i.b.to_u64() {{ wr(fp + k * 8, rd(fp + (i.a.to_u64() + k) * 8)) }}\n                " + RET + "\n            }")
def call(find, again, after): return f"""{{
                {find}
                let args = fp + i.a.to_u64() * 8
                if rd(f) != 0 {{
                    wr(s + 56, f)
                    wr(s + 64, args)
                    return stop(s, pc + {after - 16}, fp, inst, csp, 1)
                }}
                let code = rd(f + 16)
                if code == 0 {{
                    wr(s + 56, f)
                    return stop(s, pc - 16, fp, inst, csp, 2)
                }}
                if args + rd(f + 24) * 8 > last || csp >= most {{ return trap(s, pc, fp, inst, csp, 8) }}
                wr(csp, pc + {after - 16})
                wr(csp + 8, fp)
                wr(csp + 16, inst)
                wr(csp + 24, f)
                csp += 32
                fp = args
                for k in rd(f + 32)..rd(f + 40) {{ wr(fp + k * 8, 0) }}
                pc = code
                let to = rd(f + 56)
                if to != inst {{
                    inst = to
                    mem = rd(inst) + FAR_HEAD
                    mlen = if mem == FAR_HEAD {{ 0 }} else {{ rd(mem - FAR_HEAD) }}
                }}
            }}"""
arm(0x408, call("let f = rd(rd(inst + 8) + i.b.to_u64() * 8)", 0, 16))
arm(0x409, call(f"""let t = rd(rd(inst + 24) + i.c.to_u64() * 8)
                let k = rd(fp + ri(pc).a.to_u64() * 8) & 0xffff_ffff
                if k >= rd(t + 8) {{ return trap(s, pc, fp, inst, csp, 6) }}
                let f = rd(rd(t) + k * 8)
                if f == 0 || rd(f + 8) != rd(rd(inst + 32) + i.b.to_u64() * 8) {{ return trap(s, pc, fp, inst, csp, 7) }}""", 0, 32))
arm(0x40b, out("rd(rd(rd(inst + 16) + i.b.to_u64() * 8))")); arm(0x40c, f"wr(rd(rd(inst + 16) + i.b.to_u64() * 8), {x64('a')})")
arm(0x40d, f"""{{
                {out(f"if rd(fp + ri(pc).a.to_u64() * 8).to_u32() != 0 {{ {x64('b')} }} else {{ {x64('c')} }}")}
                pc += 16
            }}""")
arm(0x40e, f"""{{
                let k = std.num.min({x64('a')} & 0xffff_ffff, i.b.to_u64())
                let e = pc + k * 16
                let off = ri(e).c
                pc = to(e + 16, off)
                if off >= 0x8000_0000 {{
                    fuel -= 1
                    if fuel == 0 {{ return stop(s, pc, fp, inst, csp, 3) }}
                }}
            }}""")
arm(0x40f, "return trap(s, pc, fp, inst, csp, 0)")
arm(0x410, "{\n                mlen = rd(mem - FAR_HEAD)\n                " + out("mlen >> 16") + "\n            }")
arm(0x412, f"""{{
                let t = rd(rd(inst + 24) + i.c.to_u64() * 8)
                let k = {x64('b')} & 0xffff_ffff
                if k >= rd(t + 8) {{ return trap(s, pc, fp, inst, csp, 6) }}
                {out('rd(rd(t) + k * 8)')}
            }}""")
arm(0x413, f"""{{
                let t = rd(rd(inst + 24) + i.c.to_u64() * 8)
                let k = {x64('a')} & 0xffff_ffff
                if k >= rd(t + 8) {{ return trap(s, pc, fp, inst, csp, 6) }}
                wr(rd(t) + k * 8, {x64('b')})
            }}""")
arm(0x414, out("rd(rd(rd(inst + 24) + i.b.to_u64() * 8) + 8)")); arm(0x415, out("rd(rd(inst + 8) + i.b.to_u64() * 8)"))
A.sort()
print('''/// Generated by tools/wasm_run.py: runs the instructions of `wasm_code`. All it works on lies in C memory and is
/// known by address; that the code was checked is what makes it safe.
///
/// `s`, the state: 0 where to go on, 8 the frame, 16 the instance, 24 the next free record of a call and 32 where they
/// end, 40 where the stack ends, 48 jumps back until it asks, 56 64 72 what it stopped for.
/// A function: 0 whether it is the outside's, 8 its signature's number, 16 its code, 24 slots, 32 parameters,
/// 40 parameters and locals, 48 results, 56 its instance, 64 its number, 72 its index in the module.
/// An instance: 0 its memory, 8 functions, 16 globals, 24 tables, 32 numbers of signatures. A table: 0 entries, 8 how many.
namespace vein

@inline
fn rd(at: u64) -> u64 needs { std.Unsafe } { std.ffi.Ptr.from_raw<u64>(at).read() }
@inline
fn wr(at: u64, v: u64) needs { std.Unsafe } { std.ffi.MutPtr.from_raw<u64>(at).write(v) }
@inline
fn ri(at: u64) -> WIns needs { std.Unsafe } { std.ffi.Ptr.from_raw<WIns>(at).read() }
@inline
fn r8(at: u64) -> u8 needs { std.Unsafe } { std.ffi.Ptr.from_raw<u8>(at).read() }
@inline
fn r16(at: u64) -> u16 needs { std.Unsafe } { if at & 1 == 0 { std.ffi.Ptr.from_raw<u16>(at).read() } else { read_at(at, 2).to_u16() } }
@inline
fn r32(at: u64) -> u32 needs { std.Unsafe } { if at & 3 == 0 { std.ffi.Ptr.from_raw<u32>(at).read() } else { read_at(at, 4).to_u32() } }
@inline
fn r64(at: u64) -> u64 needs { std.Unsafe } { if at & 7 == 0 { std.ffi.Ptr.from_raw<u64>(at).read() } else { read_at(at, 8) } }
@inline
fn w8(at: u64, v: u8) needs { std.Unsafe } { std.ffi.MutPtr.from_raw<u8>(at).write(v) }
@inline
fn w16(at: u64, v: u16) needs { std.Unsafe } { if at & 1 == 0 { std.ffi.MutPtr.from_raw<u16>(at).write(v) } else { write_at(at, 2, v.to_u64()) } }
@inline
fn w32(at: u64, v: u32) needs { std.Unsafe } { if at & 3 == 0 { std.ffi.MutPtr.from_raw<u32>(at).write(v) } else { write_at(at, 4, v.to_u64()) } }
@inline
fn w64(at: u64, v: u64) needs { std.Unsafe } { if at & 7 == 0 { std.ffi.MutPtr.from_raw<u64>(at).write(v) } else { write_at(at, 8, v) } }
@inline
fn wide(c: u32) -> u64 { c.to_i32().to_i64().to_u64() }
@inline
fn to(pc: u64, c: u32) -> u64 { std.u64.wrapping_add(pc - 16, (c.to_i32().to_i64() * 16).to_u64()) }
fn ones(v0: u64) -> u64 {
    let v = v0 - (v0 >> 1 & 0x5555_5555_5555_5555)
    v = (v & 0x3333_3333_3333_3333) + (v >> 2 & 0x3333_3333_3333_3333)
    v = (v + (v >> 4)) & 0x0f0f_0f0f_0f0f_0f0f
    std.u64.wrapping_mul(v, 0x0101_0101_0101_0101) >> 56
}

fn stop(s: u64, pc: u64, fp: u64, inst: u64, csp: u64, why: u32) -> u32 needs { std.Unsafe } {
    wr(s, pc)
    wr(s + 8, fp)
    wr(s + 16, inst)
    wr(s + 24, csp)
    why
}

fn trap(s: u64, pc: u64, fp: u64, inst: u64, csp: u64, kind: u64) -> u32 needs { std.Unsafe } {
    wr(s + 56, kind)
    stop(s, pc, fp, inst, csp, 4)
}

/// Goes on where the state says. Tells why it stopped: 0 done, with the results at the frame; 1 for a function of the
/// outside, 2 to have one compiled, both named at 56, the first with its arguments at 64; 3 to be asked whether to go on;
/// 4 with an error, its number at 56; 5 for a rare instruction, whose place is at 56.
fn wasm_run(s: u64) -> u32 needs { std.Unsafe } {
    let pc = rd(s)
    let fp = rd(s + 8)
    let inst = rd(s + 16)
    let csp = rd(s + 24)
    let most = rd(s + 32)
    let last = rd(s + 40)
    let fuel = 100000u64
    let mem = rd(inst) + FAR_HEAD
    let mlen = if mem == FAR_HEAD { 0 } else { rd(mem - FAR_HEAD) }
    while true {
        let i = ri(pc)
        pc += 16
        match i.op {''')
for op, b in A: print(f"            {hex(op)} => {b}")
print('''            _ => {
                wr(s + 56, pc - 16)
                return stop(s, pc, fp, inst, csp, 5)
            }
        }
    }
    0
}''')
