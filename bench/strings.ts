const words = new Map<string, number>(); const src = 'the quick brown fox jumps over the lazy dog and runs away from the angry bear '
let text = ''; for (let i = 0; i < 3000; i++) text += src + i + ' '
for (let r = 0; r < 4; r++) for (const w of text.split(' ')) if (w) words.set(w, (words.get(w) ?? 0) + 1)
let out = ''; for (const [w, n] of [...words].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 5)) out += `${w}:${n} `
console.log(out, text.replace(/[aeiou]/g, (c) => c.toUpperCase()).length, JSON.stringify(JSON.parse(JSON.stringify([...words]))).length)
