class Body { constructor(public x: number, public y: number, public z: number, public vx: number, public vy: number, public vz: number, public m: number) {} }
const PI = Math.PI, SM = 4 * PI * PI, D = 365.24
const bodies = [new Body(0, 0, 0, 0, 0, 0, SM), new Body(4.84143144246472090, -1.16032004402742839, -0.103622044471123109, 0.00166007664274403694 * D, 0.00769901118419740425 * D, -0.0000690460016972063023 * D, 0.000954791938424326609 * SM), new Body(8.34336671824457987, 4.12479856412430479, -0.403523417114321381, -0.00276742510726411831 * D, 0.00499852801234917238 * D, 0.0000230417297573763929 * D, 0.000285885980666130812 * SM), new Body(12.8943695621391310, -15.1111514016986312, -0.223307578892655734, 0.00296460137564761618 * D, 0.0023784717395948095 * D, -0.0000296589568540237556 * D, 0.0000436624404335156298 * SM)]
function step(dt: number) {
  for (let i = 0; i < bodies.length; i++) { const a = bodies[i]; for (let j = i + 1; j < bodies.length; j++) { const b = bodies[j], dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, d2 = dx * dx + dy * dy + dz * dz, mag = dt / (d2 * Math.sqrt(d2)); a.vx -= dx * b.m * mag; a.vy -= dy * b.m * mag; a.vz -= dz * b.m * mag; b.vx += dx * a.m * mag; b.vy += dy * a.m * mag; b.vz += dz * a.m * mag } }
  for (const b of bodies) { b.x += dt * b.vx; b.y += dt * b.vy; b.z += dt * b.vz }
}
for (let i = 0; i < 60000; i++) step(0.01)
console.log(bodies[0].x.toFixed(9))
