#!/usr/bin/env python3
"""Compares engines by the operations of small.mjs on a machine whose processor changes its speed: steady.py <rounds> <Node> <engine>...

They take turns. Each time is divided by how much slower a loop that depends on nothing but the processor ran around it than that engine's
fastest such loop; what counts is the middle of all rounds. Run nothing else meanwhile."""
import os, statistics as st, subprocess, sys

rounds, names = int(sys.argv[1]), sys.argv[2:]
env = {k: v for k, v in os.environ.items() if k != 'NODE_OPTIONS'} | {'CLOCK': '1'}
script = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'small.mjs')
runs = {n: [] for n in names}
for _ in range(rounds):
    for n in names:
        out = subprocess.run([n, script], env=env, capture_output=True, text=True, check=True).stdout
        runs[n].append({p[0]: [float(x) for x in p[1:]] for p in (l.split('\t') for l in out.splitlines()) if len(p) == 4})
took = {}
for n in names:
    clocks = sorted(c for d in runs[n] for v in d.values() for c in v[1:])
    fast = clocks[len(clocks) // 50]
    took[n] = {k: max(.1, st.median(d[k][0] / max(1, (d[k][1] + d[k][2]) / 2 / fast) for d in runs[n])) for k in runs[n][0]}
node, keys = took[names[0]], list(took[names[0]])
for k in sorted(keys, key=lambda k: -took[names[-1]][k] / node[k]):
    print(f"{took[names[-1]][k] / node[k]:7.2f} {k:26}", *(f'{took[n][k]:10.1f}' for n in names[1:] + names[:1]))
for n in names[1:]:
    q = [took[n][k] / node[k] for k in keys]
    print(f'{n}: {len(q)} operations, in the middle {st.median(q):.2f} times as long as {names[0]}, {sum(x <= 1 for x in q)} not slower')
