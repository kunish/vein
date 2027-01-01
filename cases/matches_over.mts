// match, split and replace over and over, what RegExp remembers of them, and the order of texts.
const log = (...a: any[]) => console.log(...a), R: any = RegExp
const st = () => [R.lastMatch, R.$1, R.$2, R.leftContext, R.rightContext, R.lastParen].join('|')
const subjects = ['', 'a', 'a1b22c333', 'xx', 'foo bar  baz', 'ünï 12 çode 3', '😀a😀b', ',a,,b,', '\n1\n2', 'a'.repeat(50) + '1']
const list: RegExp[] = [/\d+/g, /(\d)(\d)?/g, /,/, /,/g, /(,)|(b)/, /\s*/g, /\s+/, /(?:)/g, /(?:)/gu, /./gsu, /x(?=x)/g, /(?<=\d)\D/g, /^/gm, /$/g, /(a+)+1/g, /\b/g, /[^a-z]/i, /(?<n>\d)/g]
for (let round = 0; round < 120; round++) for (const r of list) for (const s of subjects) {
  const a = [s.match(r), r.lastIndex, st(), s.split(r), st(), s.split(r, 2), s.replace(r, '<$&>'), st(), s.replace(r, '-'), s.replace(r, (...m: any[]) => '[' + m.length + m[0] + ']'), st(), r.lastIndex]
  r.lastIndex = 0
  if (round === 0 || round === 119) log(String(r), JSON.stringify(a))
}
class Own extends RegExp { exec(s: string) { const m = super.exec(s); if (m) m[0] = m[0].toUpperCase(); return m } }
for (let i = 0; i < 100; i++) { const r = 'a1b2'.match(new Own('[a-z]', 'g')); if (i === 99) log(r, st()) }
for (const s of subjects) { log(JSON.stringify([s.split(''), s.split('', 2), s.split('', 0), s.split(s), s.split('a')])) }
const words = ['a', 'A', 'b', 'B', 'ab', 'aB', 'a b', 'a-b', 'a_b', 'résumé', 'resume', 'Resume', '1', '10', '2', '', ' ', 'a\x01b', 'a\x01', '\x01', 'b\x01a', 'a\x00z', 'coop', 'co-op', 'CO-OP', '_', '-', '!', '~', 'zebra', 'Äpfel', 'ab\x02c', 'aC\x02']
for (let k = 0; k < 3; k++) log(words.map(a => words.map(b => '<=>'[Math.sign(a.localeCompare(b)) + 1]).join('')).join('\n')); log(JSON.stringify([...words].sort((a, b) => a.localeCompare(b))))
