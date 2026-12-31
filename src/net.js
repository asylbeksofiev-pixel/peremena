// Сеть без своего сервера. Комнату находят через публичные MQTT-брокеры (только шифрованные сообщения),
// потом игроки соединяются напрямую по WebRTC. Не вышло напрямую: игра идёт через брокер, реже и медленнее.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
export const ALPHABET = 'ABCEHKMPTYX346789'; // только буквы, одинаковые в русской и латинской раскладке
export const LEN = 6;
export const newCode = () => [...crypto.getRandomValues(new Uint32Array(LEN))].map((v) => ALPHABET[v % ALPHABET.length]).join('');
const CYR = { А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', К: 'K', М: 'M', Р: 'P', Т: 'T', У: 'Y', Х: 'X' };
export const fixCode = (s) => [...String(s).toUpperCase()].map((c) => CYR[c] ?? c).filter((c) => ALPHABET.includes(c)).join('').slice(0, LEN);

const te = new TextEncoder(), td = new TextDecoder();
const cat = (...a) => { const r = new Uint8Array(a.reduce((n, b) => n + b.length, 0)); let i = 0; for (const b of a) { r.set(b, i); i += b.length; } return r; };
const b64 = (u) => btoa(String.fromCharCode(...u)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hash = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)));
const hex = (u) => [...u].map((b) => b.toString(16).padStart(2, '0')).join('');

/** минимальный MQTT 3.1.1 поверх WebSocket: подключение, подписка, публикация без подтверждений */
class Mqtt {
  constructor(url, topic, onmsg, onup) { Object.assign(this, { url, topic, onmsg, onup, up: false, dead: false, wait: 800 }); this.open(); }
  open() {
    if (this.dead) return;
    const w = (this.w = new WebSocket(this.url, 'mqtt')); w.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
    const str = (s) => { const b = te.encode(s); return cat([b.length >> 8, b.length & 255], b); };
    w.onopen = () => this.raw(0x10, cat(str('MQTT'), [4, 2, 0, 60], str('p' + hex(crypto.getRandomValues(new Uint8Array(8))))));
    w.onmessage = (e) => {
      buf = cat(buf, new Uint8Array(e.data));
      for (;;) {
        let n = 0, k = 1, m = 1; if (buf.length < 2) return;
        for (;;) { const b = buf[k++]; if (b === undefined) return; n += (b & 127) * m; m *= 128; if (!(b & 128)) break; }
        if (buf.length < k + n) return;
        const type = buf[0] >> 4, body = buf.slice(k, k + n); buf = buf.slice(k + n);
        if (type === 2) this.raw(0x82, cat([0, 1], str(this.topic), [0]));
        else if (type === 9) { this.up = true; this.wait = 800; this.onup?.(this); }
        else if (type === 3) { const l = (body[0] << 8) | body[1]; this.onmsg(body.subarray(2 + l), this); }
      }
    };
    w.onclose = () => { this.up = false; clearInterval(this.ping); if (!this.dead) setTimeout(() => this.open(), (this.wait = Math.min(15000, this.wait * 1.7))); };
    this.ping = setInterval(() => this.up && this.raw(0xc0, []), 25000);
  }
  raw(head, body) { if (this.w.readyState !== 1) return; const n = []; let l = body.length; do { let b = l % 128; l = (l / 128) | 0; if (l) b |= 128; n.push(b); } while (l); this.w.send(cat([head], n, body)); }
  pub(topic, bytes) { if (this.up) { const t = te.encode(topic); this.raw(0x30, cat([t.length >> 8, t.length & 255], t, bytes)); } }
  close() { this.dead = true; clearInterval(this.ping); this.w.close(); }
}

const keyPair = () => crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
const rawPub = async (k) => b64(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)));
async function sharedKey(mine, theirs, code) { // код комнаты подмешан в ключ: посредник без кода ничего не прочтёт
  const pub = await crypto.subtle.importKey('raw', unb64(theirs), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, mine.privateKey, 256);
  const hk = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: await hash('key:' + code), info: te.encode('peremena') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** один собеседник: шифрованный канал через брокер, который при удаче заменяется прямым */
class Link {
  constructor(key, mq, topic, prefix, caller, h) {
    Object.assign(this, { key, mq, topic, prefix, caller, h, p2p: false, last: performance.now(), tries: 0, dead: false, sendQ: Promise.resolve() });
    if (caller) this.call();
  }
  async relay(m) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, te.encode(JSON.stringify(m))));
    if (!this.dead) this.mq.pub(this.topic, cat([1], te.encode(this.prefix), iv, ct));
  }
  async onRelay(bytes) {
    let m; try { m = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, this.key, bytes.subarray(12)))); } catch { return; }
    if (m?.rtc) this.signal(m.rtc); else this.recv(m);
  }
  recv(m) { this.last = performance.now(); if (!this.dead) this.h.msg(m); }
  send(m) { if (this.p2p && this.r.readyState === 'open') this.r.send(JSON.stringify(m)); else this.sendQ = this.sendQ.then(() => this.relay(m)); }
  /** частые данные: старые не досылаются */
  fast(m) { if (this.p2p) { if (this.f.readyState === 'open' && this.f.bufferedAmount < 60000) this.f.send(JSON.stringify(m)); } else this.relay(m); }
  drop() { if (this.p2p) { this.p2p = false; this.h.mode?.('relay'); } }
  peer() {
    this.drop(); this.pc?.close(); // прямой связи пока снова нет: иначе частые данные уходят в ещё закрытый канал и теряются
    const pc = (this.pc = new RTCPeerConnection({ iceServers: ICE }));
    this.r = pc.createDataChannel('r', { negotiated: true, id: 1 });
    this.f = pc.createDataChannel('f', { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 });
    for (const c of [this.r, this.f]) c.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.recv(m); };
    const ready = () => { if (this.pc === pc && this.r.readyState === 'open' && this.f.readyState === 'open') { this.p2p = true; this.tries = 0; this.h.mode?.('p2p'); } };
    this.r.onopen = this.f.onopen = ready;
    this.ice = [];
    pc.onicecandidate = (e) => e.candidate && this.relay({ rtc: { ice: e.candidate.toJSON() } });
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc || this.dead || !['failed', 'closed', 'disconnected'].includes(pc.connectionState)) return;
      if (pc.connectionState === 'disconnected') return void setTimeout(() => this.pc === pc && pc.connectionState === 'disconnected' && this.lost(), 3000);
      this.lost();
    };
    return pc;
  }
  lost() { this.drop(); this.pc?.close(); if (this.caller && this.tries++ < 4) setTimeout(() => !this.dead && !this.p2p && this.call(), 4000 * this.tries); }
  async call() { const pc = this.peer(); await pc.setLocalDescription(await pc.createOffer()); this.relay({ rtc: { sdp: pc.localDescription.toJSON() } }); }
  async signal(s) {
    try {
      if (s.sdp?.type === 'offer') { const pc = this.peer(); await pc.setRemoteDescription(s.sdp); await pc.setLocalDescription(await pc.createAnswer()); this.relay({ rtc: { sdp: pc.localDescription.toJSON() } }); }
      else if (s.sdp) await this.pc.setRemoteDescription(s.sdp);
      else if (s.ice && this.pc) { if (!this.pc.remoteDescription) return void this.ice.push(s.ice); await this.pc.addIceCandidate(s.ice); }
      for (const c of this.ice?.splice(0) ?? []) await this.pc.addIceCandidate(c);
    } catch (e) { console.warn('rtc', e.message); }
  }
  close() { this.dead = true; this.pc?.close(); }
}

/** Адрес комнаты у посредника. Считается нарочно медленно, чтобы по адресу нельзя было быстро перебрать коды. */
async function base(code) {
  const k = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
  return 'prmn2/' + hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('peremena-room'), iterations: 400000 }, k, 112)));
}
const ID = 12; // длина номера гостя в байтах

/** лица большие, поэтому каждое уходит собеседнику один раз, а в списках остаётся короткий ключ */
const faceKey = (d) => { let a = 5381, b = 52711; for (let i = 0; i < d.length; i++) { const c = d.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; } return '#' + (a >>> 0).toString(36) + (b >>> 0).toString(36); };

export class HostNet {
  /** h: { msg(conn, m), leave(conn), state(текст) } */
  constructor(code, h) { this.code = code; this.h = h; this.links = new Map(); this.start(); this.watch = setInterval(() => { for (const [c, l] of this.links) if (performance.now() - l.last > 12000) this.drop(c); }, 2000); }
  async start() {
    this.base = await base(this.code); this.pair = await keyPair(); this.pub = await rawPub(this.pair);
    if (this.dead) return;
    const seen = new Set();
    this.mq = BROKERS.map((u) => new Mqtt(u, this.base + '/h', (b, mq) => this.on(b, mq), (mq) => { seen.add(mq.url); this.h.state?.('open'); }));
    setTimeout(() => { if (!seen.size && !this.dead) this.h.state?.('offline'); }, 9000);
  }
  async on(b, mq) {
    const id = td.decode(b.subarray(1, 1 + ID)); if (!/^[a-z0-9]{12}$/.test(id)) return;
    if (b[0] === 1) return this.links.get(id)?.onRelay(b.subarray(1 + ID));
    if (b[0] !== 0 || this.links.size >= 12 && !this.links.has(id)) return;
    const theirs = td.decode(b.subarray(1 + ID)), old = this.links.get(id), to = this.base + '/c/' + id, reply = () => mq.pub(to, cat([0], te.encode(this.pub)));
    if (old?.theirs === theirs) { if (old.mq === mq) reply(); return; } // повтор приветствия или второй брокер
    let key; try { key = await sharedKey(this.pair, theirs, this.code); } catch { return; }
    if (this.links.get(id)?.theirs === theirs) return;
    old?.close();
    const l = new Link(key, mq, to, '', false, { msg: (m) => { if (m?.t === 'bye') return this.drop(id); if (m?.t === 'hi') l.faces.clear(); this.h.msg(id, m); }, mode: (m) => this.h.mode?.(id, m) });
    l.theirs = theirs; l.faces = new Set(); this.links.set(id, l); reply();
  }
  pack(l, m) {
    const key = (k) => { if (!k?.face || k.face[0] === '#') return k; const f = faceKey(k.face); if (!l.faces.has(f)) { l.faces.add(f); l.send({ t: 'face', k: f, d: k.face }); } return { ...k, face: f }; };
    if (m.list && m.t === 'roster') return { ...m, list: m.list.map(key) };
    if (m.list) m = { ...m, list: m.list.map((p) => ({ ...p, look: key(p.look) })) };
    return m.roster ? { ...m, roster: m.roster.map(key) } : m;
  }
  send(c, m) { const l = this.links.get(c); if (l) l.send(this.pack(l, m)); }
  all(m) { for (const l of this.links.values()) l.send(this.pack(l, m)); }
  fast(m) { for (const l of this.links.values()) if (l.p2p || m.n % 6 === 0) l.fast(m); }
  drop(c) { const l = this.links.get(c); if (l) { l.close(); this.links.delete(c); this.h.leave(c); } }
  modes() { return [...this.links.values()].map((l) => (l.p2p ? 'p2p' : 'relay')); }
  close() { this.dead = true; clearInterval(this.watch); for (const l of this.links.values()) { l.send({ t: 'bye' }); setTimeout(() => l.close(), 300); } setTimeout(() => this.mq?.forEach((q) => q.close()), 500); }
}

export class GuestNet {
  /** h: { msg(m), state('search' | 'open' | 'lost' | 'none') } */
  constructor(code, h) {
    this.code = code; this.h = h; this.faces = new Map();
    this.id = sessionStorage.getItem('prmn-id') ?? [...crypto.getRandomValues(new Uint8Array(ID))].map((v) => 'abcdefghijkmnpqrstuvwxyz23456789'[v % 32]).join('');
    sessionStorage.setItem('prmn-id', this.id); this.start();
  }
  async start() {
    this.base = await base(this.code); await this.renew(); if (this.dead) return;
    this.mq = BROKERS.map((u) => new Mqtt(u, this.base + '/c/' + this.id, (b, mq) => this.on(b, mq), (mq) => this.hello(mq)));
    this.since = performance.now(); this.h.state('search');
    this.loop = setInterval(() => {
      const now = performance.now();
      if (!this.link) { this.mq.forEach((q) => this.hello(q)); if (now - this.since > (this.was ? 20000 : 14000) && !this.told) { this.told = true; this.h.state(this.was ? 'gone' : this.mq.some((q) => q.up) ? 'none' : 'offline'); } }
      else if (now - this.link.last > 5000) { this.link.close(); this.link = null; this.since = now; this.told = false; this.h.state('lost'); this.renew(); }
      else this.link.send({ t: 'p' }); // «я здесь»: пока человек выбирает фото, других сообщений от него нет
    }, 1300);
  }
  async renew() { this.pair = await keyPair(); this.pub = await rawPub(this.pair); }
  hello(mq) { mq.pub(this.base + '/h', cat([0], te.encode(this.id + this.pub))); }
  async on(b, mq) {
    if (b[0] === 1) return this.link?.onRelay(b.subarray(1));
    if (b[0] !== 0 || this.link || this.busy) return;
    this.busy = true;
    try { const key = await sharedKey(this.pair, td.decode(b.subarray(1)), this.code); if (!this.dead) { this.link = new Link(key, mq, this.base + '/h', this.id, true, { msg: (m) => this.recv(m), mode: (m) => this.h.mode?.(m) }); this.was = true; this.h.state('open'); } } catch { /* чужой ответ */ }
    this.busy = false;
  }
  recv(m) {
    if (m?.t === 'face') { if (typeof m.k === 'string' && this.faces.size < 120) { this.faces.set(m.k, m.d); this.h.msg({ t: 'face', k: m.k }); } return; }
    if (m?.t === 'bye') { this.close(); return this.h.state('gone'); }
    this.h.msg(m);
  }
  face(k) { return k?.[0] === '#' ? this.faces.get(k) ?? null : k; }
  send(m) { this.link?.send(m); }
  fast(m) { this.link?.fast(m); }
  get mode() { return this.link ? (this.link.p2p ? 'p2p' : 'relay') : 'none'; }
  close() { this.dead = true; clearInterval(this.loop); const l = this.link; l?.send({ t: 'bye' }); setTimeout(() => { l?.close(); this.mq?.forEach((q) => q.close()); }, 300); }
}
