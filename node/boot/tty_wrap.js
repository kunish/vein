const { sys, UV } = N, fcntl = sys('fcntl');
const kind = N.guessHandle ??= (fd) => N.bind('util').guessHandleType(fd);
let first;
class TTY extends N.LibuvStreamWrap {
  constructor(fd, ctx) {
    super(N.providers.TTYWRAP);
    if (!N.isatty(fd)) { ctx.code = 'EINVAL'; ctx.message = 'invalid argument'; ctx.errno = UV.EINVAL; ctx.syscall = 'uv_tty_init'; return }
    // A descriptor of its own, so that non-blocking mode does not leak to other programs.
    const path = `/proc/self/fd/${fd}`, mode = fcntl(fd, 3, 0) & 3, own = N.sys('open')(path, mode | 0x80000 | 0x100, 0);
    this._fd = own >= 0 ? own : fd; this._own = own >= 0; this._num = fd; if (own >= 0) N.nonblock(this._fd); else this._blocking = true;
    this._ttyFd = fd; N.hide(this);
  }
  get fd() { return this._ttyFd ?? super.fd }
  getWindowSize(out) { const b = N.view(8), r = sys('ioctl')(this._fd, 0x5413, b); if (r < 0) return r; out[0] = b.dv.getUint16(2, true); out[1] = b.dv.getUint16(0, true); return 0 }
  setRawMode(on) {
    const t = N.view(60); let r;
    if (on && !this._raw) { r = sys('tcgetattr')(this._fd, t); if (r < 0) return r; this._raw = t.slice(); if (!first) { first = [this._fd, this._raw]; N.shim(); N.C('vein_tty', 'libvein.so')(this._fd, this._raw) } const d = t.dv; d.setUint32(0, d.getUint32(0, true) & ~(0o2 | 0o400 | 0o20 | 0o40 | 0o2000), true); d.setUint32(4, d.getUint32(4, true) | 0o4, true); d.setUint32(8, d.getUint32(8, true) | 0o60, true); d.setUint32(12, d.getUint32(12, true) & ~(0o10 | 0o2 | 0o100000 | 0o1), true); t[17 + 6] = 1; t[17 + 5] = 0; return sys('tcsetattr')(this._fd, 1, t) }
    if (!on && this._raw) { r = sys('tcsetattr')(this._fd, 1, this._raw); this._raw = undefined; return r }
    return 0;
  }
}
N.resetTTY = () => { if (first) C_reset(first[0], first[1]) }; const C_reset = (fd, t) => N.sys('tcsetattr')(fd, 0, t);
N.atExit = ((was) => () => { was?.(); N.resetTTY() })(N.atExit);
return { TTY, isTTY: (fd) => N.isatty(fd) };
