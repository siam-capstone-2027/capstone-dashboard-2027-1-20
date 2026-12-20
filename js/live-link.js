/* NOVA Live Link — immediate, ordered, loss-checked dashboard connection.
   Shared protocol for browser simulation, Proteus bridge, Raspberry Pi and
   real hardware. Data packets carry session, sequence, timestamp and
   CRC-16/CCITT-FALSE over canonical JSON. Receiver applies packets only in
   order, rejects duplicates and corrupt packets, buffers out-of-order
   packets and requests resend for gaps. Hub keeps a replay buffer and
   sends a full snapshot when replay is no longer possible.
   Honest limit: no loss is guaranteed only while the gap stays inside the
   replay buffer and the source keeps running. A source restart or a gap
   larger than the buffer is healed by snapshot, not by replay. Physical
   network delay can never be zero. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LiveLink = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function canonical(value) {
    if (value === null || typeof value !== 'object') {
      if (typeof value === 'number' && Number.isInteger(value)) return value;
      return value;
    }
    if (Array.isArray(value)) return value.map(canonical);
    var out = {};
    Object.keys(value).sort().forEach(function (k) { out[k] = canonical(value[k]); });
    return out;
  }
  function canonicalText(packet) {
    var copy = {};
    Object.keys(packet).forEach(function (k) { if (k !== 'crc') copy[k] = packet[k]; });
    return JSON.stringify(canonical(copy));
  }
  function crc16(text) {
    var bytes = typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(text)
      : Buffer.from(text, 'utf8');
    var crc = 0xFFFF;
    for (var i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (var b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc;
  }
  function seal(packet) { packet.crc = crc16(canonicalText(packet)); return packet; }
  function verify(packet) {
    return !!packet && typeof packet.crc === 'number' && crc16(canonicalText(packet)) === packet.crc;
  }
  function nowMs() { return Date.now(); }
  function newSession() {
    return 's-' + nowMs().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /* ---------------- Hub (source side: simulation / Pi / bridge) -------- */
  function Hub(options) {
    options = options || {};
    this.session = options.session || newSession();
    this.bufferSize = options.bufferSize || 1000;
    this.seq = 0;
    this.buffer = [];           // replay buffer, oldest first
    this.state = {};            // merged latest state for snapshot
    this.lastAck = 0;
    this.now = options.now || nowMs;
  }
  Hub.prototype.publish = function (payload, type) {
    this.seq += 1;
    Object.assign(this.state, payload);
    var packet = seal({
      v: 1, type: type || 'telemetry', session: this.session,
      seq: this.seq, ts: this.now(), payload: payload
    });
    this.buffer.push(packet);
    while (this.buffer.length > this.bufferSize) this.buffer.shift();
    return packet;
  };
  Hub.prototype.snapshot = function () {
    return seal({
      v: 1, type: 'snapshot', session: this.session,
      seq: this.seq, ts: this.now(), payload: Object.assign({}, this.state)
    });
  };
  Hub.prototype.oldestSeq = function () {
    return this.buffer.length ? this.buffer[0].seq : this.seq + 1;
  };
  /* Answer a hello/resend. Returns packets to send, in order. */
  Hub.prototype.replayFrom = function (lastSeq, session) {
    if (session !== this.session || lastSeq == null || lastSeq < this.oldestSeq() - 1 || lastSeq > this.seq) {
      return [this.snapshot()];
    }
    if (lastSeq === this.seq) return [this.snapshot()];
    return this.buffer.filter(function (p) { return p.seq > lastSeq; });
  };
  Hub.prototype.handle = function (packet) {
    if (!verify(packet)) return [];
    if (packet.type === 'hello') return this.replayFrom(packet.lastSeq, packet.session);
    if (packet.type === 'resend') return this.replayFrom((packet.fromSeq || 1) - 1, packet.session);
    if (packet.type === 'ack') { this.lastAck = Math.max(this.lastAck, packet.ackSeq || 0); return []; }
    if (packet.type === 'ping') {
      return [seal({ v: 1, type: 'pong', session: this.session, seq: this.seq, ts: this.now(), echo: packet.ts })];
    }
    return [];
  };

  /* ---------------- Receiver (dashboard side) --------------------------- */
  function Receiver(options) {
    options = options || {};
    this.onApply = options.onApply || function () {};
    this.onGap = options.onGap || function () {};
    this.maxBuffer = options.maxBuffer || 1000;
    this.now = options.now || nowMs;
    this.session = null;
    this.expected = null;       // next sequence to apply
    this.pending = new Map();   // out-of-order packets by seq
    this.state = {};
    this.lastRxAt = 0;
    this.latencyMs = null;
    this.rttMs = null;
    this.stats = { applied: 0, duplicates: 0, corrupt: 0, gaps: 0, snapshots: 0, buffered: 0 };
  }
  Receiver.prototype.lastSeq = function () {
    return this.expected == null ? null : this.expected - 1;
  };
  Receiver.prototype.ackPacket = function () {
    return seal({ v: 1, type: 'ack', session: this.session, seq: 0, ts: this.now(), ackSeq: this.lastSeq() || 0 });
  };
  Receiver.prototype.helloPacket = function () {
    return seal({ v: 1, type: 'hello', session: this.session, seq: 0, ts: this.now(), lastSeq: this.lastSeq() });
  };
  Receiver.prototype.resendPacket = function () {
    return seal({ v: 1, type: 'resend', session: this.session, seq: 0, ts: this.now(), fromSeq: this.expected });
  };
  Receiver.prototype.pingPacket = function () {
    return seal({ v: 1, type: 'ping', session: this.session, seq: 0, ts: this.now() });
  };
  Receiver.prototype.isStale = function (at, limitMs) {
    if (!this.lastRxAt) return true;
    return ((at == null ? this.now() : at) - this.lastRxAt) > (limitMs || 3000);
  };
  Receiver.prototype._apply = function (packet) {
    /* Atomic: build the full next state first, then one callback. */
    var next = Object.assign({}, this.state, packet.payload);
    this.state = next;
    this.expected = packet.seq + 1;
    this.stats.applied += 1;
    this.onApply(next, packet);
  };
  Receiver.prototype._drain = function () {
    while (this.pending.has(this.expected)) {
      var packet = this.pending.get(this.expected);
      this.pending.delete(this.expected);
      this._apply(packet);
    }
  };
  /* Returns 'applied' | 'duplicate' | 'buffered' | 'corrupt' | 'control'. */
  Receiver.prototype.receive = function (packet) {
    if (!verify(packet)) { this.stats.corrupt += 1; return 'corrupt'; }
    this.lastRxAt = this.now();
    var age = this.lastRxAt - packet.ts;
    if (age >= 0 && age < 10000) this.latencyMs = age;
    if (packet.type === 'pong') {
      var rtt = this.lastRxAt - packet.echo;
      if (rtt >= 0 && rtt < 10000) this.rttMs = rtt;
      return 'control';
    }
    if (packet.type === 'snapshot') {
      if (this.session === packet.session && this.expected != null && packet.seq === this.lastSeq()) {
        this.stats.duplicates += 1;
        return 'duplicate';
      }
      this.session = packet.session;
      this.pending.clear();
      this.state = {};
      this.stats.snapshots += 1;
      this._apply(packet);
      return 'applied';
    }
    if (packet.type !== 'telemetry') return 'control';
    if (this.session !== packet.session || this.expected == null) {
      /* Unknown session: never guess order. Ask for a snapshot. */
      this.stats.gaps += 1;
      this.onGap(null, packet);
      return 'buffered';
    }
    if (packet.seq < this.expected || this.pending.has(packet.seq)) {
      this.stats.duplicates += 1;
      return 'duplicate';
    }
    if (packet.seq > this.expected) {
      if (this.pending.size >= this.maxBuffer) { this.stats.gaps += 1; this.onGap(this.expected, packet); return 'buffered'; }
      this.pending.set(packet.seq, packet);
      this.stats.buffered += 1;
      this.stats.gaps += 1;
      this.onGap(this.expected, packet);
      return 'buffered';
    }
    this._apply(packet);
    this._drain();
    return 'applied';
  };

  /* ---------------- WebSocket client with fast reconnect ---------------- */
  function backoffMs(attempt) {
    var base = Math.min(250 * Math.pow(2, attempt), 5000);
    return base + Math.floor(Math.random() * 100);
  }
  function Client(options) {
    options = options || {};
    this.url = options.url;
    this.onState = options.onState || function () {};
    this.onStatus = options.onStatus || function () {};
    this.WebSocketImpl = options.WebSocketImpl || (typeof WebSocket !== 'undefined' ? WebSocket : null);
    this.heartbeatMs = options.heartbeatMs || 1000;
    this.staleMs = options.staleMs || 3000;
    this.socket = null;
    this.attempt = 0;
    this.manualStop = false;
    this.connected = false;
    var self = this;
    this.receiver = new Receiver({
      onApply: function (state, packet) {
        self.connected = true;
        self.attempt = 0;
        self.onState(state, packet);
        self._send(self.receiver.ackPacket());
        self._status();
      },
      onGap: function () { self._send(self.receiver.resendPacket()); }
    });
  }
  Client.prototype._status = function () {
    this.onStatus({
      connected: this.connected && !this.receiver.isStale(null, this.staleMs),
      latencyMs: this.receiver.latencyMs,
      rttMs: this.receiver.rttMs,
      lastSeq: this.receiver.lastSeq(),
      stale: this.receiver.isStale(null, this.staleMs),
      stats: this.receiver.stats
    });
  };
  Client.prototype._send = function (packet) {
    if (this.socket && this.socket.readyState === 1) {
      try { this.socket.send(JSON.stringify(packet)); } catch (e) { /* reconnect heals */ }
    }
  };
  Client.prototype.connect = function (url) {
    if (url) this.url = url;
    this.manualStop = false;
    if (!this.url || !this.WebSocketImpl) { this._status(); return; }
    var self = this;
    try { this.socket = new this.WebSocketImpl(this.url); }
    catch (e) { this._scheduleReconnect(); return; }
    this.socket.onopen = function () {
      /* Immediate snapshot/replay request: no waiting for next telemetry. */
      self._send(self.receiver.helloPacket());
      self._send(self.receiver.pingPacket());
      clearInterval(self._heartbeat);
      self._heartbeat = setInterval(function () {
        self._send(self.receiver.pingPacket());
        self._status();
        if (self.receiver.isStale(null, self.staleMs) && self.socket) {
          try { self.socket.close(); } catch (e) { /* already closed */ }
        }
      }, self.heartbeatMs);
    };
    this.socket.onmessage = function (ev) {
      var packet;
      try { packet = JSON.parse(ev.data); } catch (e) { return; }
      /* Legacy plain telemetry from an old bridge: accept, mark unsequenced. */
      if (packet && packet.crc == null && (packet.hr != null || packet.spo2 != null || packet.motion)) {
        self.connected = true;
        self.receiver.lastRxAt = nowMs();
        self.onState(packet, { type: 'legacy', seq: null });
        self._status();
        return;
      }
      if (packet && packet.type === 'telemetry' && packet.data) packet = packet.data;
      self.receiver.receive(packet);
      self._status();
    };
    this.socket.onclose = function () {
      clearInterval(self._heartbeat);
      self.connected = false;
      self._status();
      self._scheduleReconnect();
    };
    this.socket.onerror = function () {
      try { self.socket.close(); } catch (e) { /* onclose reconnects */ }
    };
  };
  Client.prototype._scheduleReconnect = function () {
    if (this.manualStop) return;
    var self = this;
    clearTimeout(this._reconnectTimer);
    this._reconnectTimer = setTimeout(function () { self.connect(); }, backoffMs(this.attempt));
    this.attempt += 1;
  };
  Client.prototype.disconnect = function () {
    this.manualStop = true;
    clearTimeout(this._reconnectTimer);
    clearInterval(this._heartbeat);
    this.connected = false;
    if (this.socket) try { this.socket.close(); } catch (e) { /* already closed */ }
    this._status();
  };

  return {
    crc16: crc16, seal: seal, verify: verify, canonicalText: canonicalText,
    Hub: Hub, Receiver: Receiver, Client: Client, backoffMs: backoffMs
  };
});
