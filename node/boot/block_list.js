// Addresses, and lists of those not wanted. An address is its family, sixteen bytes and a port.
N.need('net'); const V4 = 2, V6 = 10;
const mapped = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff];
class SocketAddress {
  #b; #text; #family; #port; #flow;
  constructor(address, port, family, flow) { const a = family === V4 ? N.ip4(address) : N.ip6(address); if (!a) throw N.codeError(Error, 'ERR_INVALID_ADDRESS', 'Invalid address'); this.#family = family; this.#b = family === V4 ? [...mapped, ...a] : [...a].slice(0, 16); this.#port = port; this.#flow = flow; const o = N.view(64); N.C('inet_ntop')(family, new Uint8Array(family === V4 ? this.#b.slice(12) : this.#b), o, 64); this.#text = N.text(o, 0, o.indexOf(0)) }
  detail(o) { o.address = this.#text; o.port = this.#port; o.family = this.#family; o.flowlabel = this.#flow; return o }
  legacyDetail() { const o = { address: this.#text, port: this.#port, family: this.#family === V4 ? 'IPv4' : 'IPv6' }; return o } flowlabel() { return this.#flow }
  static raw(a) { return a.#b } static family(a) { return a.#family } static text(a) { return a.#text } static data(a) { return { address: a.#text, port: a.#port, family: a.#family, flow: a.#flow } }
}
N.addressData = SocketAddress.data; N.newAddress = (d) => new SocketAddress(d.address, d.port, d.family, d.flow); delete SocketAddress.data;
const { raw, family, text } = SocketAddress; for (const k of ['raw', 'family', 'text']) delete SocketAddress[k];
const isV4 = (b) => mapped.every((x, i) => b[i] === x), cmp = (a, b) => { for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0 };
const comparable = (a, b) => family(a) === family(b) || isV4(raw(a)) && isV4(raw(b)), kind = (a) => family(a) === V4 ? 'IPv4' : 'IPv6';
const inNet = (a, net, bits) => { let x = raw(a), y = raw(net); if (family(net) === V4) { if (!isV4(x)) return false; x = x.slice(12); y = y.slice(12) } else if (family(a) === V4) { if (!isV4(y)) return false; x = x.slice(12); y = y.slice(12); bits = Math.max(0, bits - 96); } for (let i = 0; i < x.length && bits > 0; i++, bits -= 8) { const m = bits >= 8 ? 255 : 255 << (8 - bits) & 255; if ((x[i] & m) !== (y[i] & m)) return false } return true };
class BlockList {
  constructor(rules = []) { Object.defineProperty(this, N.kBlob, { value: rules }) }
  addAddress(a) { this[N.kBlob].unshift({ data: ['addAddress', N.addressData(a)], on: (x) => comparable(x, a) && cmp(raw(x), raw(a)) === 0, text: `Address: ${kind(a)} ${text(a)}` }) }
  addRange(a, b) { if (comparable(a, b) && cmp(raw(a), raw(b)) > 0) return false; this[N.kBlob].unshift({ data: ['addRange', N.addressData(a), N.addressData(b)], on: (x) => comparable(x, a) && comparable(x, b) && cmp(raw(x), raw(a)) >= 0 && cmp(raw(x), raw(b)) <= 0, text: `Range: ${kind(a)} ${text(a)}-${text(b)}` }) }
  addSubnet(a, bits) { this[N.kBlob].unshift({ data: ['addSubnet', N.addressData(a), bits], on: (x) => inNet(x, a, bits), text: `Subnet: ${kind(a)} ${text(a)}/${bits}` }) }
  check(a) { return this[N.kBlob].some((r) => r.on(a)) } getRules() { return this[N.kBlob].map((r) => r.text) }
}
Object.defineProperty(SocketAddress.prototype, N.kBlob, { value: true });
return { BlockList, SocketAddress };
