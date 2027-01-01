#!/usr/bin/env python3
"""Puts Node's library and boot files into the program, which then opens none of them: embed.py node/bin/node [out]"""
import json, os, struct, sys
exe = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else exe; home = os.path.dirname(os.path.dirname(os.path.realpath(exe)))
b = open(exe, 'rb').read(); n = struct.unpack('<I', b[-4:])[0]; tail = b[-14 - n:]
assert tail.startswith(b'vein-home:'); b = b[:-len(tail)]
if b[-21:-8] == b'vein-library:': b = b[:-21 - struct.unpack('<Q', b[-8:])[0]]
names = ['spec.json', 'root_certs.pem', 'protocol.json']
for d in ('boot', 'lib'):
    for at, _, files in os.walk(os.path.join(home, d)): names += [os.path.relpath(os.path.join(at, f), home) for f in files]
names = [f for f in sorted(names) if f != 'boot/main.js' and os.path.exists(os.path.join(home, f))]
index = {}; body = b''.join(x for f in names for x in [open(os.path.join(home, f), 'rb').read()] if not index.update({f: x}) or True)
at = 0
for f in names: index[f] = [at, len(index[f])]; at += index[f][1]
text = json.dumps(index).encode(); main = open(os.path.join(home, 'boot/main.js'), 'rb').read()
lib = struct.pack('<QQQ', 8 + len(text) + len(body), len(main), len(text)) + text + body + main
tail = b'vein-home:' + home.encode() + struct.pack('<I', len(home.encode()))
with open(out + '.new', 'wb') as f: f.write(b + lib + b'vein-library:' + struct.pack('<Q', len(lib)) + tail)
os.chmod(out + '.new', 0o755); os.replace(out + '.new', out)
