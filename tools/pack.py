#!/usr/bin/env python3
"""Reads the structs and enums the machine's state is made of and writes pack_gen.blood: how each is written into a snapshot and read back."""
import glob, re, sys
src = {f: re.sub(r"(?m)^\s*///?.*$|//(?!/).*$", "", open(f).read()) for f in glob.glob("*.blood") if not f.endswith("_gen.blood")}
structs, enums = {}, {}
def split(s, seps=",\n"):
    out, cur, depth = [], "", 0
    for c in s:
        if c in "<([{": depth += 1
        if c in ">)]}": depth -= 1
        if c in seps and depth == 0:
            if cur.strip(): out.append(cur.strip())
            cur = ""
        else: cur += c
    if cur.strip(): out.append(cur.strip())
    return out
def body(text, i):
    depth, j = 1, i
    while depth: depth += {"{": 1, "}": -1}.get(text[j], 0); j += 1
    return text[i:j - 1]
for text in src.values():
    for m in re.finditer(r"(?:pub )?struct (\w+) \{", text):
        structs[m[1]] = [tuple(x.strip() for x in re.sub(r"^(pub|priv) ", "", f).split(":", 1)) for f in split(body(text, m.end()))]
    for m in re.finditer(r"(?:pub )?enum (\w+) \{", text): enums[m[1]] = split(body(text, m.end()))
made, todo, out = set(), [], []
def ident(t): return re.sub(r"\W+", "_", t).strip("_")
def need(t):
    t = t.strip()
    if t not in made: made.add(t); todo.append(t)
    return ident(t)
BASE = {"u8", "u16", "u32", "u64", "i32", "f64", "bool", "str", "Big"}
COPY = {"u8", "u16", "u32", "u64", "i32", "f64", "bool", "Value"} | {n for n, t in ((n, x) for x in src.values() for n in re.findall(r"@derive\([^)]*Copy[^)]*\)\s*(?:pub )?(?:struct|enum) (\w+)", x))}
def write(t):
    k = ident(t)
    if t in BASE: return
    m = re.fullmatch(r"(\w+)<(.*)>", t, re.S)
    if m:
        c, args = m[1], split(m[2], ",")
        if c == "Vec" and args[0] == "u8":
            out.append(f"fn put_{k}(mut o: Vec<u8>, x: Vec<u8>) {{\n    put_u64(mut o, x.len())\n    o.append_copy(x)\n}}\nfn take_{k}(mut r: Packed) -> Vec<u8> {{\n    let n = take_u64(mut r)\n    r.at += n\n    r.b[r.at - n..r.at].to_vec()\n}}")
        elif c == "Vec":
            e = need(args[0])
            out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{\n    put_u64(mut o, x.len())\n    for i in 0..x.len() {{ put_{e}(mut o, x[i]) }}\n}}\nfn take_{k}(mut r: Packed) -> {t} {{\n    let n = take_u64(mut r)\n    let v: {t} = Vec.with_capacity(n)\n    for _ in 0..n {{ v.push(take_{e}(mut r)) }}\n    v\n}}")
        elif c == "Option":
            e = need(args[0])
            out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{\n    match x {{\n        .Some(v) => {{\n            o.push(1)\n            put_{e}(mut o, v)\n        }}\n        .None => o.push(0)\n    }}\n}}\nfn take_{k}(mut r: Packed) -> {t} {{ if take_u8(mut r) == 1 {{ .Some(take_{e}(mut r)) }} else {{ .None }} }}")
        elif c == "Box":
            e = need(args[0])
            out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{ put_{e}(mut o, x.view()) }}\nfn take_{k}(mut r: Packed) -> {t} {{ Box.new(take_{e}(mut r)) }}")
        elif c == "Map":
            a, b = need(args[0]), need(args[1])
            out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{\n    put_u64(mut o, x.len())\n    for (k, v) in x.entries() {{\n        put_{a}(mut o, k)\n        put_{b}(mut o, v)\n    }}\n}}\nfn take_{k}(mut r: Packed) -> {t} {{\n    let n = take_u64(mut r)\n    let m: {t} = Map.new()\n    for _ in 0..n {{\n        let k = take_{a}(mut r)\n        let v = take_{b}(mut r)\n        m.insert(k, v)\n    }}\n    m\n}}")
        else: sys.exit("pack: " + t)
    elif t.startswith("("):
        l = split(t[1:-1], ","); es = [need(x) for x in l]
        out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{\n" + "".join(f"    put_{e}(mut o, x.{i})\n" for i, e in enumerate(es)) + f"}}\nfn take_{k}(mut r: Packed) -> {t} {{\n" + "".join(f"    let v{i} = take_{e}(mut r)\n" for i, e in enumerate(es)) + "    (" + ", ".join(f"v{i}" for i in range(len(l))) + ")\n}")
    elif t.startswith("["):
        e, n = t[1:-1].split(";"); e = need(e); n = int(n)
        out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{ for i in 0..{n} {{ put_{e}(mut o, x[i]) }} }}\nfn take_{k}(mut r: Packed) -> {t} {{ [" + ", ".join(f"take_{e}(mut r)" for _ in range(n)) + "] }")
    elif t in enums:
        vs = [re.match(r"(\w+)(?:\((.*)\))?", v).groups() for v in enums[t]]
        p, q = "", ""
        for i, (n, a) in enumerate(vs):
            l = split(a, ",") if a else []; es = [need(x) for x in l]
            if not l: p += f"        .{n} => o.push({i})\n"; q += f"        {i} => {t}.{n}\n"
            else:
                p += f"        .{n}(" + ", ".join(f"v{j}" for j in range(len(l))) + f") => {{\n            o.push({i})\n" + "".join(f"            put_{e}(mut o, v{j})\n" for j, e in enumerate(es)) + "        }\n"
                q += f"        {i} => {t}.{n}(" + ", ".join(f"take_{e}(mut r)" for e in es) + ")\n"
        q = re.sub(r"        %d => " % (len(vs) - 1), "        _ => ", q)
        out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{\n    match x {{\n{p}    }}\n}}\nfn take_{k}(mut r: Packed) -> {t} {{\n    match take_u8(mut r) {{\n{q}    }}\n}}")
    elif t in structs:
        fs = [(n, need(x)) for n, x in structs[t]]
        out.append(f"fn put_{k}(mut o: Vec<u8>, x: {t}) {{\n" + "".join(f"    put_{e}(mut o, x.{n})\n" for n, e in fs) + f"}}\nfn take_{k}(mut r: Packed) -> {t} {{\n" + "".join(f"    let {n} = take_{e}(mut r)\n" for n, e in fs) + f"    {t} {{ " + ", ".join(n for n, _ in fs) + " }\n}")
    else: sys.exit("pack: what is " + t)
# What of the machine is kept. The rest belongs to the process: registers, calls under way, addresses, caches.
VM = "protos global hidden lex realm home plain natives realms symbols int_atoms tidy redefines seed pins tpls metas modules timers timer_ids timer_seq regexes regex_index lines slots spans hooks tracing trace_promises iter_epoch slides make_epoch main turned syms len_fun one_of resolver_funs strict".split()
HEAP = [n for n, _ in structs["Heap"] if n not in ("lost", "watched", "ended", "far", "live_units", "live_realms", "sym_marks", "debt", "limit", "live")]
hot = dict(structs["Vm"]); heap = dict(structs["Heap"])
put = "".join(f"    put_{need(heap[n])}(mut o, vm.h.{n})\n" for n in HEAP) + "".join(f"    put_{need(hot[n])}(mut o, vm.{n})\n" for n in VM) + f"    put_{need('Prog')}(mut o, p)\n"
take = "".join(f"    vm.h.{n} = take_{ident(heap[n])}(mut r)\n" for n in HEAP) + "".join(f"    vm.{n} = take_{ident(hot[n])}(mut r)\n" for n in VM) + "    take_Prog(mut r)\n"
while todo: write(todo.pop())
head = '''/// Generated by tools/pack.py.
namespace vein

/// Where in a snapshot the reading is.
pub struct Packed { pub b: Vec<u8>, pub at: u64 }

fn put_u8(mut o: Vec<u8>, x: u8) { o.push(x) }
fn take_u8(mut r: Packed) -> u8 {
    r.at += 1
    r.b[r.at - 1]
}
fn put_bool(mut o: Vec<u8>, x: bool) { o.push(if x { 1 } else { 0 }) }
fn take_bool(mut r: Packed) -> bool { take_u8(mut r) != 0 }
/// Seven bits to a byte, lowest first.
fn put_u64(mut o: Vec<u8>, x: u64) {
    let v = x
    loop {
        if v < 128 {
            o.push(v.to_u8())
            break
        }
        o.push((v & 127 | 128).to_u8())
        v = v >> 7
    }
}
fn take_u64(mut r: Packed) -> u64 {
    let v: u64 = 0
    let shift: u64 = 0
    loop {
        let b = r.b[r.at].to_u64()
        r.at += 1
        v = v | (b & 127) << shift
        if b < 128 { break }
        shift += 7
    }
    v
}
fn put_u16(mut o: Vec<u8>, x: u16) { put_u64(mut o, x.to_u64()) }
fn take_u16(mut r: Packed) -> u16 { take_u64(mut r).to_u16() }
/// One more, so that the mark for none, which is everywhere, is short.
fn put_u32(mut o: Vec<u8>, x: u32) { put_u64(mut o, if x == NONE { 0 } else { x.to_u64() + 1 }) }
fn take_u32(mut r: Packed) -> u32 {
    let v = take_u64(mut r)
    if v == 0 { NONE } else { (v - 1).to_u32() }
}
fn put_i32(mut o: Vec<u8>, x: i32) { put_u64(mut o, (x.to_i64() + 2147483648).to_u64()) }
fn take_i32(mut r: Packed) -> i32 { (take_u64(mut r).to_i64() - 2147483648).to_i32() }
fn put_f64(mut o: Vec<u8>, x: f64) {
    let v = std.f64.to_bits(x)
    for i in 0..8 { o.push((v >> (i * 8) & 255).to_u8()) }
}
fn take_f64(mut r: Packed) -> f64 {
    let v: u64 = 0
    for i in 0..8 { v = v | r.b[r.at + i].to_u64() << (i * 8) }
    r.at += 8
    std.f64.from_bits(v)
}
fn put_str(mut o: Vec<u8>, x: str) {
    put_u64(mut o, x.len())
    o.append_copy(std.bytes.of_str(x))
}
fn take_str(mut r: Packed) -> str {
    let n = take_u64(mut r)
    r.at += n
    std.text.from_utf8_lossy(r.b[r.at - n..r.at])
}
fn put_Big(mut o: Vec<u8>, x: Big) { put_str(mut o, x.to_text(16)) }
fn take_Big(mut r: Packed) -> Big {
    let s = take_str(mut r)
    if s.starts_with("-") { let b = Big.parse(s[1..], 16) ?? Big.zero(); b.neg() } else { Big.parse(s, 16) ?? Big.zero() }
}

fn put_machine(mut o: Vec<u8>, vm: Vm, p: Prog) {
''' + put + '''}

fn take_machine(mut r: Packed, mut vm: Vm) -> Prog {
''' + take + '''}

'''
open("pack_gen.blood", "w").write(head + "\n\n".join(out) + "\n")
