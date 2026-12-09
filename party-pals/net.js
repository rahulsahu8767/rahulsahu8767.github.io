// Phone <-> screen link. Works from anywhere (any Wi-Fi / mobile data):
//  1) direct WebRTC (PeerJS, fastest)   2) fallback relay over public MQTT brokers (always reachable over HTTPS/WSS).
// The screen ("host") listens on both. A pad tries WebRTC first, then switches to the relay after 5 s.
// Messages pad->host: {t:"mv",d} {t:"act",a}   host->pad: {t:"you",...} {t:"buzz",ms} {t:"phase",p} {t:"full"}
const PREFIX = "partypals-v1-", TOPIC = "partypals/v1/";
const BROKERS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const code4 = () => Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join("");

function relay(onConnect) {
  // connect to every broker; use whichever works (messages are sent on all live ones, deduped by seq on receive)
  const clients = BROKERS.map((url) => { const c = mqtt.connect(url, { reconnectPeriod: 2000, connectTimeout: 6000, clean: true }); c.on("connect", () => onConnect(c)); return c; });
  return { pub: (topic, m) => clients.forEach((c) => c.connected && c.publish(topic, JSON.stringify(m))), clients };
}

export function host(onMsg, onJoin, onLeave, onReady) {
  let code = localStorage.getItem("pp_party_code") || code4(), peer, tries = 0, ready = false;
  const conns = new Map(), mq = new Map();   // mq: padId -> {last, seq}
  const up = () => { if (!ready) { ready = true; localStorage.setItem("pp_party_code", code); onReady(code); } };
  function open() {
    peer = new Peer(PREFIX + code, { debug: 0 });
    peer.on("open", up);
    peer.on("error", (e) => {
      if (e.type === "unavailable-id" && tries++ < 5) { code = code4(); peer.destroy(); open(); }
      else if (["network", "server-error", "socket-error"].includes(e.type)) setTimeout(() => { peer.destroy(); open(); }, 3000);
    });
    peer.on("disconnected", () => { try { peer.reconnect(); } catch (_) {} });
    peer.on("connection", (c) => {
      c.on("open", () => { conns.set(c.peer, c); onJoin(c.peer, (m) => c.open && c.send(m), c.metadata || {}); });
      c.on("data", (m) => onMsg(c.peer, m));
      const bye = () => { if (conns.delete(c.peer)) onLeave(c.peer); };
      c.on("close", bye); c.on("error", bye);
    });
  }
  open();
  // relay side
  const R = relay((c) => { c.subscribe(TOPIC + code + "/up"); up(); });
  R.clients.forEach((c) => c.on("message", (topic, buf) => {
    let w; try { w = JSON.parse(buf); } catch (_) { return; }
    if (!w.id) return;
    const key = "mq:" + w.id; let s = mq.get(key);
    if (w.hello && s) s.seq = -1;                              // pad reloaded: restart its counter
    if (w.seq !== undefined && s && w.seq <= s.seq) return;   // duplicate from the 2nd broker   // duplicate from the 2nd broker
    if (!s) { if (!w.hello) return; s = { seq: -1 }; mq.set(key, s); onJoin(key, (m) => R.pub(TOPIC + code + "/down/" + w.id, m), { id: w.id }); }
    s.seq = w.seq ?? s.seq; s.last = Date.now();
    if (w.m) onMsg(key, w.m);
  }));
  setInterval(() => { for (const [k, s] of mq) if (Date.now() - s.last > 15000) { mq.delete(k); onLeave(k); } }, 3000);
  return { get code() { return code; } };
}

export function pad(code, onMsg, onState) {
  code = code.toUpperCase();
  const id = localStorage.getItem("pp_pad") || Math.random().toString(36).slice(2, 10);
  localStorage.setItem("pp_pad", id);
  let conn = null, mode = null, R = null, seq = 0, ping = null;
  function useRelay() {
    if (mode) return; mode = "relay"; try { peer && peer.destroy(); } catch (_) {}
    let joined = false;
    R = relay((c) => { c.subscribe(TOPIC + code + "/down/" + id); send0({ hello: true }); });
    R.clients.forEach((c) => c.on("message", (t, buf) => {
      let m; try { m = JSON.parse(buf); } catch (_) { return; }
      if (!joined) { joined = true; onState("on", "relay"); }
      onMsg(m);
    }));
    ping = setInterval(() => send0({}), 5000);
    setTimeout(() => { if (!joined) onState("nohost"); }, 12000);
  }
  function send0(extra) { R.pub(TOPIC + code + "/up", { id, seq: seq++, ...extra }); }
  if (/relay=1/.test(location.search)) { useRelay(); return { send: (m) => mode === "relay" && send0({ m }) }; }
  var peer = new Peer({ debug: 0 });
  peer.on("open", () => {
    conn = peer.connect(PREFIX + code, { reliable: true, metadata: { id } });
    conn.on("open", () => { if (mode) return; mode = "p2p"; onState("on", "direct"); });
    conn.on("data", onMsg);
    conn.on("close", () => { if (mode === "p2p") onState("off"); });
  });
  peer.on("error", () => useRelay());
  setTimeout(() => { if (!mode) useRelay(); }, 5000);
  return { send: (m) => { if (mode === "p2p" && conn.open) conn.send(m); else if (mode === "relay") send0({ m }); } };
}
