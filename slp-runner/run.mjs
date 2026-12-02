// SiteLocalizer cloud runner: opens the same app page in headless Chrome and translates pages claimed from the worker.
import puppeteer from 'puppeteer-core';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const W = process.env.SLP_API || 'https://slp-fetch.rahulsahu-ai.workers.dev', JOB = process.env.JOB || '', SHARD = +process.env.SHARD || 0;
const T0 = Date.now(), LIMIT = (+process.env.LIMIT_MIN || 300) * 60e3, M = `M${SHARD + 1}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (!/^[0-9a-f]{32}$/.test(JOB)) { console.log('Bad job id'); process.exit(1); }
let TOK = '';
async function api(p, body, raw, auth) {
  for (let a = 0; ; a++) {
    try {
      const r = await fetch(W + p, { method: 'POST', headers: { 'content-type': raw ? 'text/plain' : 'application/json', authorization: 'Bearer ' + (auth || TOK) }, body: raw || JSON.stringify(body), signal: AbortSignal.timeout(90000) });
      const j = await r.json().catch(() => ({}));
      if ([400, 403, 404, 413].includes(r.status)) { const e = new Error(j.error || 'HTTP ' + r.status); e.fatal = true; throw e; }
      if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
      return j;
    } catch (e) { if (e.fatal || a >= 7) throw e; await sleep(Math.min(60000, 1500 * 2 ** a)); }
  }
}
const oidc = (await (await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=slp-fetch', { headers: { authorization: 'bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } })).json()).value;
const st = await api('/r/start', { job: JOB, shard: SHARD }, null, oidc);
if (st.exit) { console.log('Nothing to do (' + st.why + ')'); process.exit(0); }
for (const k of [st.token, ...st.keys]) console.log('::add-mask::' + k);
TOK = st.token;
const cfg = JSON.parse(st.cfg);
console.log(`Machine ${SHARD + 1} of ${st.shards} started`);

const buf = []; let cur = '', stopFlag = false, reason = 'done', page, browser;
const push = (m, cls) => { buf.push([Date.now(), cls || '', `${M} · ${m}`]); if (buf.length > 1000) buf.splice(0, buf.length - 1000); };
const usage = async () => { try { return await page.evaluate(() => quota()); } catch { return {}; } };
async function flush() {
  const lines = buf.splice(0);
  try { const r = await api('/r/log', { lines, usage: await usage(), cur }); if (r.stop && !stopFlag) { stopFlag = true; await page.evaluate(() => { if (J) J.stop = true; }).catch(() => {}); } }
  catch (e) { console.log('log flush failed: ' + e.message); }
}
let flushing = false;
const timer = setInterval(async () => { if (flushing) return; flushing = true; await flush(); flushing = false; }, 6000);

try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, protocolTimeout: 3 * 3600e3,
    args: ['--no-sandbox', '--disable-web-security', '--disable-dev-shm-usage', '--user-data-dir=' + (process.env.RUNNER_TEMP || '/tmp') + '/slp-chrome-' + SHARD] });
  page = await browser.newPage();
  await page.exposeFunction('__slpLog', (m, cls) => push(String(m), cls));
  page.on('pageerror', e => push('page error: ' + e.message, 'err'));
  await page.goto(pathToFileURL(path.resolve(process.env.SLP_APP || '../sitelocalizer/cloud/index.html')).href + '?runner=1', { waitUntil: 'load' });
  await page.evaluate(async ({ conf, keys, shard }) => {
    for (const [id, v] of Object.entries(conf.settings || {})) { const el = document.getElementById(id); if (!el) continue; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; }
    onSetting(); if (!S.models.length) S.models = DEF_MODELS.slice();
    S.keys = keys.map(k => ({ k })); S.keyOff = shard % keys.length;
    if (conf.models && conf.models.length) S.models = conf.models;
    S.orModels = conf.orModels || [];
    window.__SEL = new Set(conf.selected || []);
    window.log = (m, cls) => window.__slpLog(String(m), cls || '');
    window.toast = () => {}; window.notify = () => {}; window.saveTM = async () => {}; window.histLog = async () => {};
    window.waitForKey = async () => { const e = new Error('All API keys have used up today\'s free quota'); e.allKeys = true; throw e; };
    if (S.keys.some(o => prov(o.k) === 'or')) await loadOrModels(false);
    window.__C = cfg(); S.tmc[window.__C.L.code] = new Map();
  }, { conf: cfg, keys: st.keys, shard: SHARD });
  push(`Cloud machine ${SHARD + 1} ready`, 'inf');
  let tmSince = 0;
  for (;;) {
    if (stopFlag) { reason = 'stop'; break; }
    if (Date.now() - T0 > LIMIT) { reason = 'timeout'; break; }
    const c = await api('/r/claim', { tmSince });
    if (c.stop) { reason = 'stop'; break; }
    if (!c.page) break;
    tmSince = c.tmSince;
    if (c.tm && c.tm.length) await page.evaluate(parts => { const tm = S.tmc[window.__C.L.code]; for (const o of parts) for (const k in o) Map.prototype.set.call(tm, k, o[k]); }, c.tm);
    const pg = c.page; cur = pg.url; console.log(`page #${pg.idx + 1}`);
    const r = await page.evaluate(async p => {
      const c = window.__C, tm = S.tmc[c.L.code], prev = J;
      J = { running: true, paused: false, stop: false, cfg: c, pages: [p], i: 0, done: 0, strings: 0, t0: Date.now(), pageT: [], sub: { n: 0, tot: 1 }, subTxt: '', stage: -1, selected: window.__SEL, qaSeen: new Set(), activeKey: prev ? prev.activeKey : null, model: prev ? prev.model : null, id: 'cloud', tm };
      J.ps = { requests: 0, tok_in: 0, tok_out: 0, cost: 0, models: new Set(), qa_issues: 0, qa_fixed: 0 };
      const nw = {}, set0 = Map.prototype.set; tm.set = function (k, v) { nw[k] = v; return set0.call(this, k, v); };
      let html = null; window.writeOut = async (_, h) => { html = h; };
      const t = Date.now(); let r;
      log('▶ ' + p.url);
      try { const n = await processPage(p, c), sec = (Date.now() - t) / 1000; log(`✓ Done in ${sec.toFixed(1)}s: ${p.url}`, 'ok'); r = { ok: true, n, sec, html, strings: J.strings, hist: histRec(p, c, 'cloud', 'done', sec, n) }; }
      catch (e) { const sec = (Date.now() - t) / 1000; r = { ok: false, err: String(e.message || e), sec, allKeys: !!e.allKeys, interrupted: e instanceof StopErr || J.stop, hist: histRec(p, c, 'cloud', 'failed', sec, 0) }; if (!r.allKeys && !r.interrupted) log(`✕ Failed: ${p.url} — ${r.err}`, 'err'); }
      finally { delete tm.set; }
      r.tm = nw; return r;
    }, { rel: pg.rel, file: pg.file, url: pg.url, key: pg.pkey });
    if (r.allKeys) { push('All API keys have used up today\'s free quota — pausing the job.', 'err'); await api('/r/done', { idx: pg.idx, interrupted: true }); reason = 'keys'; break; }
    if (r.interrupted) { await api('/r/done', { idx: pg.idx, interrupted: true }); reason = 'stop'; break; }
    if (r.ok) {
      const gz = gzipSync(Buffer.from(r.html, 'utf8'), { level: 9 }).toString('base64');
      if (gz.length > 1.9e6) { r.ok = false; r.err = 'The translated page is too large to store (over 1.4 MB compressed)'; push('✕ ' + r.err, 'err'); }
      else await api('/r/page?idx=' + pg.idx, null, gz);
    }
    await api('/r/done', { idx: pg.idx, ok: r.ok, sec: r.sec, n: r.n, err: r.err, strings: r.strings, tm: r.tm, hist: r.hist });
  }
} catch (e) { reason = 'error'; push('Cloud machine error: ' + e.message, 'err'); console.log('error: ' + e.message); }
clearInterval(timer);
while (flushing) await sleep(200);
cur = ''; await flush();
await api('/r/end', { reason, usage: await usage() }).catch(e => console.log('end failed: ' + e.message));
if (browser) await browser.close().catch(() => {});
console.log('Finished: ' + reason);
process.exit(reason === 'error' ? 1 : 0);
