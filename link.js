// Joins phones to the TV page, straight from one browser to the other (WebRTC).
// To find each other, the two swap one short note each through free public message relays (RELAYS below).
// The relays are open to anyone, so the notes are locked with a key made from the room code. Once a phone is
// connected, the driving goes directly between the phone and the TV page, and the relays aren't involved.
// Older tablets run this too, so no optional chaining in here.
/* exported Link */
var Link = (function () {
  const RELAYS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']; // all are used at once, so one can be down
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }; // these tell each side its own internet address
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no letters that look like numbers
  const SILENT = 6000; // milliseconds without a word before someone counts as gone
  const MAX_LINKS = 16; // phones connected to one TV page at once, including ones still choosing a name
  const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => LETTERS[v % LETTERS.length]).join('');
  const bytes = text => new TextEncoder().encode(text), words = b => new TextDecoder().decode(b);

  // ---- Locking the notes: the room code gives both the key and the name of the place where notes are left ----
  function secrets(room) {
    return crypto.subtle.importKey('raw', bytes(room), 'PBKDF2', false, ['deriveBits'])
      .then(k => crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes('family-racers'), iterations: 200000 }, k, 512))
      .then(bits => crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt'])
        .then(key => ({ key: key, place: 'family-racers/' + Array.from(new Uint8Array(bits, 32, 16), b => ('0' + b.toString(16)).slice(-2)).join('') })));
  }
  const lock = (key, note) => { const iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, bytes(JSON.stringify(note))).then(d => { const all = new Uint8Array(12 + d.byteLength); all.set(iv); all.set(new Uint8Array(d), 12); return all; }); };
  const unlock = (key, all) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12)).then(d => JSON.parse(words(d)));

  // ---- One relay. This is the small part of the MQTT 3.1.1 language that is needed: sign in, listen in one place, leave a note ----
  function relay(url, place, hear, state) {
    const text = t => { const b = bytes(t); return [b.length >> 8, b.length & 255].concat(Array.from(b)); };
    const packet = (kind, body) => { const size = []; let n = body.length; do { let d = n % 128; n = n >> 7; if (n) d |= 128; size.push(d); } while (n); return new Uint8Array([kind].concat(size, body)); };
    let ws, beat, closed = false, ready = false, wait = 2000;
    const send = p => { if (ws && ws.readyState === 1) ws.send(p); };
    function packetIn(kind, body) {
      if (kind === 2) { if (body[1]) return ws.close(); send(packet(0x82, [0, 1].concat(text(place), [0]))); } // signed in, so start listening
      if (kind === 9) { ready = true; wait = 2000; state(); }
      if (kind === 3) hear(body.slice(2 + (body[0] << 8 | body[1])));
    }
    function open() {
      let left = new Uint8Array(0); // packets can arrive in pieces, or several at once
      ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
      ws.onopen = () => { send(packet(0x10, text('MQTT').concat([4, 2, 0, 60], text('racer' + code(16))))); clearInterval(beat); beat = setInterval(() => send(new Uint8Array([0xC0, 0])), 25000); };
      ws.onmessage = e => {
        const more = new Uint8Array(e.data), all = new Uint8Array(left.length + more.length); all.set(left); all.set(more, left.length); left = all;
        for (;;) {
          let size = 0, at = 1, d = 128; while (d & 128 && at < left.length && at < 5) { d = left[at]; size += (d & 127) << 7*(at - 1); at++; }
          if (d & 128 || left.length < at + size) return;
          const kind = left[0] >> 4, body = left.slice(at, at + size); left = left.slice(at + size); packetIn(kind, body);
        }
      };
      ws.onclose = () => { clearInterval(beat); ready = false; if (closed) return; state(); setTimeout(() => closed || open(), wait); wait = Math.min(30000, wait*2); };
    }
    open();
    return { ready: () => ready, leave: (there, note) => { if (ready) send(packet(0x30, text(there).concat(Array.from(note)))); }, close: () => { closed = true; clearInterval(beat); ws.close(); } };
  }
  // All the relays together. state(true or false) says whether at least one is working
  function relays(place, key, hear, state) {
    const all = [], now = () => state(all.some(r => r.ready()));
    RELAYS.forEach(url => all.push(relay(url, place, note => { unlock(key, note).then(hear).catch(() => {}); }, now)));
    return { leave: (there, note) => lock(key, note).then(b => all.forEach(r => r.leave(there, b))), close: () => all.forEach(r => r.close()) };
  }

  // ---- One connection. It looks like a WebSocket (send, close, readyState, onopen, onmessage, onclose) ----
  function connection() {
    const pc = new RTCPeerConnection(ICE), born = Date.now(); let channel = null, heard = 0;
    const me = { pc: pc, readyState: 0, onopen: null, onmessage: null, onclose: null,
      get bufferedAmount() { return channel ? channel.bufferedAmount : 0; },
      send: text => { if (channel && channel.readyState === 'open') channel.send(text); },
      close: () => { if (me.readyState === 3) return; me.readyState = 3; clearInterval(watch); try { if (channel) channel.close(); pc.close(); } catch (_) { /* already closed */ } if (me.onclose) me.onclose(); },
      use: ch => { channel = ch;
        const opened = () => { if (me.readyState) return; me.readyState = 1; heard = Date.now(); if (me.onopen) me.onopen(); };
        ch.onopen = opened; ch.onclose = me.close; if (ch.readyState === 'open') opened();
        ch.onmessage = e => { heard = Date.now(); if (e.data === 'ping') return me.send('pong'); if (e.data !== 'pong' && me.onmessage) me.onmessage(e); }; },
      // This side's half of the introduction, once it knows its own addresses (or after 2 seconds with the ones it has)
      describe: made => pc.setLocalDescription(made).then(() => new Promise(done => {
        const finish = () => done({ type: pc.localDescription.type, sdp: pc.localDescription.sdp });
        if (pc.iceGatheringState === 'complete') return finish();
        pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && finish()); setTimeout(() => pc.localDescription && finish(), 2000); })) };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') me.close(); };
    const watch = setInterval(() => { me.send('ping'); if (me.readyState ? Date.now() - heard > SILENT : Date.now() - born > 20000) me.close(); }, 1500);
    return me;
  }

  return {
    code: code,
    // The TV page. arrive(connection) is called for each phone, and state(true or false) says whether phones can find this room
    host: (room, arrive, state) => {
      const links = new Map(); // the phone's own code -> its connection and our answer
      secrets(room).then(s => {
        const post = relays(s.place + '/tv', s.key, m => {
          if (!m || typeof m.link !== 'string' || !/^[A-Z0-9]{10}$/.test(m.link) || !m.offer) return;
          const there = s.place + '/' + m.link, known = links.get(m.link);
          if (known) { if (known.answer) post.leave(there, { answer: known.answer }); return; } // it asked again, so perhaps the answer got lost
          if (links.size >= MAX_LINKS) return;
          const c = connection(), entry = { answer: null }, gone = () => links.delete(m.link); links.set(m.link, entry); c.onclose = gone;
          c.pc.ondatachannel = e => { c.onopen = () => { arrive(c); const after = c.onclose; c.onclose = () => { gone(); if (after && after !== gone) after(); }; }; c.use(e.channel); };
          c.pc.setRemoteDescription(m.offer).then(() => c.pc.createAnswer()).then(c.describe).then(answer => { entry.answer = answer; return post.leave(there, { answer: answer }); }).catch(c.close);
        }, state);
      }).catch(() => state(false));
    },
    // A phone. If the room can't be found within 20 seconds, it closes
    join: room => {
      const link = code(10), c = connection(); let post = null, again = null, answered = false;
      c.use(c.pc.createDataChannel('race'));
      const finish = () => { clearInterval(again); if (post) post.close(); post = null; };
      Promise.all([secrets(room), c.pc.createOffer().then(c.describe)]).then(([s, offer]) => {
        if (c.readyState) return;
        const ask = () => { if (post && !answered) post.leave(s.place + '/tv', { link: link, offer: offer }); };
        post = relays(s.place + '/' + link, s.key, m => { if (answered || !m || !m.answer) return; answered = true; c.pc.setRemoteDescription(m.answer).catch(c.close); }, working => { if (working) ask(); });
        again = setInterval(() => { if (c.readyState) finish(); else ask(); }, 2000);
      }).catch(c.close);
      return c;
    }
  };
})();
