// What only a module refers to, and first does after many small collections.
let bad = 0, sink: any
const churn = (n: number) => { for (let r = 0; r < n; r++) for (let i = 0; i < 6000; i++) sink = [i, { r, i }, [r]] }
const inner = 'data:text/javascript,export const late = () => import.meta; export const far = [7]'
const other = await import(`data:text/javascript,export { late } from "${inner}"; export let v = [1, 2]; export const set = x => { v = x }`)
churn(20)
// In functions: what was in a register of the module itself would stay for as long.
const first = () => { other.late().mark = { deep: [1, 2, 3] }; (import.meta as any).mark = { deep: [4, 5, 6] } }
const marks = () => JSON.stringify([other.late().mark, (import.meta as any).mark])
first()
churn(20)
console.log((await import(inner)).far)
for (let r = 0; r < 20; r++) {
  other.set([r, [r]]); churn(5)
  const space: any = await import(inner)
  if (marks() !== '[{"deep":[1,2,3]},{"deep":[4,5,6]}]' || other.v[1][0] !== r || space.far[0] !== 7 || space.late !== other.late || Object.keys(space).join() !== 'far,late') if (bad++ < 5) console.log('WRONG', r, other.v, Object.keys(space).join(), marks())
}
console.log(other.v, bad)
