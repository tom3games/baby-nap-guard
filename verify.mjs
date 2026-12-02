import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 寝かしつけ防衛戦の検証。node verify.mjs（音は出さない。押す操作は全部 page.mouse / touchscreen の本物の指）
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const ROOT = import.meta.dirname
mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = 0   // 空いている番号をサーバーに選ばせる（ほかのゲームの残ったサーバーと番号がぶつかると古い物を開く）
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
// サーバーが立ったのを確かめる（前に落ちた回のサーバーが同じ番号に残っていると、古いフォルダを開いたまま気づけない。2026-11-11 sim で踏んだ）
const BASE = await new Promise((ok, ng) => { server.stdout.once('data', d => ok(String(d).trim())); server.once('exit', c => ng(new Error('server.mjs が起動できない'))) })
const URL0 = BASE + '/'
let pass = 0, fail = 0
const results = []
async function t(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('false'); pass++; results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) }
  catch (e) { fail++; results.push(`FAIL ${name}  ${e.message.split('\n')[0]}`) }
}
const expect = (c, msg) => { if (!c) throw new Error(msg) }
async function open(browser, opts = {}, q = '') {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  if (!opts.keepStore) await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('k')) { localStorage.clear(); sessionStorage.setItem('k', '1') } } catch (e) {} })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => { if (!/fonts\.(googleapis|gstatic)/.test(r.url())) p.errs.push('reqfail ' + r.url()) })
  await p.goto(URL0 + q); await p.waitForFunction(() => window.__bnReady, null, { timeout: 12000 })
  await p.waitForTimeout(300)
  return p
}
const overflow = p => p.evaluate(() => {
  const W = document.documentElement.clientWidth, bad = []
  for (const el of document.querySelectorAll('main:not([hidden]) *, #gekiga:not([hidden]) p')) {
    if (el.closest('[hidden]') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue
    if (el.closest('#marks,#hand') || el.id === 'bubble') continue   // 3D の物に付く印と吹き出しは画面の端で寄せる
    const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right))
  }
  return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) }
})
const fit = q => q.evaluate(() => {
  const H = innerHeight, de = document.documentElement, over = []
  if (de.scrollHeight > H + 1) over.push('page:' + de.scrollHeight)
  for (const el of document.querySelectorAll('main:not([hidden]) button,main:not([hidden]) a,main:not([hidden]) canvas,main:not([hidden]) h1,#gekiga:not([hidden]) p')) { if (!el.offsetParent && el.id !== 'card') continue; const r = el.getBoundingClientRect(); if (!r.height) continue; if (r.bottom > H + 1 || r.top < -1) over.push((el.id || el.className) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom)) }
  return { H, over: over.slice(0, 6) }
})
const variance = (p, sel) => p.evaluate(sel => {
  const c = document.querySelector(sel), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 13) { const v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; s += v; s2 += v * v; n++ }
  return Math.round(s2 / n - (s / n) ** 2)
}, sel)
const SIZES = [[360, 640, 'small'], [390, 844, 'phone'], [430, 932, 'big']]
// 遊びを止めて、かごを端（押せる）か真ん中（ガタッ）に置く
const setSwing = (p, at) => p.evaluate(at => { const d = bn.dbg, G = d.G; d.pause(true); G.busy = 0; if (at === 'end') { G.th = 0.5; G.v = 0 } else { G.th = 0; G.v = 2 * Math.PI / 1.7 * 0.5 } d.render() }, at)
const st = p => p.evaluate(() => bn.state)
const tapXY = async (p, xy, touch) => { if (touch) await p.touchscreen.tap(xy.x, xy.y); else await p.mouse.click(xy.x, xy.y) }

const browser = await chromium.launch(MUTE_LAUNCH)
const p = await open(browser, {}, '?seed=7')
await t('起動時にエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await t('ブラウザの拡大が起きない（viewport・ピンチ・Ctrl+ホイール・Ctrl+プラス）', async () => {
  const r = await p.evaluate(() => {
    const vp = document.querySelector('meta[name=viewport]').content
    const g = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(g)
    const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true }); window.dispatchEvent(w)
    const k = new KeyboardEvent('keydown', { key: '+', ctrlKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(k)
    return { vp, gesture: g.defaultPrevented, wheel: w.defaultPrevented, key: k.defaultPrevented, ta: getComputedStyle(document.documentElement).touchAction, us: getComputedStyle(document.body).userSelect }
  })
  expect(/user-scalable=no/.test(r.vp) && r.gesture && r.wheel && r.key && r.ta === 'manipulation' && r.us === 'none', JSON.stringify(r)); return r
})
await t('OGP 一式と canonical・github.io からの転送がある', async () => {
  const r = await p.evaluate(() => ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].map(k => !!document.querySelector(`meta[property="${k}"]`)).concat(!!document.querySelector('meta[name="twitter:card"]'), /tom3games\.com\/play\/baby-nap-guard\//.test(document.querySelector('link[rel=canonical]').href), !!document.getElementById('ghMove')))
  expect(r.every(Boolean), JSON.stringify(r))
})
await t('ロード画面が消えている・タイトルが出ている', async () => { const r = await p.evaluate(() => ({ boot: document.getElementById('boot').classList.contains('gone'), title: !document.getElementById('vTitle').hidden })); expect(r.boot && r.title, JSON.stringify(r)) })
// ---- 初めての1回: 本物のクリックで始めて、教える一文が出る
await t('初めての1回: 「始める」を押すと遊びが始まり、揺らす一文が出る', async () => {
  await p.click('#bStart'); await p.waitForTimeout(700)
  const r = await p.evaluate(() => ({ mode: bn.state.mode, learn: !!bn.state.learn, hint: document.getElementById('hint').hidden ? '' : document.getElementById('hint').textContent }))
  expect(r.mode === 'play' && r.learn && /タップ/.test(r.hint), JSON.stringify(r)); return r
})
await t('音を鳴らす操作の後も実際は無音（Chromium）', async () => { const r = await p.evaluate(() => ({ ok: window.__muteOk(), st: Snd.ctx && Snd.ctx.state })); expect(r.ok && r.st !== 'running', JSON.stringify(r)); return r })
await t('かごが端の時にかごをクリック → 押せる（ガタッにならない）', async () => {
  await setSwing(p, 'end'); const a = await st(p)
  await tapXY(p, await p.evaluate(() => bn.cradleXY()))
  const b = await st(p); expect(b.good === a.good + 1 && b.jolts === a.jolts && b.v !== 0, JSON.stringify({ a: a.good, b: b.good, j: b.jolts })); return { amp: Math.round(b.amp * 100) / 100 }
})
await t('かごが真ん中の時にクリック → ガタッ（眠りが減る）', async () => {
  await setSwing(p, 'mid'); const a = await st(p)
  await tapXY(p, await p.evaluate(() => bn.cradleXY()))
  const b = await st(p); expect(b.jolts === a.jolts + 1 && b.S < a.S, JSON.stringify({ a, b })); return { S: [Math.round(a.S), Math.round(b.S)] }
})
await t('押しすぎ（端で何度も押す）→ 揺らしすぎで眠りが減る', async () => {
  // 端に来るたびに毎回押し続ける（6秒）
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G; d.pause(true); G.noises = []; G.next = 999; G.th = 0.5; G.v = 0; G.busy = 0; G.S = 80; let mx = 0, was = false; for (let i = 0; i < 360; i++) { const w = bn.state.win && bn.state.amp >= 0.15; if (w && !was) bn.push(); was = w; d.tick(1); mx = Math.max(mx, bn.state.amp) } return { amp: Math.round(mx * 100) / 100, S: Math.round(G.S), strong: Math.round(G.strongT * 10) / 10 } })
  expect(r.amp > 0.82 && r.strong > 0.5 && r.S < 80, JSON.stringify(r)); return r
})
// ---- 邪魔者: 全種類を、画面の物の位置を本物の指で押して止める
await t('全種類の邪魔者を、気配の間に物をクリックして止められる', async () => {
  const kinds = ['bell', 'dog', 'kid', 'phone', 'karaoke', 'sneeze', 'car', 'clock', 'imo', 'gran', 'kid2', 'kid3', 'thunder', 'vacuum', 'granvisit'], out = {}
  for (const k of kinds) {
    const xy = await p.evaluate(k => { const d = bn.dbg, G = d.G; d.pause(true); G.noises = []; G.post = {}; G.busy = 0; G.S = 80; G.fixed = {}; G.next = 999; const n = d.spawn(k); n.warn = 9; d.step(30); return bn.srcXY(n.src) }, k)
    const a = await st(p); let taps = 0
    for (let i = 0; i < 5; i++) { const xy2 = await p.evaluate(() => { bn.dbg.G.busy = 0; bn.dbg.render(); const n = bn.dbg.G.noises.find(n => n.st === 'warn'); return n ? bn.srcXY(n.src) : null }); if (!xy2) break; await tapXY(p, xy2); taps++ }
    const b = await st(p)
    out[k] = b.prevented === a.prevented + 1 ? taps : false
  }
  expect(Object.values(out).every(Boolean) && out.kid2 === 2 && out.kid3 === 4 && out.granvisit === 3, JSON.stringify(out)); return out
})
await t('場面が4つに分かれ、場面ごとに新しい邪魔者が出る（13:30 のラッパ・14:00 の雷・14:30 の和太鼓とばあば）', async () => {
  const r = await p.evaluate(() => { const ev = bn.sim('good', 77, { events: true }).events; const first = k => { const e = ev.find(e => e[1] === 'spawn:' + k); return e ? e[0] : null }; return { scenes: ev.filter(e => /^scene:/.test(e[1])).map(e => e[0]), kid: first('kid'), thunder: first('thunder'), kid2: first('kid2'), vacuum: first('vacuum'), kid3: first('kid3'), visit: first('granvisit'), climax: (ev.find(e => e[1] === 'new:climax') || [])[0] } })
  expect(r.scenes.length === 4 && r.kid >= 30 && r.thunder >= 60 && r.thunder < 70 && r.kid2 >= 60 && r.vacuum >= 60 && r.kid3 >= 90 && r.visit >= 100 && r.climax >= 110, JSON.stringify(r)); return r
})
await t('単調さ: 新しいことが起きずに続く最長の時間が上手い bot で25秒未満（v1 は平均42秒・最大59秒）', async () => {
  const r = await p.evaluate(() => { const gaps = []; for (let s = 1; s <= 8; s++) { const x = bn.sim('good', s * 13, { events: true }), seen = new Set(), ts = [0]; for (const [t, e] of x.events) { const m = /^spawn:(\w+)/.exec(e); if (m && !seen.has(m[1])) { seen.add(m[1]); ts.push(t) } else if (/^new:(scene|combo|climax)/.test(e)) ts.push(t) } ts.push(x.sec); ts.sort((a, b) => a - b); let g = 0; for (let i = 1; i < ts.length; i++) g = Math.max(g, ts[i] - ts[i - 1]); gaps.push(g) } return { max: Math.max(...gaps), avg: Math.round(gaps.reduce((a, b) => a + b, 0) / 8) } })
  expect(r.max < 25, JSON.stringify(r)); return r
})
await t('起こした原因で劇画の一言が変わる（くしゃみ・ガタッ・チャイム）', async () => {
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G, out = {}
    for (const c of ['sneeze', 'jolt', 'bell']) { d.startPlay(); d.pause(true); G.next = 999; G.fixed = {}; G.S = 20; G.th = 0.5; G.v = 0
      if (c === 'jolt') { G.th = 0; G.v = 2; G.S = 6; bn.push() } else { const n = d.spawn(c); n.t = n.warn; d.tick(60 * 3) }
      out[c] = [G.over, G.cause, G.line] }
    d.startPlay(); d.pause(true); return out })
  expect(r.sneeze[1] === 'sneeze' && /くしゃみ/.test(r.sneeze[2]) && r.jolt[1] === 'jolt' && /揺らし方/.test(r.jolt[2]) && r.bell[1] === 'bell' && /置き配/.test(r.bell[2]), JSON.stringify(r)); return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v[2]]))
})
await t('鳴っている最中にクリック → 止まる（鳴ってから）', async () => {
  const xy = await p.evaluate(() => { const d = bn.dbg, G = d.G; d.pause(true); G.noises = []; G.post = {}; G.busy = 0; G.S = 80; const n = d.spawn('dog'); n.t = n.warn + 0.01; d.step(20); return bn.srcXY('dog') })
  const a = await st(p); await tapXY(p, xy); const b = await st(p)
  expect(b.stopped === a.stopped + 1 && b.noises.every(n => n.st !== 'on'), JSON.stringify(b.noises))
})
await t('鳴りきると眠りが減る（犬を放っておく）', async () => {
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G; d.pause(true); G.noises = []; G.post = {}; G.S = 90; G.th = 0.5; G.v = 0; d.spawn('dog'); const s0 = G.S; G.learn = null; d.tick(60 * 6); return { dS: Math.round(G.S - s0), through: G.through, barks: Snd.played.bark || 0 } })
  expect(r.dS < -20 && r.barks > 0, JSON.stringify(r)); return r
})
await t('手は1本: 物を押した直後はかごを押せない', async () => {
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G; d.pause(true); G.noises = []; G.post = {}; G.busy = 0; G.th = 0.5; G.v = 0; bn.tapSrc('phone'); return [bn.push(), G.busy > 0] })
  expect(r[0] === 'busy' && r[1], JSON.stringify(r))
})
await t('音の出どころは3つの的とも、かごの押す場所と重ならない', async () => {
  const r = await p.evaluate(() => { const c = document.getElementById('cradleHit').getBoundingClientRect(); return bn.SRC.filter(s => { const q = bn.srcXY(s); return q.x > c.left && q.x < c.right && q.y > c.top && q.y < c.bottom }) })
  expect(!r.length, r.join(','))
})
await t('起きかけ（ぐずる）間は普通の赤ちゃんの顔で、渋い顔は泣かせきった後だけ', async () => {
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G; d.pause(true); G.noises = []; G.eyeT = 0; G.idleFuss = 0; G.th = 0.5; G.v = 0; const out = {}; for (const s of [90, 50, 20, 3]) { G.S = s; d.render(); out[s] = bn.state.face } return out })
  expect(r[90] === 'b_deep' && r[50] === 'b_light' && r[20] === 'b_fuss' && r[3] === 'b_fuss' && !Object.values(r).some(f => /^g_/.test(f)), JSON.stringify(r)); return r
})
// 2026-11-25 放置でぐずる: 押さないまま右の端を3回過ぎるとぐずり出し（顔・声・眠りが減る）、押すと収まる。2回目までは出ない
await t('ゆりかごを3回揺らさずに放置するとぐずり出し、押すと収まる', async () => {
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G; d.pause(true); G.noises = []; G.post = {}; G.busy = 0; G.learn = null; G.mq = null; G.mqNext = 999; G.next = 999; G.eyeT = 0; G.itchT = 0
    G.S = 90; G.th = 0.6; G.v = 0; G.idleFuss = 0; G.idleTurns = 0; G.lastPush = G.t
    const f0 = Snd.played.fuss || 0
    d.tick(Math.round(60 * 1.7 * 2.3)); const at2 = { fuss: !!G.idleFuss, turns: G.idleTurns }
    d.tick(Math.round(60 * 1.7 * 1.2)); d.render(); const at3 = { fuss: !!G.idleFuss, turns: G.idleTurns, face: bn.state.face, snd: (Snd.played.fuss || 0) - f0 }
    const s3 = G.S; d.tick(60 * 2); const drop = Math.round(s3 - G.S)
    G.th = 0.45; G.v = 0; const pr = bn.push(); d.render()
    return { at2, at3, drop, pr, after: !!G.idleFuss } })
  expect(!r.at2.fuss && r.at3.fuss && r.at3.face === 'b_fuss' && r.at3.snd > 0 && r.drop >= 6 && r.pr === 'ok' && !r.after, JSON.stringify(r)); return r
})
// ---- 蚊（v3 2026-11-11）: 出てくる・クリックで倒せる・放っておくと刺す・顔の近くで叩くと起きかける
const mqSetup = (q, o = {}) => q.evaluate(o => { const d = bn.dbg, G = d.G; d.startPlay(); d.pause(true); G.t = 40; G.next = 999; G.fixed = {}; G.noises = []; G.post = {}; G.busy = 0; G.S = o.S ?? 80; G.th = 0.5; G.v = 0; G.eyeT = 0; G.mqNext = 999; G.mq = null; d.mqSpawn(); if (o.t != null) G.mq.t = o.t; if (o.land) { G.mq.st = 'land'; G.mq.t = 0 } d.step(1); return { ...bn.state.mosq, R: bn.mqHitR(), ring: document.getElementById('mosq').className, vis: !document.getElementById('mosq').hidden, svgW: document.querySelector('#mosq svg').getBoundingClientRect().width, loop: !!(Snd.loops.mosq && /mosq/.test(Snd.loops.mosq.url)) } }, o)
await t('蚊: 13:30 より前と初めての1回の間は来ない。1回の遊びで2〜4匹、14:26 まで', async () => {
  const r = await p.evaluate(() => { const out = []; for (let s = 1; s <= 8; s++) out.push(bn.sim('good', s * 17, { events: true }).events.filter(e => e[1] === 'spawn:mosq').map(e => e[0])); return out })
  const learn = await p.evaluate(() => { const d = bn.dbg, G = d.G; d.startPlay(true); d.pause(true); d.tick(60 * 41); const o = { learn: !!G.learn, mq: !!G.mq }; return o })
  expect(r.every(a => a.length >= 2 && a.length <= 4 && a[0] >= 36 && a.every(t => t <= 87)) && learn.learn && !learn.mq, JSON.stringify({ r, learn })); return { count: r.map(a => a.length), first: r.map(a => a[0]) }
})
await t('蚊: 出てくると絵と輪が出て、羽音が鳴り始める。判定は見た目より大きい', async () => {
  const m = await mqSetup(p, { t: 0.5 })
  expect(m.vis && m.st === 'fly' && !m.near && m.loop && m.R > m.svgW / 2 + 15 && m.svgW >= 50 && !/near/.test(m.ring), JSON.stringify(m)); return { R: Math.round(m.R), svgW: Math.round(m.svgW) }
})
await t('蚊: 顔から離れているうちにクリック → 倒せて（パチン）、眠りは減らない。中心から少しずれても当たる', async () => {
  const out = []
  for (const dx of [0, 32]) {
    const m = await mqSetup(p, { t: 0.5 }); const a = await st(p), sm0 = await p.evaluate(() => Snd.played.smack || 0)
    await tapXY(p, { x: m.x + (m.x > 200 ? -dx : dx), y: m.y })
    const b = await st(p), sm = await p.evaluate(() => Snd.played.smack || 0)
    out.push({ dx, kill: b.mq.kills - a.mq.kills, dS: Math.round(b.S - a.S), st: b.mosq && b.mosq.st, smack: sm - sm0, good: b.good - a.good, jolt: b.jolts - a.jolts })
  }
  expect(out.every(o => o.kill === 1 && o.dS === 0 && o.st === 'dead' && o.smack === 1 && !o.good && !o.jolt), JSON.stringify(out)); return out
})
await t('蚊: 顔の近く（輪が赤い）でクリック → 倒せるが、パチンの音で起きかける（眠り -14・劇画の片目）', async () => {
  const m = await mqSetup(p, { land: true }); const a = await st(p)
  const inCradle = await p.evaluate(m => { const c = document.getElementById('cradleHit').getBoundingClientRect(); return m.x > c.left && m.x < c.right && m.y > c.top && m.y < c.bottom }, m)
  await tapXY(p, m)
  const b = await st(p)
  expect(m.near && /near/.test(m.ring) && b.mq.kills === a.mq.kills + 1 && b.mq.near === a.mq.near + 1 && Math.round(a.S - b.S) === 14 && b.eyeT > 0 && b.good === a.good, JSON.stringify({ m, a: a.S, b: b.S, eye: b.eyeT })); return { dS: Math.round(b.S - a.S), inCradle, pushedCradle: b.good - a.good }
})
await t('蚊: 放っておくと頬に止まって刺す → 眠り -22・ぐずり顔、蚊は去る', async () => {
  await mqSetup(p, { t: 0 })
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G; let before = null, after = null, land = null; for (let i = 0; i < 60 * 12; i++) { G.th = 0.55; G.v = 0; const s0 = G.S, b0 = G.mqBites; d.tick(1); if (G.mq && G.mq.st === 'land' && land == null) land = Math.round(G.t * 10) / 10; if (G.mqBites > b0) { before = s0; after = G.S; break } } d.render(); return { land, dS: before == null ? null : Math.round(after - before), face: bn.state.face, st: G.mq && G.mq.st, bites: G.mqBites } })
  expect(r.land && r.dS <= -21 && r.face === 'b_fuss' && r.st === 'leave', JSON.stringify(r)); return r
})
await t('蚊: すぐ横の空振りは、かごを押したことにならない（ガタッにならない）', async () => {
  const m = await mqSetup(p, { land: true }); const a = await st(p)
  await tapXY(p, { x: m.x, y: m.y + m.R * 1.3 })
  const b = await st(p)
  expect(b.mosq.st === 'land' && b.jolts === a.jolts && b.good === a.good && b.busy > 0, JSON.stringify({ a: [a.jolts, a.good], b: [b.jolts, b.good, b.mosq.st] }))
})
await t('蚊で起こすと、蚊の一言（刺された・顔の横で叩いた）', async () => {
  const r = await p.evaluate(() => { const d = bn.dbg, G = d.G, out = {}
    d.startPlay(); d.pause(true); G.next = 999; G.fixed = {}; G.noises = []; G.hurt = {}; G.S = 10; G.mqNext = 999; G.mq = null; d.mqSpawn(); G.mq.st = 'land'; G.mq.t = 0; for (let i = 0; i < 120 && !G.over; i++) { G.th = 0.55; G.v = 0; d.tick(1) } out.bite = [G.over, G.cause, G.line]
    d.startPlay(); d.pause(true); G.next = 999; G.fixed = {}; G.noises = []; G.hurt = {}; G.S = 8; G.busy = 0; G.mqNext = 999; G.mq = null; d.mqSpawn(); G.mq.st = 'land'; G.mq.t = 0; d.step(1); const q = bn.state.mosq; bn.tapAt(q.x, q.y); out.swat = [G.over, G.cause, G.line]
    d.startPlay(); d.pause(true); return out })
  expect(r.bite[1] === 'mosq' && /蚊/.test(r.bite[2]) && r.swat[1] === 'swat' && /拍手/.test(r.swat[2]), JSON.stringify(r)); return { bite: r.bite[2], swat: r.swat[2] }
})
// ---- 指示と違う操作でも固まらない（初めての1回で）
await p.close()
for (const [name, ops] of [
  ['真ん中ばかり連打', async q => { for (let i = 0; i < 10; i++) { await q.mouse.click(195, 760); await q.waitForTimeout(60) } }],
  ['部屋をスワイプ', async q => { await q.mouse.move(80, 300); await q.mouse.down(); await q.mouse.move(320, 420, { steps: 8 }); await q.mouse.up() }],
  ['何もない所をタップ', async q => { for (const [x, y] of [[20, 400], [370, 300], [195, 120]]) await q.mouse.click(x, y) }],
  ['気配が無い物ばかりタップ', async q => { for (const s of ['papa', 'clock', 'window', 'frame']) { const xy = await q.evaluate(s => bn.srcXY(s), s); await q.mouse.click(xy.x, xy.y); await q.waitForTimeout(450) } }],
  ['何もしない', async q => {}],
]) {
  await t(`初めての1回で「${name}」→ 時間は進み、最後は結果画面まで行く`, async () => {
    const q = await open(browser)
    await q.click('#bStart'); await q.waitForTimeout(300)
    await ops(q)
    const t1 = await q.evaluate(() => bn.state.t); await q.waitForTimeout(600); const t2 = await q.evaluate(() => bn.state.over ? 1e9 : bn.state.t)
    await q.evaluate(() => bn.dbg.speed(12))
    await q.waitForFunction(() => !document.getElementById('vResult').hidden && window.__lastResult, null, { timeout: 30000 })
    const r = await q.evaluate(() => ({ r: window.__lastResult, errs: 0 }))
    await q.close()
    expect(t2 > t1 && r.r, JSON.stringify({ t1, t2 })); return { over: r.r.ko ? 'cry' : 'win', sec: r.r.sec }
  })
}
// ---- 泣かせきった: 大泣き → 渋い顔で銃を構える → 一言 → 暗転 → 結果
{
  const q = await open(browser, {}, '?notut&seed=3')
  await t('何もしないと泣いて、渋い顔の大ゴマと一言が出る（撃つ・倒れる場面はない）', async () => {
    await q.click('#bStart'); await q.evaluate(() => bn.dbg.speed(4))
    await q.waitForFunction(() => !document.getElementById('gekiga').hidden, null, { timeout: 30000 })
    await q.evaluate(() => bn.dbg.speed(1)); await q.waitForTimeout(1200)
    const r = await q.evaluate(() => ({ img: document.getElementById('gekigaImg').src.split('/').pop(), line: document.getElementById('gekigaLine').textContent, on: document.getElementById('gekigaLine').classList.contains('on'), cock: Snd.played.cock || 0, wail: Snd.played.wail || 0 }))
    await q.screenshot({ path: ROOT + '/shots/v-gekiga.png' })
    expect(r.img === 'g_aim.webp' && r.line.length > 3 && r.on && r.cock === 1 && r.wail >= 1, JSON.stringify(r)); return r
  })
  await t('暗転のあと結果（育児日記）が出て、何もしないは最低の称号・点', async () => {
    await q.waitForFunction(() => !document.getElementById('vResult').hidden && window.__lastResult, null, { timeout: 15000 }); await q.waitForTimeout(300)
    const r = await q.evaluate(() => window.__lastResult)
    const v = await variance(q, '#card')
    await q.screenshot({ path: ROOT + '/shots/v-result-ko.png' })
    expect(r.ko && r.title === '即、消される人' && r.points <= 10 && v > 300, JSON.stringify({ r, v })); return { title: r.title, points: r.points, sec: r.sec, v }
  })
  await t('結果: Xでポストの文と、画像の保存ボタンが動く', async () => {
    const href = await q.getAttribute('#bPost', 'href')
    const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 5000 }), q.click('#bSave')])
    expect(/x\.com\/intent\/post/.test(href) && /tom3games\.com%2Fplay%2Fbaby-nap-guard/.test(href) && dl.suggestedFilename() === 'baby-nap-guard.png', href); return { file: dl.suggestedFilename() }
  })
  await t('結果: もう一回で遊びに戻る・支援ボタンと横丁へ戻るがある', async () => {
    const r = await q.evaluate(() => ({ sup: !!document.getElementById('tmSupport'), home: !!document.getElementById('tmHome') }))
    await q.click('#bAgain'); await q.waitForTimeout(400)
    const m = await q.evaluate(() => ({ mode: bn.state.mode, t: bn.state.t, gek: document.getElementById('gekiga').hidden }))
    expect(r.sup && r.home && m.mode === 'play' && m.t < 2 && m.gek, JSON.stringify({ r, m })); return r
  })
  await t('もう一回のあと、もう一度泣かせても劇画が出る', async () => {
    await q.evaluate(() => { bn.dbg.G.S = 0.5; bn.dbg.speed(3) })
    await q.waitForFunction(() => !document.getElementById('gekiga').hidden, null, { timeout: 15000 })
    return true
  })
  await q.close()
}
// ---- 15時まで守りきる
{
  const q = await open(browser, {}, '?notut&seed=4')
  await t('15時まで寝かせきると、起きてにっこり → 結果に眠りの深さと称号', async () => {
    await q.click('#bStart')
    await q.evaluate(() => { bn.dbg.G.bot = (api, st, dt) => { const s = api.state; if (s.mosq && s.mosq.st === 'fly' && !s.mosq.near) api.tapAt(s.mosq.x, s.mosq.y); for (const n of s.noises) if (n.st === 'warn' || n.st === 'on') api.tapSrc(n.src); if (s.win && s.amp < 0.5) api.push() }; bn.dbg.speed(12) })
    await q.waitForFunction(() => !document.getElementById('vResult').hidden && window.__lastResult, null, { timeout: 40000 }); await q.waitForTimeout(300)
    const r = await q.evaluate(() => window.__lastResult)
    await q.screenshot({ path: ROOT + '/shots/v-result-win.png' })
    const milk = await q.evaluate(() => document.getElementById('gekigaImg').src.split('/').pop())
    expect(!r.ko && r.points >= 70 && r.title && milk === 'g_milk.webp' && /悪くない/.test(r.line) && r.mq && r.mq.seen >= 2 && r.mq.kills === r.mq.seen, JSON.stringify({ r, milk })); return { points: r.points, title: r.title, reward: milk, mq: r.mq }
  })
  await q.close()
}
// ---- 同じ種なら同じ結果・bot の分布
{
  const q = await open(browser)
  await t('同じ種・同じ操作なら同じ結果', async () => { const r = await q.evaluate(() => [bn.sim('normal', 42), bn.sim('normal', 42)].map(x => x.points + ':' + x.sec + ':' + x.prevented)); expect(r[0] === r[1], r.join(' ')); return r[0] })
  await t('bot の分布: 上手い・普通は生き残り、揺らすだけ・排除だけ・連打・何もしないは泣かせる', async () => {
    const r = await q.evaluate(() => { const o = {}; for (const b of ['good', 'normal', 'rock', 'clear', 'spam', 'idle']) { const rs = []; for (let s = 1; s <= 8; s++) rs.push(bn.sim(b, s * 31)); o[b] = { alive: rs.filter(x => !x.ko).length, avg: Math.round(rs.reduce((a, x) => a + x.points, 0) / 8), mosq: rs.reduce((a, x) => a + x.mq.seen, 0), bites: rs.reduce((a, x) => a + x.mq.bites, 0) } } return o })
    expect(r.good.alive === 8 && r.normal.alive >= 7 && ['rock', 'clear', 'spam', 'idle'].every(b => r[b].alive === 0 && r[b].avg < 20), JSON.stringify(r)); return r
  })
  await t('遊び中に同時に出る文字は2つまで（教える一文＋吹き出し）', async () => {
    const r = await q.evaluate(async () => { const d = bn.dbg; d.startPlay(true); d.pause(true); let mx = 0; for (let i = 0; i < 60 * 40; i += 6) { d.step(6); if (i % 120 === 0) { const n = d.G.noises; if (n.length < 2) d.spawn(['dog', 'bell', 'kid'][i % 3]) } const vis = [...document.querySelectorAll('#bubble,#hint')].filter(e => !e.hidden).length; mx = Math.max(mx, vis) } return mx })
    expect(r <= 2, r); return r
  })
  await q.close()
}
// ---- 英語
{
  const q = await open(browser)
  await t('English に切り替えると文言が英語になり、はみ出さない', async () => {
    await q.click('#bLang'); await q.click('#langMenu [data-l=en]'); await q.waitForTimeout(200)
    const r = await q.evaluate(() => ({ t2: document.getElementById('t2').textContent, start: document.getElementById('bStart').textContent, lang: document.documentElement.lang }))
    const o = await overflow(q)
    await q.click('#bHow'); const o2 = await overflow(q); const f2 = await fit(q)
    expect(r.t2 === 'Nap Defense' && r.lang === 'en' && !o.bad.length && !o2.bad.length && !f2.over.length, JSON.stringify({ r, o, o2, f2 })); return r
  })
  await q.close()
}

// ---- 韓国語（2026-12-02）
const JPK = /[ぁ-んァ-ヶ一-龠「」]/
const setL = async (q, l) => { await q.click('#bLang'); await q.click(`#langMenu [data-l=${l}]`) }
async function koRun(browser0, shot, opts) {
  const q = await open(browser0, opts, '?notut&seed=3&lang=ko')
  const bad = [], seen = {}
  seen.title = await q.evaluate(() => document.getElementById('vTitle').innerText + document.getElementById('bLang').textContent)
  let o = await overflow(q); if (o.bad.length) bad.push('title ' + o.bad); await q.screenshot({ path: ROOT + `/shots/ko-${shot}-title.png` })
  await q.click('#bHow'); await q.waitForTimeout(200); seen.how = await q.evaluate(() => document.getElementById('vHow').innerText); o = await overflow(q); let f = await fit(q); if (o.bad.length || f.over.length) bad.push('how ' + o.bad + f.over); await q.screenshot({ path: ROOT + `/shots/ko-${shot}-how.png` }); await q.click('#bHowClose')
  await q.click('#bStart')
  await q.evaluate(() => { const d = bn.dbg; d.pause(true); for (const k of ['bell', 'dog', 'kid', 'phone']) d.spawn(k); d.step(200) })
  seen.play = await q.evaluate(() => document.getElementById('vPlay').innerText + [...document.querySelectorAll('.bubble,.hint')].map(e => e.innerText).join(' '))
  o = await overflow(q); f = await fit(q); if (o.bad.length || f.over.length) bad.push('play ' + o.bad + f.over); await q.screenshot({ path: ROOT + `/shots/ko-${shot}-play.png` })
  await q.evaluate(() => { const d = bn.dbg; d.pause(false); d.speed(4) })
  await q.waitForFunction(() => !document.getElementById('gekiga').hidden, null, { timeout: 60000 })
  await q.evaluate(() => bn.dbg.speed(1)); await q.waitForTimeout(1200)
  seen.gekiga = await q.evaluate(() => document.getElementById('gekigaLine').textContent); await q.screenshot({ path: ROOT + `/shots/ko-${shot}-gekiga.png` })
  await q.waitForFunction(() => !document.getElementById('vResult').hidden && window.__lastResult, null, { timeout: 30000 }); await q.waitForTimeout(600)
  seen.result = await q.evaluate(() => decodeURIComponent(document.getElementById('bPost').href) + document.getElementById('bAgain').textContent + window.__lastResult.title + (document.getElementById('tmSupport') ? document.getElementById('tmSupport').textContent : ''))
  await q.screenshot({ path: ROOT + `/shots/ko-${shot}-result.png` })
  const miss = await q.evaluate(() => window.BN_KO_MISS.length)
  const errs = q.errs.filter(e => !/ResizeObserver loop/.test(e)); await q.context().close()
  for (const [k, v] of Object.entries(seen)) if (JPK.test(v) || !/[가-힣]/.test(v)) bad.push(k + ':' + v.slice(0, 100))
  return { bad, miss, errs }
}
await t('韓国語の通し: タイトル・遊び方・遊び中・劇画の一言・結果にかな漢字「」が残らず、はみ出さない', async () => {
  const r = await koRun(browser, 's360', { locale: 'ko-KR', viewport: { width: 360, height: 640 } }); expect(!r.bad.length && !r.miss && !r.errs.length, JSON.stringify(r)); return true
})
await t('韓国語: ?lang=ko と韓国語の端末で韓国語、一覧から選べる・外を押すと閉じ下に通さない', async () => {
  const a = await open(browser, { locale: 'ko-KR' }, '?notut&seed=3'); const k1 = await a.evaluate(() => [document.documentElement.lang, document.getElementById('bLang').textContent]); await a.context().close()
  const b = await open(browser, { locale: 'ja-JP' }, '?notut&seed=3&lang=ko'); const k2 = await b.evaluate(() => document.documentElement.lang)
  await b.click('#bLang'); const items = await b.evaluate(() => [...document.querySelectorAll('#langMenu button')].map(x => x.textContent + ':' + x.getAttribute('aria-checked')).join()); await b.click('#bLang')
  const seq = []; for (const l of ['ja', 'en', 'ko']) { await setL(b, l); seq.push(await b.evaluate(() => document.documentElement.lang)) }
  await b.click('#bLang'); await b.mouse.click(8, 300); const closed = await b.evaluate(() => document.getElementById('langMenu').hidden)
  await b.click('#bLang'); await b.click('#bStart', { force: true }); const through = await b.evaluate(() => !document.getElementById('vTitle').hidden && document.getElementById('langMenu').hidden)
  await b.context().close()
  expect(k1[0] === 'ko' && k1[1] === '한국' && k2 === 'ko' && items === '日本語:false,English:false,한국어:true' && seq.join() === 'ja,en,ko' && closed && through, JSON.stringify({ k1, k2, items, seq, closed, through })); return { k1, seq }
})
// ---- 3サイズ × 全画面で一画面に収まる・はみ出さない
for (const [w, h, name] of SIZES) {
  const q = await open(browser, { viewport: { width: w, height: h } }, '?notut&seed=5')
  const views = {}
  views.title = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-title.png` })
  await q.click('#bHow'); views.how = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-how.png` }); await q.click('#bHowClose')
  await q.click('#bStart'); await q.evaluate(() => { const d = bn.dbg; d.pause(true); d.spawn('dog'); d.spawn('car'); d.step(90) }); views.play = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-play.png` })
  const inside = await q.evaluate(() => { const W = innerWidth, H = innerHeight; return bn.SRC.filter(s => { const p = bn.srcXY(s); return !(p.x > 8 && p.x < W - 8 && p.y > 60 && p.y < H - 20) }) })
  await t(`${name}: 音の出どころが全部画面の中にある`, async () => { expect(!inside.length, inside.join(',')) })
  const fly = await q.evaluate(() => { const d = bn.dbg, G = d.G, W = innerWidth, H = innerHeight, out = []; for (let k = 0; k < 6; k++) { G.noises = []; G.mqNext = 999; G.mq = null; G.S = 80; G.over = null; d.mqSpawn(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 60 * 10 && G.mq && G.mq.st !== 'leave'; i++) { G.th = 0.5 * Math.cos(i / 60 * 3.7); d.tick(1); const s = bn.state.mosq; if (!s) break; x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y) } out.push([x0, x1, y0, y1].map(Math.round)) } G.mq = null; d.mqSpawn(); G.mq.t = 2.5; d.step(1); return { W, H, out } })
  await q.screenshot({ path: `${ROOT}/shots/fit-${name}-mosq.png` })
  await t(`${name}: 蚊は飛んでいる間ずっと画面の中（指で届く）`, async () => { const bad = fly.out.filter(([x0, x1, y0, y1]) => x0 < 22 || x1 > fly.W - 22 || y0 < 90 || y1 > fly.H - 30); expect(!bad.length, JSON.stringify(fly)); return fly.out.length })
  await q.evaluate(() => { bn.dbg.G.mq = null })
  const ov1 = await overflow(q)
  await q.evaluate(() => { const d = bn.dbg; d.G.S = 0.5; d.pause(false); d.speed(1) })
  await q.waitForFunction(() => !document.getElementById('gekiga').hidden && document.getElementById('gekigaLine').classList.contains('on'), null, { timeout: 8000 })
  views.gekiga = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-gekiga.png` })
  await q.waitForFunction(() => !document.getElementById('vResult').hidden, null, { timeout: 8000 }); await q.waitForTimeout(400)
  views.result = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-result.png` })
  for (const [v, r] of Object.entries(views)) await t(`一画面に収まる ${name} ${w}x${h} ${v}`, async () => { expect(!r.over.length, JSON.stringify(r)) })
  await t(`${name}: はみ出し・エラーなし`, async () => { const o = await overflow(q); expect(o.sw <= o.W && !o.bad.length && !ov1.bad.length && !q.errs.length, JSON.stringify([ov1, o]) + q.errs.join('|')) })
  await q.close()
}
await browser.close()
// ---- WebKit（iPhone 相当）でタッチの通し
const wb = await webkit.launch(), wp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, '?notut&seed=9')
await t('WebKit: 2本指の touchmove を止める', async () => {
  const r = await wp.evaluate(() => { const e = new Event('touchmove', { cancelable: true, bubbles: true }); Object.defineProperty(e, 'touches', { value: [{}, {}] }); document.body.dispatchEvent(e); return e.defaultPrevented })
  expect(r, r)
})
await t('WebKit: タップで始めて、かごをタップで押せる・物をタップで止められる', async () => {
  const b = await wp.$('#bStart'), bb = await b.boundingBox(); await wp.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await wp.waitForTimeout(400)
  await setSwing(wp, 'end'); const a = await st(wp)
  await tapXY(wp, await wp.evaluate(() => bn.cradleXY()), true)
  const xy = await wp.evaluate(() => { const d = bn.dbg, G = d.G; G.busy = 0; G.noises = []; d.spawn('kid'); d.step(40); return bn.srcXY('kid') })
  await tapXY(wp, xy, true)
  const c = await st(wp)
  expect(c.good === a.good + 1 && c.prevented === a.prevented + 1, JSON.stringify({ a: [a.good, a.prevented], c: [c.good, c.prevented] }))
})
await t('WebKit: 蚊をタップで倒せる', async () => {
  const m = await mqSetup(wp, { t: 0.5 }); const a = await st(wp)
  await tapXY(wp, m, true); const b = await st(wp)
  expect(b.mq.kills === a.mq.kills + 1, JSON.stringify({ a: a.mq, b: b.mq }))
})
await t('WebKit: 実際には無音', async () => { const r = await wp.evaluate(() => ({ ok: window.__muteOk(), st: Snd.ctx && Snd.ctx.state })); expect(r.ok && r.st !== 'running', JSON.stringify(r)); return r })
await t('WebKit: 泣かせきって結果まで（エラーなし）', async () => {
  await wp.evaluate(() => { const d = bn.dbg; d.G.S = 0.5; d.pause(false); d.speed(2) })
  await wp.waitForFunction(() => !document.getElementById('vResult').hidden, null, { timeout: 12000 })
  await wp.screenshot({ path: ROOT + '/shots/v-webkit-result.png' })
  expect(wp.errs.length === 0, wp.errs.join('|'))
})
// ---- ページを離れた時の音（2026-11-11 横丁へ移っても BGM が鳴り続けた不具合の再発防止）
await t('WebKit: 裏に回ると BGM と環境音が止まり suspend。戻っても触るまで鳴らない（bfcache の pageshow でも）', async () => {
  const r = await wp.evaluate(async () => {
    if (!Snd.ctx) Snd.init()
    const url = Object.values(Snd.files).flat()[0]; Snd.loop('vtest', url, 0.2)
    for (let i = 0; i < 30 && !Snd.playing().includes('vtest'); i++) await new Promise(r => setTimeout(r, 100))
    const c = Snd.ctx; let sus = 0; const os = c.suspend.bind(c); c.suspend = () => { sus++; return os() }
    const before = Snd.playing().length, wake0 = Snd.life.wake
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))
    const hid = { away: Snd.away, playing: Snd.playing().length, sus, gain: Snd.master.gain.value }
    const name = Object.keys(Snd.files)[0], src = Snd.play(name); Snd.loop('vtest2', url, 0.2);    // 裏にいる間の音は鳴らさない
    await new Promise(r => setTimeout(r, 400)); const quiet = Snd.playing().length
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await new Promise(r => setTimeout(r, 400)); const back = { away: Snd.away, playing: Snd.playing().length, gain: Snd.master.gain.value }
    Snd.loop('vtest2', null)
    return { before, wake0, hid, src: src === null, quiet, back }
  })
  // ボタンでない所を1回タップ（触ったら鳴らし直す）
  const pt = await wp.evaluate(() => { for (let y = 0.5; y < 0.98; y += 0.06) for (let x = 0.08; x < 0.95; x += 0.12) { const X = innerWidth * x, Y = innerHeight * y, e = document.elementFromPoint(X, Y); if (e && !e.closest('button,a,input,select,textarea,label,[onclick],[role=button],[tabindex]')) return { x: X, y: Y } } return null })
  if (pt) await wp.touchscreen.tap(pt.x, pt.y); else await wp.keyboard.press('Shift')
  await wp.waitForTimeout(700)
  const after = await wp.evaluate(() => ({ away: Snd.away, playing: Snd.playing().length, wake: Snd.life.wake, mute: window.__muteOk() }))
  await wp.evaluate(() => Snd.loop('vtest', null))
  expect(r.before >= 1 && r.hid.away && r.hid.playing === 0 && r.hid.sus === 1 && r.hid.gain === 0 && r.src && r.quiet === 0 && r.back.away && r.back.playing === 0 && r.back.gain === 0 && !after.away && after.playing >= r.before && after.wake === r.wake0 + 1 && after.mute, JSON.stringify({ r, after, pt })); return { before: r.before, after: after.playing }
})
await t('WebKit: 別のページへ移る（pagehide）と止まり、戻るで戻っても鳴っていない・エラーなし', async () => {
  await wp.evaluate(() => addEventListener('pagehide', () => { try { sessionStorage.setItem('vHide', JSON.stringify({ away: Snd.away, playing: Snd.playing().length, hide: Snd.life.hide })) } catch (e) {} }))
  await wp.evaluate(() => { if (!Snd.ctx) Snd.init(); Snd.loop('vtest', Object.values(Snd.files).flat()[0], 0.2) }); await wp.waitForTimeout(500)
  const pre = await wp.evaluate(() => Snd.playing().length)
  await wp.goto(URL0 + 'privacy.html'); await wp.waitForTimeout(300)
  const hid = await wp.evaluate(() => sessionStorage.getItem('vHide'))
  await wp.goBack(); await wp.waitForFunction(() => window.__bnReady, null, { timeout: 15000 }); await wp.waitForTimeout(800)
  const back = await wp.evaluate(() => ({ playing: typeof Snd === 'undefined' ? 0 : Snd.playing().length, mute: window.__muteOk() }))
  const h = JSON.parse(hid || '{}')
  expect(pre >= 1 && h.away && h.playing === 0 && back.playing === 0 && back.mute && wp.errs.length === 0, JSON.stringify({ pre, h, back, e: wp.errs })); return { pre, h, back }
})
await t('WebKit 韓国語: 通し', async () => { const r = await koRun(wb, 'webkit', { isMobile: true, hasTouch: true, deviceScaleFactor: 2, viewport: { width: 390, height: 844 }, locale: 'ko-KR' }); expect(!r.bad.length && !r.miss && !r.errs.length, JSON.stringify(r)); return true })
await wb.close()
server.kill()
console.log(results.join('\n'))
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
