// What top_level_loops.ts imports: things that change while its loops run.
export let n = 1; export const inc = () => { n++ }; export let late: any; export const setLate = (v: any) => { late = v }; export default class P { x: any; constructor(x: any) { this.x = x } plus(o: any) { return new P(this.x + o.x) } }
