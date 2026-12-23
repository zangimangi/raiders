// PeerJSによるP2P接続。ホスト権威：ゲストは入力を送り、ホストはスナップショットを配る。
const PREFIX = 'csoul-';

export function makeCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[(Math.random() * chars.length) | 0];
  return s;
}

export class HostNet {
  constructor(callbacks) {
    this.cb = callbacks;
    this.code = makeCode();
    this.members = new Map(); // pid -> {conn, name}
    this.nextGuest = 1;
    this.peer = new Peer(PREFIX + this.code, { debug: 0 });
    this.peer.on('open', () => this.cb.onReady && this.cb.onReady(this.code));
    this.peer.on('error', err => this.cb.onError && this.cb.onError(err));
    this.peer.on('connection', conn => {
      conn.on('data', msg => this.handle(conn, msg));
      conn.on('close', () => {
        for (const [pid, m] of this.members) {
          if (m.conn === conn) {
            this.members.delete(pid);
            this.cb.onLeave && this.cb.onLeave(pid);
            this.broadcastLobby();
          }
        }
      });
    });
  }
  handle(conn, msg) {
    if (!msg || !msg.t) return;
    if (msg.t === 'hello') {
      if (this.members.size >= 2) { try { conn.send({ t: 'full' }); } catch (e) {} return; }
      const pid = 'g' + this.nextGuest++;
      this.members.set(pid, { conn, name: msg.name || 'ゲスト' });
      this.cb.onJoin && this.cb.onJoin(pid, msg.name);
      this.broadcastLobby();
      return;
    }
    let pid = null;
    for (const [id, m] of this.members) if (m.conn === conn) pid = id;
    if (!pid) return;
    if (msg.t === 'input') this.cb.onInput && this.cb.onInput(pid, msg.input);
    else if (msg.t === 'pick') this.cb.onPick && this.cb.onPick(pid, msg.id);
    else if (msg.t === 'ping') { try { conn.send({ t: 'pong', ts: msg.ts }); } catch (e) {} }
    else if (msg.t === 'debugT') this.cb.onDebugT && this.cb.onDebugT();
  }
  memberList(selfName) {
    return [{ pid: 'host', name: selfName }, ...[...this.members.entries()].map(([pid, m]) => ({ pid, name: m.name }))];
  }
  broadcastLobby() { this.cb.onLobbyChanged && this.cb.onLobbyChanged(); }
  sendTo(pid, msg) {
    const m = this.members.get(pid);
    if (m) { try { m.conn.send(msg); } catch (e) {} }
  }
  broadcast(msg) {
    for (const m of this.members.values()) { try { m.conn.send(msg); } catch (e) {} }
  }
  playerIds(selfName) { return this.memberList(selfName).map(m => m.pid); }
  destroy() { try { this.peer.destroy(); } catch (e) {} }
}

export class GuestNet {
  constructor(code, name, callbacks) {
    this.cb = callbacks;
    this.peer = new Peer({ debug: 0 });
    this.conn = null;
    this.peer.on('open', () => {
      this.conn = this.peer.connect(PREFIX + code, { reliable: true });
      this.conn.on('open', () => {
        this.send({ t: 'hello', name });
        this.cb.onConnected && this.cb.onConnected();
      });
      this.conn.on('data', msg => this.handle(msg));
      this.conn.on('close', () => this.cb.onHostGone && this.cb.onHostGone());
      this.conn.on('error', () => {});
    });
    this.peer.on('error', err => this.cb.onError && this.cb.onError(err));
  }
  handle(msg) {
    if (!msg || !msg.t) return;
    switch (msg.t) {
      case 'lobby': this.cb.onLobby && this.cb.onLobby(msg); break;
      case 'start': this.cb.onStart && this.cb.onStart(msg); break;
      case 'snap': this.cb.onSnap && this.cb.onSnap(msg.snap); break;
      case 'offer': this.cb.onOffer && this.cb.onOffer(msg.options); break;
      case 'event': this.cb.onEvent && this.cb.onEvent(msg.evt); break;
      case 'pong': this.cb.onPong && this.cb.onPong(msg.ts); break;
      case 'full': this.cb.onError && this.cb.onError({ type: 'room-full' }); break;
    }
  }
  send(msg) { if (this.conn && this.conn.open) { try { this.conn.send(msg); } catch (e) {} } }
  sendInput(input) { this.send({ t: 'input', input }); }
  sendPick(id) { this.send({ t: 'pick', id }); }
  sendPing(ts) { this.send({ t: 'ping', ts }); }
  sendDebugT() { this.send({ t: 'debugT' }); }
  destroy() { try { this.peer.destroy(); } catch (e) {} }
}
