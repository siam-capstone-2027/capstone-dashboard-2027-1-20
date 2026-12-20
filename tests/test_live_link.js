'use strict';
const { Hub, Receiver, backoffMs, crc16, seal, verify } = require('../js/live-link.js');
let pass = 0, fail = 0;
function check(name, ok) { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; }

/* CRC cross-language vector: Python live_link.crc16 must match this. */
check('crc vector matches python', crc16('{"a":1}') === 0x7299);
console.log('CRC_VECTOR ' + crc16('{"a":1}').toString(16));

/* Snapshot on connect applies atomically in one callback. */
{
  const hub = new Hub({ session: 't1' });
  hub.publish({ hr: 75, spo2: 97, temp: 36.5, battery: 82, motion: 'Stationary' });
  let calls = 0, seen = null;
  const rx = new Receiver({ onApply: (s) => { calls++; seen = { ...s }; } });
  check('snapshot applied', rx.receive(hub.snapshot()) === 'applied');
  check('snapshot atomic single callback', calls === 1 && seen.hr === 75 && seen.motion === 'Stationary');
  check('snapshot sets expected seq', rx.lastSeq() === 1);
}

/* Packet loss: gap detected, resend replays missing packet, no loss. */
{
  const hub = new Hub({ session: 't2' });
  const applied = [];
  let gapFrom = null;
  const rx = new Receiver({ onApply: (s, p) => applied.push(p.seq), onGap: (from) => { gapFrom = from; } });
  rx.receive(hub.snapshot());
  const p1 = hub.publish({ hr: 76 });
  const p2 = hub.publish({ hr: 77 });
  const p3 = hub.publish({ hr: 78 });
  rx.receive(p1);
  check('lost packet creates gap', rx.receive(p3) === 'buffered' && gapFrom === 2);
  const replay = hub.handle(rx.resendPacket());
  replay.forEach((p) => rx.receive(p));
  check('resend fills gap in order', JSON.stringify(applied) === JSON.stringify([0, 1, 2, 3]));
  check('ack is cumulative', rx.ackPacket().ackSeq === 3);
  check('duplicate rejected', rx.receive(p2) === 'duplicate' && rx.stats.duplicates >= 1 && applied.length === 4);
}

/* Reorder: out-of-order buffered then drained in sequence order. */
{
  const hub = new Hub({ session: 't3' });
  const applied = [];
  const rx = new Receiver({ onApply: (s, p) => applied.push(p.seq) });
  rx.receive(hub.snapshot());
  const packets = [hub.publish({ hr: 1 }), hub.publish({ hr: 2 }), hub.publish({ hr: 3 }), hub.publish({ hr: 4 })];
  [packets[2], packets[0], packets[3], packets[1]].forEach((p) => rx.receive(p));
  check('reorder drained in order', JSON.stringify(applied) === JSON.stringify([0, 1, 2, 3, 4]));
  check('final state is newest', rx.state.hr === 4);
}

/* Corrupt packet rejected by CRC, state unchanged. */
{
  const hub = new Hub({ session: 't4' });
  const rx = new Receiver({});
  rx.receive(hub.snapshot());
  const p = hub.publish({ hr: 200 });
  const bad = { ...p, payload: { hr: 55 } };
  check('corrupt rejected', rx.receive(bad) === 'corrupt' && rx.state.hr === undefined);
  check('good packet still applies after corrupt', rx.receive(p) === 'applied' && rx.state.hr === 200);
}

/* Reconnect: hello with lastSeq replays only missed packets. */
{
  const hub = new Hub({ session: 't5' });
  const rx = new Receiver({});
  rx.receive(hub.snapshot());
  rx.receive(hub.publish({ hr: 70 }));
  hub.publish({ hr: 71 }); hub.publish({ hr: 72 });   // missed while offline
  const replay = hub.handle(rx.helloPacket());
  check('reconnect replay count', replay.length === 2 && replay[0].seq === 2);
  replay.forEach((p) => rx.receive(p));
  check('reconnect no loss no mismatch', rx.state.hr === 72 && rx.lastSeq() === 3);
}

/* Gap larger than replay buffer heals by snapshot. */
{
  const hub = new Hub({ session: 't6', bufferSize: 3 });
  const rx = new Receiver({});
  rx.receive(hub.snapshot());
  for (let i = 1; i <= 10; i++) hub.publish({ hr: 60 + i });
  const reply = hub.handle(rx.helloPacket());
  check('oversize gap returns snapshot', reply.length === 1 && reply[0].type === 'snapshot');
  rx.receive(reply[0]);
  check('snapshot heals state', rx.state.hr === 70 && rx.lastSeq() === 10);
}

/* New session (source restart) requires snapshot, never guesses order. */
{
  const hubA = new Hub({ session: 'old' });
  const rx = new Receiver({});
  rx.receive(hubA.snapshot());
  const hubB = new Hub({ session: 'new' });
  check('unknown session not applied', rx.receive(hubB.publish({ hr: 99 })) === 'buffered');
  rx.receive(hubB.snapshot());
  check('restart snapshot applies', rx.state.hr === 99 && rx.session === 'new');
}

/* Heartbeat RTT, latency and stale detection. */
{
  let clock = 100000;
  const hub = new Hub({ session: 't7', now: () => clock });
  const rx = new Receiver({ now: () => clock });
  rx.receive(hub.snapshot());
  clock += 40;
  const pong = hub.handle(rx.pingPacket())[0];
  clock += 25;
  rx.receive(pong);
  check('rtt measured', rx.rttMs === 25);
  check('fresh not stale', rx.isStale(clock, 3000) === false);
  check('stale after limit', rx.isStale(clock + 3001, 3000) === true);
  const p = hub.publish({ hr: 80 });
  clock += 12;
  rx.receive(p);
  check('latency measured', rx.latencyMs === 12);
}

/* Fast reconnect backoff: first retry is sub-second, capped at ~5s. */
check('backoff fast first retry', backoffMs(0) >= 250 && backoffMs(0) < 400);
check('backoff capped', backoffMs(20) >= 5000 && backoffMs(20) < 5200);

/* Seal/verify round trip with unicode motion text. */
{
  const p = seal({ v: 1, type: 'telemetry', session: 'x', seq: 1, ts: 1, payload: { motion: 'Stopped — obstacle ahead', temp: 36.5 } });
  check('unicode seal verifies', verify(p));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
