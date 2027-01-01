// The program ends at once when `process.exit` is called from a job, whatever else there is still to wait for.
import { spawnSync } from 'node:child_process'
const ways: Record<string, string> = {
    job: 'Promise.resolve().then(() => process.exit(3))',
    'job in a timer': 'setTimeout(() => Promise.resolve().then(() => process.exit(3)), 2)',
    'job in an immediate': 'setImmediate(() => Promise.resolve().then(() => process.exit(3)))',
    'job in a tick': 'process.nextTick(() => Promise.resolve().then(() => process.exit(3)))',
    'job of a file': `require('fs').stat('/', () => Promise.resolve().then(() => process.exit(3)))`,
    'microtask': 'queueMicrotask(() => process.exit(3))',
    'await': '(async () => { await 1; process.exit(3) })()',
    'catch': 'Promise.reject(1).catch(() => process.exit(3))',
    'finally': 'Promise.resolve().finally(() => process.exit(3))',
    'for others': 'Promise.resolve().then(() => process.exit(3)); Promise.resolve().then(() => console.log("never"))',
    'last words': 'process.on("exit", c => console.log("bye", c)); Promise.resolve().then(() => process.exit(3))',
    server: `require('http').createServer((q, s) => s.end('ok')).listen(0, function () { fetch('http://127.0.0.1:' + this.address().port).then(r => r.text()).then(t => { console.log(t); process.exit(3) }) })`,
    worker: `const { Worker } = require('worker_threads'); new Worker('setInterval(() => {}, 1000); Promise.resolve().then(() => process.exit(3))', { eval: true }).on('exit', c => process.exit(c + 1))`,
    context: `const vm = require('vm'); vm.runInContext('Promise.resolve().then(() => exit(3))', vm.createContext({ exit: process.exit }, { microtaskMode: 'afterEvaluate' }))`,
}
for (const [name, code] of Object.entries(ways)) {
    const r = spawnSync(process.execPath, ['-e', `setInterval(() => {}, 1000); ${code}`], { timeout: 8000, encoding: 'utf8' })
    console.log(name, r.status, r.signal, JSON.stringify(r.stdout))
}
