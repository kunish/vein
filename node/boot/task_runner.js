// `node --run`: a script out of the nearest package.json, handed to the shell.
const { C, sys } = N;
const quote = (s) => {
  if (s === '') return "''";
  if (!/[\t\n\r "#$&'()*;<>?\\`|~]/.test(s)) return s;
  return `'${s.replaceAll("'", "\\'")}'`.replace(/^(?:'')+(?!$)/, '').replaceAll("\\'''", "\\'");
};
const isDir = (p) => { const s = N.statPath(p); return s && (s[1] & 0o170000) === 0o040000 };
const fail = (s) => { N.stderr(s); N.exit(1) };
N.runScript = (name, args) => {
  const { dirname, join } = N.require('path'), cwd = N.process.cwd(); let raw, at, bins = '';
  for (let d = cwd; d !== '/'; d = dirname(d)) {
    const bin = join(d, 'node_modules', '.bin'); if (isDir(bin)) bins += bin + ':';
    if (!raw) try { raw = %%readFile(at = join(d, 'package.json'), true) } catch {}
  }
  if (!raw) return fail(`Can't find package.json for directory ${cwd}\n`);
  let o; try { o = JSON.parse(raw) } catch { return fail(`Can't parse ${at}\n`) }
  if (o === null || typeof o !== 'object' || Array.isArray(o)) return fail(`Root value unexpected not an object for ${at}\n\n`);
  const l = Object.hasOwn(o, 'scripts') ? o.scripts : undefined; if (l === null || typeof l !== 'object' || Array.isArray(l)) return fail(`Can't find "scripts" field in ${at}\n`);
  if (!Object.hasOwn(l, name)) return fail(`Missing script: "${name}" for ${at}\n\nAvailable scripts are:\n${Object.keys(l).filter((k) => typeof l[k] === 'string').map((k) => `  ${k}: ${l[k]}\n`).join('')}`);
  if (typeof l[name] !== 'string') return fail(`Script "${name}" is unexpectedly not a string for ${at}\n\n`);
  const env = []; for (const k of Object.keys(N.env)) env.push(`${k}=${k.toLowerCase() === 'path' ? bins : ''}${N.env[k]}`);
  env.push(`NODE_RUN_SCRIPT_NAME=${name}`, `NODE_RUN_PACKAGE_JSON_PATH=${at}`);
  const r = N.bind('spawn_sync').spawn({ file: '/bin/sh', args: ['/bin/sh', '-c', [l[name], ...args.map(quote)].join(' ')], cwd: dirname(at), envPairs: env, stdio: [0, 1, 2].map((fd) => ({ type: 'inherit', fd })) });
  if (r.error) N.stderr(`Error: ${N.errors.get(r.error)?.[1] ?? r.error}\n`);
  N.exit(r.status > 0 ? 1 : 0);
};
