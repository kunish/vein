// Lists that OpenSSL only gives through callbacks, and the certificates Node ships: node tools/node_names.mjs <node repository>
import { getHashes, getCiphers, getCurves } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
const spec = new URL('../node/spec.json', import.meta.url), all = JSON.parse(readFileSync(spec))
all.names = { hashes: getHashes(), ciphers: getCiphers(), curves: getCurves() }
const v = /OPENSSL_VERSION_STR "([^"]+)"/.exec(readFileSync('/usr/include/openssl/opensslv.h', 'utf8')); if (v) (all.process.versions.v ?? all.process.versions).openssl = v[1]
writeFileSync(spec, JSON.stringify(all))
const roots = readFileSync(process.argv[2] + '/src/node_root_certs.h', 'utf8').split('\n').filter((l) => /^"/.test(l)).map((l) => l.replace(/^"|",?\s*$/g, '').replaceAll('\\n', '')).join('\n')
writeFileSync(new URL('../node/root_certs.pem', import.meta.url), roots.trim() + '\n')
