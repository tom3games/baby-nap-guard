// 寝かしつけ防衛戦。本体
// 遊び: 13:00〜15:00（2分）。吊りかごを端で押して揺らし続けながら、鳴る前の邪魔者をタップで止める。
// 眠り（鼻ちょうちん）が0になったら大泣きして、渋い顔で銃を構えて暗転。仕様の正本は ~/Desktop/claudecode/ideas/baby-nap-guard.md。文言は data.js
import * as THREE from 'three'
import { setupLook, surfaceTex, addCornerAO, addBlobShadow, look, createFx } from './look.js?v=1'
window.__jsUp = true
const BN = window.BN
const $ = id => document.getElementById(id)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const lerp = (a, b, k) => a + (b - a) * k
const ease = k => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k)
const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} } }
// 言語: ?lang=ko などで固定 → 保存値 → 端末の言語（ja→ja、ko→ko、それ以外 en）
const LANGS = ['ja', 'en', 'ko']
let lang = (q => LANGS.includes(q) ? q : LANGS.includes(store.get('bn_lang')) ? store.get('bn_lang') : (n => n.startsWith('ja') ? 'ja' : n.startsWith('ko') ? 'ko' : 'en')((navigator.language || 'ja').toLowerCase()))((new URLSearchParams(location.search).get('lang') || '').slice(0, 2))
const K3 = (ja, en, ko) => lang === 'ko' ? ko : lang === 'en' ? en : ja
// [日本語, English, 韓国語（ko.js）] の組
const L = p => p ? (lang === 'ko' ? (p[2] ?? p[1]) : p[lang === 'en' ? 1 : 0]) : ''
const T = k => L(BN.T[k])
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const params = new URLSearchParams(location.search)
let SIM = false

// ============================================================ 音（全部録音素材。CREDITS.md）
const S_ = n => 'snd/' + n + '.mp3'
Snd.def({
  creak: [S_('creak1'), S_('creak2'), S_('creak3')], jolt: S_('jolt'),
  wail: [S_('wail1'), S_('wail2'), S_('wail3')], fuss: [S_('fuss1'), S_('fuss2'), S_('fuss3')], coo: S_('coo'),
  bell: S_('bell'), bark: [S_('bark1'), S_('bark2'), S_('bark3')], horn: [S_('horn1'), S_('horn2')], sneeze: S_('sneeze'),
  buzz: [S_('buzz1'), S_('buzz2')], sms: S_('sms'), ring: S_('ring'), knock: S_('knock'), car: S_('car'), whistle: S_('whistle'),
  clockbell: S_('clockbell'), window: S_('window'), paper: S_('paper'), cock: S_('cock'), chew: S_('chew'), squeak: S_('squeak'), pop: S_('pop'),
  cymbal: S_('cymbal'), taiko: [S_('taiko'), S_('taiko2')], thunder: S_('thunder'),
  smack: [S_('smack1'), S_('smack2')], mosqbuzz: S_('mosq'),
  j_win: S_('j_win'), j_gekiga: S_('j_gekiga'), j_rare: S_('j_rare'), click: S_('click'),
})
let muted = store.get('bn_mute') === '1'
Snd.setMute(muted)
function sfx(name, o) { if (!SIM) Snd.play(name, o) }

// ============================================================ 3D の部屋（昼下がりのリビング）
const canvas = $('view')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
const scene = new THREE.Scene()
scene.background = new THREE.Color('#2b2620')
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 30)
setupLook(renderer, scene, { exposure: 1.05, sun: 1.0, sunPos: [1.5, 3, -1.5], target: [0, 0.4, -0.6], hemi: 0.8, fill: 0.35 })
const fx = createFx(scene, camera, renderer)
const R = { x0: -1.05, x1: 1.05, z0: -1.9, h: 2.4 }
const texLoader = new THREE.TextureLoader()
const TEX = {}
const PAPERS = []
function tex(name) {
  if (TEX[name]) return TEX[name]
  const t = texLoader.load('img/' + name + '.webp', tt => { tt.userData.ok = true; for (const m of PAPERS) if (m.userData.tex === name) fitPaper(m) })
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; TEX[name] = t; return t
}
// 切り絵（足元が原点。高さ h、縦横比は画像から）
function paper(name, h, o = {}) {
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0)
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex(name), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, toneMapped: false }))
  m.userData = { tex: name, h, flip: false, face: o.face !== false }; PAPERS.push(m); fitPaper(m); (o.parent || scene).add(m); return m
}
function fitPaper(m) { const t = TEX[m.userData.tex], img = t && t.image; const a = img && img.width ? img.width / img.height : 1; m.scale.set(m.userData.h * a * (m.userData.flip ? -1 : 1), m.userData.h, 1) }
function setPaper(m, name, h) { if (h) m.userData.h = h; if (m.userData.tex !== name) { m.userData.tex = name; m.material.map = tex(name); m.material.needsUpdate = true } fitPaper(m) }
function plane(w, h, mat, pos, rot, parent = scene) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); if (rot) m.rotation.set(...rot); parent.add(m); return m }
function box(w, h, d, mat, pos, parent = scene) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(...pos); parent.add(m); return m }
function cyl(rt, rb, h, mat, pos, seg = 28, parent = scene) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(...pos); parent.add(m); return m }
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.85, metalness: o.m ?? 0, ...(o.e ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.map ? { map: o.map } : {}) })
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.c = c; return t }

// 床（フローリング）とラグ
const floorTex = surfaceTex({ w: 512, h: 512, base: '#b98a5a', repeat: [2, 4], grime: 0.05, noise: 0.05, draw(x, w, h, r) {
  for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(${90 + r() * 40},${55 + r() * 25},25,${0.12 + r() * 0.1})`; x.fillRect(i * w / 8, 0, w / 8 - 2, h); x.fillStyle = 'rgba(40,24,10,.35)'; x.fillRect(i * w / 8 - 1, 0, 2, h); x.fillRect(i * w / 8, (r() * h) | 0, w / 8, 2) }
} })
plane(2.1, 4.4, std('#ffffff', { map: floorTex, r: 0.6 }), [0, 0, 0.3], [-Math.PI / 2, 0, 0])
const rugTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#e8dcc4'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a77a'; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = 'rgba(217,96,126,.18)'; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { x.beginPath(); x.arc(40 + i * 44, 40 + j * 44, 7, 0, 7); x.fill() } })
const rug = plane(1.5, 1.3, std('#ffffff', { map: rugTex, r: 1 }), [0, 0.004, 0.15], [-Math.PI / 2, 0, 0])
// 壁（クリーム色のクロス）
const wallTex = surfaceTex({ w: 256, h: 256, base: '#ece2cf', repeat: [3, 2], grime: 0.05, noise: 0.05 })
const matWall = std('#ffffff', { map: wallTex, r: 1 })
const trim = std('#8a6a48', { r: 0.6 })
// 奥の壁: 左に廊下への入口（x -0.95〜-0.45 / 高さ1.9）、右に窓（x 0.15〜0.95 / y 0.95〜1.85）
const WIN = { x0: 0.15, x1: 0.95, y0: 0.95, y1: 1.85 }
plane(0.1, R.h, matWall, [-1.0, R.h / 2, R.z0])
plane(0.5, R.h - 1.9, matWall, [-0.7, 1.9 + (R.h - 1.9) / 2, R.z0])
plane(0.6, R.h, matWall, [-0.15, R.h / 2, R.z0])
plane(0.8, WIN.y0, matWall, [0.55, WIN.y0 / 2, R.z0])
plane(0.8, R.h - WIN.y1, matWall, [0.55, WIN.y1 + (R.h - WIN.y1) / 2, R.z0])
plane(0.1, R.h, matWall, [1.0, R.h / 2, R.z0])
plane(4.2, R.h, matWall, [R.x0, R.h / 2, 0.2], [0, Math.PI / 2, 0])
plane(4.2, R.h, matWall, [R.x1, R.h / 2, 0.2], [0, -Math.PI / 2, 0])
box(2.1, 0.08, 0.02, trim, [0, 0.04, R.z0 + 0.01])   // 幅木
box(0.02, 0.08, 4.2, trim, [R.x0 + 0.01, 0.04, 0.2]); box(0.02, 0.08, 4.2, trim, [R.x1 - 0.01, 0.04, 0.2])
addCornerAO(scene, { minX: R.x0, maxX: R.x1, minZ: R.z0, maxZ: 2.2, strength: 0.32, sides: 'LRB' })
// 廊下と玄関（すりガラスに人影が映る）
const hallZ = -2.75
plane(0.5, 0.86, std('#a8794c', { r: 0.6 }), [-0.7, 0.002, (R.z0 + hallZ) / 2], [-Math.PI / 2, 0, 0])
plane(0.86, 1.9, std('#e2d6bf'), [-0.95, 0.95, (R.z0 + hallZ) / 2], [0, Math.PI / 2, 0])
plane(0.86, 1.9, std('#e2d6bf'), [-0.45, 0.95, (R.z0 + hallZ) / 2], [0, -Math.PI / 2, 0])
box(0.5, 0.06, 0.86, std('#e2d6bf'), [-0.7, 1.93, (R.z0 + hallZ) / 2])
box(0.04, 1.9, 0.04, trim, [-0.95, 0.95, R.z0 + 0.01]); box(0.04, 1.9, 0.04, trim, [-0.45, 0.95, R.z0 + 0.01]); box(0.54, 0.04, 0.04, trim, [-0.7, 1.9, R.z0 + 0.01])
const doorC = document.createElement('canvas'); doorC.width = 128; doorC.height = 256
const doorT = new THREE.CanvasTexture(doorC); doorT.colorSpace = THREE.SRGBColorSpace
plane(0.46, 1.86, std('#6d5238', { r: 0.5 }), [-0.7, 0.93, hallZ])
const doorGlass = plane(0.22, 0.9, new THREE.MeshBasicMaterial({ map: doorT, toneMapped: false }), [-0.7, 1.15, hallZ + 0.01])
const hallLight = new THREE.PointLight('#fff1d8', 0.8, 2.2, 1.5); hallLight.position.set(-0.7, 1.6, -2.3); scene.add(hallLight)
// 窓の外（空・向かいの家・道）と、窓枠・カーテン・ガラス
const outTex = canvasTex(512, 256, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9cc6e8'); g.addColorStop(0.6, '#d9ecf4'); g.addColorStop(1, '#e9efe4'); x.fillStyle = g; x.fillRect(0, 0, w, h)
  const houses = [[0, 120, 90, '#c7b59a'], [80, 100, 120, '#e2d2bd'], [190, 130, 70, '#b9a487'], [250, 90, 140, '#d8c6ac'], [380, 115, 132, '#c4ad92']]
  for (const [hx, hy, hw, c] of houses) { x.fillStyle = c; x.fillRect(hx, hy, hw, h - hy); x.fillStyle = '#6e5a48'; x.beginPath(); x.moveTo(hx - 6, hy); x.lineTo(hx + hw / 2, hy - 30); x.lineTo(hx + hw + 6, hy); x.fill(); x.fillStyle = 'rgba(80,110,140,.5)'; x.fillRect(hx + 14, hy + 20, 22, 18); x.fillRect(hx + hw - 36, hy + 20, 22, 18) }
  x.fillStyle = '#8f9a92'; x.fillRect(0, 200, w, 56); x.fillStyle = '#b7beb6'; x.fillRect(0, 198, w, 4)
  x.strokeStyle = '#4a4038'; x.lineWidth = 6; x.beginPath(); x.moveTo(440, 30); x.lineTo(440, 205); x.stroke(); x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 50); x.quadraticCurveTo(220, 80, 440, 40); x.lineTo(512, 46); x.stroke()
})
const outMat = new THREE.MeshBasicMaterial({ map: outTex, toneMapped: false }); plane(3.2, 1.6, outMat, [0.5, 1.5, -4.2])
const outLight = new THREE.PointLight('#fff4dc', 1.4, 4, 1.4); outLight.position.set(0.55, 1.5, -1.5); scene.add(outLight)
const winFrame = std('#f4f0e8', { r: 0.5 })
box(0.84, 0.05, 0.08, winFrame, [0.55, WIN.y0, R.z0]); box(0.84, 0.05, 0.08, winFrame, [0.55, WIN.y1, R.z0])
box(0.05, WIN.y1 - WIN.y0, 0.08, winFrame, [WIN.x0, (WIN.y0 + WIN.y1) / 2, R.z0]); box(0.05, WIN.y1 - WIN.y0, 0.08, winFrame, [WIN.x1, (WIN.y0 + WIN.y1) / 2, R.z0])
const glassMat = new THREE.MeshStandardMaterial({ color: '#dceef6', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.28 })
plane(0.4, WIN.y1 - WIN.y0, glassMat, [0.75, (WIN.y0 + WIN.y1) / 2, R.z0 - 0.02])   // はめ殺し側
const sash = new THREE.Group(); scene.add(sash)
plane(0.4, WIN.y1 - WIN.y0, glassMat, [0, 0, 0], null, sash); box(0.03, WIN.y1 - WIN.y0, 0.03, winFrame, [-0.19, 0, 0], sash)
sash.position.set(0.75, (WIN.y0 + WIN.y1) / 2, R.z0 + 0.015)   // 開いている（はめ殺しの前に重なる）
const curtainTex = canvasTex(64, 256, (x, w, h) => { x.fillStyle = '#9db8cf'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 8) { x.fillStyle = 'rgba(40,70,100,.18)'; x.fillRect(i, 0, 3, h) } })
const curtL = plane(0.18, 1.1, std('#ffffff', { map: curtainTex }), [WIN.x0 - 0.02, 1.38, R.z0 + 0.05]); curtL.material.side = THREE.DoubleSide
const curtR = plane(0.18, 1.1, std('#ffffff', { map: curtainTex }), [WIN.x1 + 0.02, 1.38, R.z0 + 0.05]); curtR.material.side = THREE.DoubleSide
// ソファ（窓の下）とパパ
const sofaM = std('#6d8a7a', { r: 0.9 })
box(0.94, 0.26, 0.5, sofaM, [0.55, 0.2, -1.6]); box(0.94, 0.42, 0.14, sofaM, [0.55, 0.5, -1.82]); box(0.12, 0.38, 0.5, sofaM, [0.06, 0.29, -1.6]); box(0.12, 0.38, 0.5, sofaM, [1.04, 0.29, -1.6])
const papa = paper('p_nap', 0.44); papa.position.set(0.56, 0.27, -1.38)
// 壁掛けの鳩時計（奥の壁、廊下と窓のあいだ）
const clockG = new THREE.Group(); clockG.position.set(-0.17, 1.6, R.z0 + 0.04); scene.add(clockG)
const cw = std('#7a5332', { r: 0.55 })
box(0.22, 0.24, 0.08, cw, [0, 0, 0], clockG)
const roofL = box(0.17, 0.03, 0.1, std('#4e331e'), [-0.065, 0.15, 0], clockG); roofL.rotation.z = 0.6
const roofR = box(0.17, 0.03, 0.1, std('#4e331e'), [0.065, 0.15, 0], clockG); roofR.rotation.z = -0.6
const faceTex = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#f6eedb'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.strokeStyle = '#3a2a1a'; x.lineWidth = 5; x.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; x.fillStyle = '#3a2a1a'; x.fillRect(64 + Math.cos(a) * 48 - 3, 64 + Math.sin(a) * 48 - 3, 6, 6) } })
const clockFace = cyl(0.07, 0.07, 0.01, std('#ffffff', { map: faceTex }), [0, -0.04, 0.045], 24, clockG); clockFace.rotation.x = Math.PI / 2
const clockHand = box(0.006, 0.05, 0.004, std('#2a1a10'), [0, -0.02, 0.052], clockG)
const clockDoor = box(0.06, 0.05, 0.01, std('#4e331e'), [0, 0.08, 0.045], clockG)
for (const sx of [-0.04, 0.04]) { box(0.004, 0.32, 0.004, std('#222'), [sx, -0.3, 0.02], clockG); cyl(0.018, 0.018, 0.06, std('#b08a3a', { m: 0.6, r: 0.3 }), [sx, -0.48, 0.02], 10, clockG) }
const cuckoo = paper('cuckoo', 0.2, { face: false }); cuckoo.visible = false
// 右の壁の額（壁の向こうが隣の部屋。カラオケで揺れる）
const artTex = canvasTex(160, 120, (x, w, h) => { x.fillStyle = '#f2ead6'; x.fillRect(0, 0, w, h); x.fillStyle = '#7fa36e'; x.beginPath(); x.ellipse(50, 80, 30, 26, 0, 0, 7); x.fill(); x.fillStyle = '#d9607e'; for (const [a, b] of [[40, 64], [62, 70], [50, 86], [96, 60], [118, 76]]) { x.beginPath(); x.arc(a, b, 9, 0, 7); x.fill() } x.fillStyle = '#e8b04a'; x.beginPath(); x.arc(126, 30, 14, 0, 7); x.fill() })
const frame = new THREE.Group(); frame.position.set(R.x1 - 0.02, 1.45, -1.45); frame.rotation.y = -Math.PI / 2; scene.add(frame)
box(0.5, 0.38, 0.03, std('#5a3d24', { r: 0.5 }), [0, 0, 0], frame); plane(0.42, 0.3, std('#ffffff', { map: artTex }), [0, 0, 0.017], null, frame)
// 犬のベッド（左）
cyl(0.25, 0.27, 0.08, std('#a9786a', { r: 1 }), [-0.5, 0.04, -0.85], 28)
cyl(0.2, 0.2, 0.05, std('#e8d8c0', { r: 1 }), [-0.5, 0.07, -0.85], 28)
const dog = paper('d_sleep', 0.3); dog.position.set(-0.5, 0.07, -0.81)
addBlobShadow(dog, 0.4, { opacity: 0.25 })
// 低いテーブルとスマホ（右）
box(0.5, 0.03, 0.34, std('#d9c29a', { r: 0.5 }), [0.55, 0.3, -0.88]); for (const [lx, lz] of [[0.33, -1.01], [0.77, -1.01], [0.33, -0.75], [0.77, -0.75]]) box(0.03, 0.29, 0.03, std('#a88a5e'), [lx, 0.145, lz])
const phoneC = document.createElement('canvas'); phoneC.width = 64; phoneC.height = 128
const phoneT = new THREE.CanvasTexture(phoneC); phoneT.colorSpace = THREE.SRGBColorSpace
const phone = new THREE.Group(); phone.position.set(0.56, 0.322, -0.86); scene.add(phone)
box(0.075, 0.012, 0.15, std('#1c1c20', { r: 0.3 }), [0, 0, 0], phone)
const phoneScreen = plane(0.066, 0.138, new THREE.MeshBasicMaterial({ map: phoneT, toneMapped: false }), [0, 0.007, 0], [-Math.PI / 2, 0, 0], phone)
const mug = cyl(0.03, 0.028, 0.07, std('#e6e2da', { r: 0.4 }), [0.4, 0.35, -0.8], 16)
// 上の子（廊下から忍び足）・宅配の人・選挙カー・焼き芋屋
const kid = paper('k_horn', 0.78); kid.visible = false
addBlobShadow(kid, 0.4, { opacity: 0.3 })
const car = paper('car', 0.42, { face: false }); car.visible = false
const imo = paper('imo', 0.42, { face: false }); imo.visible = false
// 天井と照明（昼なので弱い）
plane(2.1, 4.4, std('#f3eee4', { r: 1 }), [0, R.h, 0.3], [Math.PI / 2, 0, 0])
const ceilLamp = cyl(0.22, 0.26, 0.05, std('#fbf7ee', { e: '#fff3dc', ei: 0.5 }), [0, R.h - 0.03, -0.6], 32)
const lampLight = new THREE.PointLight('#fff0d6', 1.2, 6, 1.4); lampLight.position.set(0, 2.2, 0); scene.add(lampLight)

// ---- 吊りかご（スタンドの弧から下がっている。左右に振れる）
const PIVOT = new THREE.Vector3(0, 1.16, 0.32), ROPE = 0.74, MAXANG = 0.3
const standM = std('#c9a77a', { r: 0.45 })
const standCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.02, -0.12), new THREE.Vector3(0, 0.7, -0.14), new THREE.Vector3(0, 1.12, -0.06), new THREE.Vector3(0, 1.22, 0.14), new THREE.Vector3(0, 1.18, 0.32)])
const stand = new THREE.Mesh(new THREE.TubeGeometry(standCurve, 40, 0.025, 10), standM); scene.add(stand)
box(0.7, 0.03, 0.08, standM, [0, 0.015, -0.12]); box(0.08, 0.03, 0.5, standM, [0, 0.015, 0.0])
const hook = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 8, 16), std('#b8b0a0', { m: 0.7, r: 0.3 })); hook.position.copy(PIVOT); scene.add(hook)
const swing = new THREE.Group(); swing.position.copy(PIVOT); scene.add(swing)
const basketTex = canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#e1bf86'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 10) for (let j = 0; j < h; j += 8) { x.fillStyle = ((i / 10 + j / 8) % 2) ? 'rgba(140,96,44,.35)' : 'rgba(255,240,210,.25)'; x.fillRect(i, j, 10, 8) } })
basketTex.wrapS = THREE.RepeatWrapping; basketTex.repeat.set(3, 1)
const basketMat = std('#ffffff', { map: basketTex, r: 0.85 })
const bowlGeo = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
const basket = new THREE.Mesh(bowlGeo, basketMat); basket.material.side = THREE.DoubleSide; basket.scale.set(0.37, 0.17, 0.22); basket.position.set(0, -ROPE, 0); swing.add(basket)
const rimMat = std('#c99a5a', { r: 0.6, e: '#ffcf7a', ei: 0 })
const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 40), rimMat); rim.rotation.x = Math.PI / 2; rim.scale.set(0.37, 0.22, 0.37); rim.position.set(0, -ROPE, 0); swing.add(rim)
const ropeM = std('#efe6d6', { r: 1 })
for (const [rx, rz] of [[-0.32, 0.1], [0.32, 0.1], [-0.32, -0.1], [0.32, -0.1]]) {
  const a = new THREE.Vector3(0, 0, 0), b = new THREE.Vector3(rx, -ROPE + 0.01, rz), len = a.distanceTo(b)
  const r = cyl(0.004, 0.004, len, ropeM, [rx / 2, (-ROPE + 0.01) / 2, rz / 2], 6, swing); r.lookAt(swing.localToWorld(b.clone())); r.rotateX(Math.PI / 2)
}
// かごの中の赤ちゃん（カメラの方へ少し起こす）と鼻ちょうちん
const babyPivot = new THREE.Group(); babyPivot.position.set(0, -ROPE - 0.06, 0.02); swing.add(babyPivot)
const baby = paper('b_deep', 0.36, { face: false, parent: babyPivot })
const bubbleMat = new THREE.MeshStandardMaterial({ color: '#cfe8ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.62, emissive: '#7fb2e6', emissiveIntensity: 0.25 })
const noseBubble = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), bubbleMat); babyPivot.add(noseBubble)
const shine = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 })); shine.position.set(-0.35, 0.4, 0.75); noseBubble.add(shine)
// 鼻の位置（画像ごとの、左下を0とした割合）
const NOSE = { b_deep: [0.405, 0.6], b_light: [0.39, 0.6], b_fuss: [0.4, 0.6] }

// 音の出どころ（タップの的）
const SRC = {
  door: new THREE.Vector3(-0.7, 1.2, hallZ + 0.02),
  dog: new THREE.Vector3(-0.5, 0.22, -0.81),
  kid: new THREE.Vector3(-0.72, 0.55, -1.78),
  phone: new THREE.Vector3(0.56, 0.34, -0.86),
  frame: new THREE.Vector3(R.x1 - 0.03, 1.45, -1.45),
  papa: new THREE.Vector3(0.36, 0.6, -1.42),
  window: new THREE.Vector3(0.55, 1.4, R.z0),
  clock: new THREE.Vector3(-0.17, 1.62, R.z0 + 0.05),
}
const SRC_OF = { bell: 'door', dog: 'dog', kid: 'kid', kid2: 'kid', kid3: 'kid', phone: 'phone', gran: 'phone', karaoke: 'frame', sneeze: 'papa', vacuum: 'papa', car: 'window', imo: 'window', thunder: 'window', clock: 'clock', granvisit: 'door' }
const PAPA_SOFA = SRC.papa.clone()

// ---- カメラ（かごの横に座っている自分の目。縦長ほど画角を広げる）
const CAM = { p: new THREE.Vector3(0, 1.3, 1.16), t: new THREE.Vector3(0.02, 0.7, -0.75) }
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h
  renderer.setSize(w, h, false); camera.aspect = a
  const hf = 62 * Math.PI / 180
  camera.fov = clamp(2 * Math.atan(Math.tan(hf / 2) / a) * 180 / Math.PI, 50, 92)
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize); resize()

// ============================================================ 遊びの状態（sim でも同じ処理を回す）
const DUR = 120, W0 = 2 * Math.PI / 1.7, DAMP = 0.17, KICK = 0.45, WIN_K = 0.7, OK_LO = 0.3, OK_HI = 0.82, BUSY = 0.42, JOLT = 8
const TUT_KEY = 'bn_tut1'
// v2: 4つの場面。場面ごとに新しい邪魔者・状況を1つ以上足す。場面の変わり目は凪（何も来ない数秒）
const SC = [
  { from: 0, to: 26, pool: ['bell', 'dog', 'phone'], gap: [6.5, 8.5] },
  { from: 32, to: 56, pool: ['kid', 'karaoke', 'car', 'phone', 'dog', 'sneeze'], gap: [5, 7] },
  { from: 63, to: 86, pool: ['thunder', 'kid2', 'dog', 'sneeze', 'phone', 'karaoke'], gap: [4, 5.4] },
  { from: 92, to: 108, pool: ['kid3', 'gran', 'car', 'dog', 'bell', 'vacuum'], gap: [3.4, 4.6] },
]
const POOL = SC[0].pool
// v3 蚊（2026-11-11 本人「蚊が飛んでくることも。タップして倒す感じ」）。13:30 の場面から、15〜20秒に1匹だけ。
// ふらふら回りながら赤ちゃんの顔へ寄り、T 秒で頬に止まり、LAND 秒で刺す（眠り -BITE）。タップで倒せるが、
// 顔の近く（NEAR m 以内。輪が赤い）で叩くとパチンの音で起きかける（眠り -SWAT_NEAR・劇画の片目）。離れた所で叩けば無傷
const MQ = { T: 8, LAND: 0.9, BITE: 22, NEAR: 0.24, SWAT_NEAR: 14, first: [37, 43], gap: [17, 23], last: 86 }
const G = { mode: 'boot', t: 0, clock: 0, texts: { bubble: null, hint: null }, paused: false, speed: 1, playNo: 0, post: {}, postKind: {}, noises: [], S: 80, th: 0, v: 0, hist: [], log: [] }
let rng = mulberry(1)
const rnd = (a, b) => a + (b - a) * rng()
let mqR = mulberry(2)
const mrnd = (a, b) => a + (b - a) * mqR()

function newGame(seed, learn = false) {
  G.seed = seed; rng = mulberry(seed)
  G.t = 0; G.mode = 'play'; G.over = null; G.endT = 0
  G.S = 72; G.th = 0.5; G.v = 0; G.busy = 0; G.idleTurns = 0; G.lastPush = 0; G.idleFuss = 0; G.idleSndAt = 0
  G.good = 0; G.jolts = 0; G.prevented = 0; G.stopped = 0; G.through = 0; G.misses = 0
  G.sumS = 0; G.hist = []; G.log = []; G.events = []
  G.noises = []; G.post = {}   // post[src] = 片づけた後の見た目の残り秒
  G.next = learn ? 10 : 6.5; G.lastKinds = []
  G.carKind = params.has('imo') ? 'imo' : rng() < 0.3 ? 'imo' : 'car'
  G.granLeft = rng() < 0.4 ? 1 : 0
  G.clockDone = false; G.scene = -1; G.fixed = { combo: 44 + rng() * 6, vacuum: 72 + rng() * 6, visit: 101 + rng() * 3, climax: 111 }; G.hurt = {}; G.shown = {}; G.curtain = 0; G.firstSeen = {}
  G.eyeT = 0; G.eyeUsed = rng() < 0.6 ? false : true; G.popT = 0; G.popAt = null; G.bubbleOn = true; G.fussAt = 0; G.talkAt = rnd(18, 30); G.papaTalkAt = rnd(35, 50)
  G.strongT = 0; G.minLate = null; G.gek = G.cock = G.lineOn = G.blk = G.wail2 = false; G.cause = null; G.line = ''
  G.learn = learn ? { push: 0, handled: 0, shown: '', joltT: 0 } : null
  mqR = mulberry(seed * 7 + 11)   // 蚊は別のくじ（邪魔者の順番を変えない）
  G.mq = null; G.mqWaitTo = null; G.mqNext = mrnd(MQ.first[0], MQ.first[1]); G.mqSeen = 0; G.mqKills = 0; G.mqBites = 0; G.mqNear = 0; G.itchT = 0
}
const progress = () => clamp(G.t / DUR, 0, 1)
const amp = () => Math.hypot(G.th, G.v / W0)
const inWindow = () => { const a = amp(); return a < 0.15 || Math.abs(G.th) >= WIN_K * a }
function ev(e) { if (G.events.length < 500) G.events.push([Math.round(G.t * 10) / 10, e]) }

// かごを押す（タップ）
function push() {
  if (G.mode !== 'play' || G.over) return 'off'
  if (G.busy > 0) return 'busy'
  const a = amp()
  if (inWindow()) {
    // 端で受け止めて押し返す: 位置はそのまま、中心へ向かう速さだけ足す（振れ幅が √(a²+KICK²) になる）
    const dir = a < 0.15 ? (G.th > 0 ? -1 : 1) : -Math.sign(G.th) || 1
    const A2 = Math.hypot(a, KICK)
    G.v = dir * W0 * Math.sqrt(Math.max(0, A2 * A2 - G.th * G.th)); G.good++; ev('push')
    G.idleTurns = 0; G.lastPush = G.t; G.idleFuss = 0
    if (G.learn) G.learn.push++
    sfx('creak', { vol: 0.35 })
    if (!SIM) handTo(null)
    return 'ok'
  }
  // 途中で押した: ガタッ
  G.v += (rng() < 0.5 ? 1 : -1) * W0 * 0.14; G.S -= JOLT; hurt('jolt', JOLT); G.jolts++; ev('jolt')
  sfx('jolt', { vol: 0.75 }); sfx('creak', { vol: 0.6, rate: 0.8 })
  if (!SIM) { fx.shake(0.02, 0.2); handTo(null) }
  if (G.learn) G.learn.joltT = 2.2
  // 最初のガタッで6割: 赤ちゃんが片目を開けて渋く見る（すぐ寝る）
  if (!G.eyeUsed && G.S > 30) { G.eyeUsed = true; G.eyeT = 1.4; ev('eye'); sfx('j_rare', { vol: 0.35 }) }
  if (G.S <= 0) finish('cry')
  return 'jolt'
}
// 音の出どころをタップ
function tapSrc(src) {
  if (G.mode !== 'play' || G.over) return 'off'
  if (G.busy > 0) return 'busy'
  G.busy = BUSY
  if (!SIM) handTo(src)
  const n = G.noises.find(n => n.src === src && (n.st === 'warn' || n.st === 'on'))
  if (!n) { G.misses++; ev('miss:' + src); return 'miss' }
  const D0 = BN.NOISE[n.kind]
  if (D0.need && (n.hits = (n.hits || 0) + 1) < D0.need) { ev('hit:' + n.kind); sfx(n.kind === 'kid3' ? 'taiko' : 'paper', { vol: 0.25 }); if (!SIM && !G.shown.multi) { G.shown.multi = 1; say('hint', L(BN.HINT.multi), '', 2) } return 'hit' }
  const was = n.st
  n.st = 'done'; n.t = 0
  if (was === 'warn') G.prevented++; else G.stopped++
  G.log.push([n.at, n.kind, was === 'warn' ? 'p' : 's'])
  G.post[src] = 2.6; G.postKind = G.postKind || {}; G.postKind[src] = n.kind
  ev((was === 'warn' ? 'prevent:' : 'stop:') + n.kind)
  if (G.learn) G.learn.handled++
  const D = BN.NOISE[n.kind]
  sayAt(src, L(D.done), 'done', 1.6)
  const S2 = { bell: 'paper', dog: 'chew', kid: null, phone: 'paper', gran: 'paper', karaoke: 'knock', sneeze: 'squeak', car: 'window', imo: 'window', clock: null, thunder: 'window', vacuum: 'click', granvisit: 'paper' }[n.kind]
  if (S2) sfx(S2, { vol: n.kind === 'karaoke' ? 0.4 : 0.5 })
  if (n.kind === 'karaoke') { if (!SIM) Snd.loop('karaoke', null) }
  if (n.kind === 'car' || n.kind === 'imo') G.winShut = 3.2
  if (n.kind === 'thunder') { G.winShut = 4; G.curtain = 5 }
  if (n.kind === 'vacuum' && !SIM) Snd.loop('vac', null)
  return was === 'warn' ? 'prevent' : 'stop'
}
function spawn(kind) {
  const D = BN.NOISE[kind], p = progress()
  const warn = G.learn && !G.noises.length ? 4.6 : D.warn * lerp(0.95, 0.75, p)
  const n = { kind, src: SRC_OF[kind], st: 'warn', t: 0, warn, len: D.len, at: G.t, tick: 0 }
  G.noises.push(n); ev('spawn:' + kind)
  if (!G.firstSeen[kind]) { G.firstSeen[kind] = 1; ev('new:' + kind) }
  if (kind === 'thunder') { if (!SIM) { flash(0.75); if (!G.shown.thunder) { G.shown.thunder = 1; say('hint', L(BN.HINT.thunder), '', 2.4) } } }
  if (kind === 'vacuum' && !SIM && !G.shown.vacuum) { G.shown.vacuum = 1; say('hint', L(BN.HINT.vacuum), '', 2.4) }
  // 気配の音（小さい）
  if (kind === 'car' || kind === 'imo') sfx('car', { vol: 0.18, dest: 'muf' })
  return n
}
function busySrc(src) { return G.noises.some(n => n.src === src && (n.st === 'warn' || n.st === 'on')) || (G.post[src] || 0) > 0 }
function schedule() {
  // 場面の切り替え（凪のあいだに場面の名前を出す）
  const si = G.t >= 90 ? 3 : G.t >= 60 ? 2 : G.t >= 30 ? 1 : 0
  if (si !== G.scene) {
    G.scene = si; ev('scene:' + si); ev('new:scene' + si)
    if (si > 0 && !SIM && !G.learn) say('hint', L(BN.SCENES[si].t), '', 2.2)
    if (si === 2 && !SIM) { Snd.loop('rain', S_('amb_rain'), 0.22); Snd.loop('amb', null) }
    if (si > 0) G.next = Math.max(G.next, SC[si].from)
  }
  // 決まった時刻の出来事
  if (!G.clockDone && G.t >= 61) { G.clockDone = true; if (!busySrc('clock')) spawn('clock') }
  if (G.fixed.combo && G.t >= G.fixed.combo) { G.fixed.combo = 0; if (!busySrc('door') && !busySrc('dog')) { spawn('bell'); spawn('dog').warn += 0.6; ev('new:combo'); if (!SIM) say('hint', L(BN.COMBO), '', 1.8) } }
  if (G.fixed.vacuum && G.t >= G.fixed.vacuum) { if (!busySrc('papa')) { G.fixed.vacuum = 0; spawn('vacuum') } }
  if (G.fixed.visit && G.t >= G.fixed.visit) { if (!busySrc('door')) { G.fixed.visit = 0; spawn('granvisit') } }
  if (G.fixed.climax && G.t >= G.fixed.climax) {
    G.fixed.climax = 0; ev('new:climax'); if (!SIM) say('hint', L(BN.CLIMAX), '', 2)
    let d = 0; for (const k of ['kid3', 'dog', 'vacuum', 'gran']) { if (!busySrc(SRC_OF[k])) { const kk = k; setTimeout0(d, () => { if (!G.over && !busySrc(SRC_OF[kk])) spawn(kk) }); d += 0.35 } }
  }
  const sc = SC[si]
  if (G.t < G.next || G.t < sc.from || G.t > sc.to) return
  let cands = sc.pool.filter(k => !busySrc(SRC_OF[k]) && !G.lastKinds.includes(k))
  if (si === 2 && !G.firstSeen.thunder) cands = cands.includes('thunder') ? ['thunder'] : cands
  if (G.learn && !G.noises.length) cands = ['dog']
  if (!cands.length) { G.next = G.t + 1; return }
  let k = cands[Math.floor(rng() * cands.length)]
  if (k === 'car') k = G.carKind
  spawn(k); G.lastKinds = [k === 'imo' ? 'car' : k, ...G.lastKinds].slice(0, 2)
  // 場面2から、たまに2つ重なる（どちらを先に止めるか）
  if (si >= 2 && rng() < (si === 3 ? 0.6 : 0.4)) {
    const c2 = sc.pool.filter(x => !busySrc(SRC_OF[x]) && x !== k && SRC_OF[x] !== SRC_OF[k] && x !== 'car')
    if (c2.length) { const k2 = c2[Math.floor(rng() * c2.length)]; setTimeout0(0.9, () => { if (!G.over && !busySrc(SRC_OF[k2])) spawn(k2) }) }
  }
  G.next = G.t + rnd(sc.gap[0], sc.gap[1])
}
// sim でも動く「何秒後に」
function setTimeout0(sec, f) { (G.later = G.later || []).push({ at: G.t + sec, f }) }

// ============================================================ 蚊（v3）
// 赤ちゃんの顔の位置（かごの振れから計算する。sim でも同じ）
// 起動時に、寝顔の絵（b_deep）の顔の位置から測り直す（calibHead）。これは届く前の仮の値
const HEAD_L = { x: -0.04, y: -0.6, z: 0.17 }
function headW(out, th = G.th) { const a = th * MAXANG, c = Math.cos(a), s = Math.sin(a); return out.set(PIVOT.x + HEAD_L.x * c - HEAD_L.y * s, PIVOT.y + HEAD_L.x * s + HEAD_L.y * c, PIVOT.z + HEAD_L.z) }
const _h0 = new THREE.Vector3(), _h1 = new THREE.Vector3()
function mqSpawn() {
  const m = { st: 'fly', t: 0, T: MQ.T * mrnd(0.92, 1.12), ph: mrnd(0, Math.PI * 2), w: (mqR() < 0.5 ? -1 : 1) * mrnd(0.75, 1.0), p: new THREE.Vector3(), off: [0, 0, 0], d: 1, near: false, born: Math.round(G.t * 100) / 100, vx: 0 }
  G.mq = m; G.mqSeen++; ev('spawn:mosq'); mqPos(m)
  if (!SIM) {
    Snd.loop('mosq', S_('mosq'), 0.05, 0.3)
    if (!G.shown.mosq) { G.shown.mosq = 1; say('hint', L(BN.HINT.mosq), '', 3.2) }
  }
}
// 位置: 顔のまわりを回りながら、だんだん近づく（遠いうちは揺れるかごに付いて行かない）
function mqPos(m) {
  const x0 = m.p.x
  if (m.st === 'dead') { m.p.copy(m.p0); m.p.y -= Math.min(0.45, m.t * m.t * 2.2); m.p.x += Math.sin(m.t * 9) * 0.01; return }
  let off, k = 1
  if (m.st === 'fly') {
    k = ease(m.t / m.T); const r = lerp(0.62, 0.05, k * k), a = m.ph + m.t * m.w   // しばらく遠くを回り、後半で一気に寄る
    off = [Math.cos(a) * r * 0.45 + Math.sin(m.t * 7.3) * 0.012, Math.sin(a) * r * 0.72 + 0.12 * (1 - k) + Math.sin(m.t * 11.7) * 0.01, Math.sin(a * 0.7) * r * 0.2 - 0.12 * (1 - k)]
  } else if (m.st === 'leave') { const q = m.t / 1.2; off = [0.05 + q * 0.55 * Math.sign(m.w), 0.03 + q * 0.6, 0.03] }
  else off = [-0.035, -0.012 + Math.sin(m.t * 30) * 0.002, 0.035]   // ほっぺに止まっている
  headW(_h1); headW(_h0, 0); _h0.lerp(_h1, m.st === 'fly' ? k * k : 1)
  m.p.set(_h0.x + off[0], _h0.y + off[1], _h0.z + off[2]); m.off = off
  m.d = Math.hypot(off[0], off[1], off[2]); m.near = m.st === 'land' || (m.st === 'fly' && m.d < MQ.NEAR + (m.near ? 0.06 : 0))   // 境目で輪の色がちらつかないよう幅を持たせる
  m.vx = m.p.x - x0
}
function stepMosq(dt) {
  const m = G.mq
  if (!m) {
    if (G.learn || G.t < G.mqNext || G.t > MQ.last) return
    // ほかの邪魔者が鳴っている・2つ以上いる時は少し待つ（画面が混みすぎない。最大4秒まで待つ）
    const live = G.noises.filter(n => n.st === 'warn' || n.st === 'on')
    if ((live.length >= 2 || live.some(n => n.st === 'on')) && G.t < (G.mqWaitTo ??= G.t + 4)) return
    G.mqWaitTo = null
    mqSpawn(); return
  }
  m.t += dt
  if (m.st === 'fly' && m.t >= m.T) { m.st = 'land'; m.t = 0; ev('land:mosq') }
  else if (m.st === 'land' && m.t >= MQ.LAND) {
    // 刺した: 赤ちゃんがぐずる
    m.st = 'leave'; m.t = 0; G.mqBites++; G.S -= MQ.BITE; hurt('mosq', MQ.BITE); G.itchT = 2.4; ev('bite:mosq')
    sfx('fuss', { vol: 0.5 }); sayAt('baby', L(BN.MOSQ.bite), 'loud', 1.8)
    if (!SIM) fx.shake(0.03, 0.3)
  }
  else if ((m.st === 'leave' && m.t >= 1.2) || (m.st === 'dead' && m.t >= 1.1)) { G.mq = null; G.mqNext = G.t + mrnd(MQ.gap[0], MQ.gap[1]); if (!SIM) Snd.loop('mosq', null, 0, 0.3); return }
  mqPos(m)
  // 羽音は顔に近いほど大きい
  if (!SIM && m.st !== 'dead' && (m.vt = (m.vt || 0) - dt) <= 0) { m.vt = 0.1; const l = Snd.loops.mosq; if (l && l.g && Snd.ctx) l.g.gain.setTargetAtTime(0.05 + 0.32 * clamp(1 - m.d / 0.7, 0, 1), Snd.ctx.currentTime, 0.12) }
}
function mqAlive() { return G.mq && (G.mq.st === 'fly' || G.mq.st === 'land') }
const mqXY = () => toScreen(G.mq.p)
// 判定は見た目（絵は56px、体は約40px）より大きい円
const mqHitR = () => clamp(innerWidth * 0.125, 46, 60)
// パチン。顔の近くで叩くと、その音で起きかける
function swat() {
  if (G.busy > 0) return 'busy'
  const m = G.mq; G.busy = BUSY
  if (!SIM) handTo(mqXY())
  const near = m.near
  m.st = 'dead'; m.t = 0; m.p0 = m.p.clone(); G.mqKills++
  sfx('smack', { vol: near ? 1 : 0.55 })
  if (!SIM) Snd.loop('mosq', null, 0, 0.06)
  if (near) {
    G.S -= MQ.SWAT_NEAR; hurt('swat', MQ.SWAT_NEAR); G.mqNear++; ev('swat:near')
    if (G.S > 25) G.eyeT = 1.3
    sayAt('baby', L(BN.MOSQ.near), 'loud', 1.5)
    if (!SIM) { fx.shake(0.04, 0.3); flash(0.25) }
  } else { ev('swat:far'); sayAt('mosq', L(BN.MOSQ.kill), 'done', 1.3) }
  if (G.S <= 0) finish('cry')
  return near ? 'near' : 'kill'
}
// 画面のある点を押した: 蚊 → かご → 音の出どころ の順に当てる
function tapAt(x, y, inCradle) {
  if (G.mode !== 'play' || G.over) return 'off'
  if (mqAlive()) {
    const p = mqXY(), d = Math.hypot(p.x - x, p.y - y)
    if (d < mqHitR()) return swat()
    // 蚊のすぐ横の空振りは、かごや物に当てない（狙ったのは蚊なので、ガタッにしない）
    if (d < mqHitR() * 1.7) { if (G.busy > 0) return 'busy'; G.busy = BUSY * 0.6; if (!SIM) handTo({ x, y }); ev('whiff:mosq'); return 'whiff' }
  }
  if (inCradle == null) { const r = cradleRect(); inCradle = x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 }
  if (inCradle) return push()
  const s = hitSrc(x, y); return s ? tapSrc(s) : 'none'
}

function stepNoise(n, dt) {
  const D = BN.NOISE[n.kind]
  n.t += dt
  if (n.st === 'warn' && n.t >= n.warn) {
    n.st = 'on'; n.t = 0; n.tick = 0; ev('on:' + n.kind)
    sayAt(n.src, L(D.say), 'loud', Math.min(2.4, Math.max(1.4, D.len)))
    if (D.one) { G.S -= D.one * (G.learn ? 0.5 : 1); hurt(n.kind, D.one); if (!SIM) { fx.shake(0.05, 0.35); fx.zoom(0.05, 0.3) } }
    onSound(n, true)
    if (n.kind === 'karaoke' && !SIM) Snd.loop('karaoke', S_('karaoke'), 0.5)
    if (n.kind === 'vacuum' && !SIM) Snd.loop('vac', S_('vacuum'), 0.45)
  } else if (n.st === 'on') {
    if (D.drain) { G.S -= D.drain * dt * (G.learn ? 0.5 : 1); hurt(n.kind, D.drain * dt) }
    n.tick += dt; onSound(n, false)
    if (n.t >= n.len) { n.st = 'gone'; n.t = 0; G.through++; G.log.push([n.at, n.kind, 't']); ev('through:' + n.kind); if (n.kind === 'karaoke' && !SIM) Snd.loop('karaoke', null); if (n.kind === 'vacuum' && !SIM) Snd.loop('vac', null) }
  } else if (n.st === 'done' || n.st === 'gone') {
    if (n.t > 3) n.dead = true
  }
}
function onSound(n, first) {
  const every = { bell: 2.3, dog: 1.05, kid: 1.7, kid2: 1.2, kid3: 0.9, phone: 1.25, gran: 2.0, car: 99, imo: 3, karaoke: 99, sneeze: 99, clock: 1.1, thunder: 99, vacuum: 99, granvisit: 1.6 }[n.kind]
  if (!first && n.tick < every) return
  n.tick = 0
  const map = { bell: ['bell', 0.8], dog: ['bark', 0.75], kid: ['horn', 0.7], kid2: ['cymbal', 0.7], kid3: ['taiko', 0.9], phone: ['buzz', 0.55], gran: ['ring', 0.5], car: ['car', 0.7], imo: ['whistle', 0.35], sneeze: ['sneeze', 1], clock: ['clockbell', 0.6], thunder: ['thunder', 1], granvisit: ['bell', 0.8] }[n.kind]
  if (map) sfx(map[0], { vol: map[1] })
  if (first && n.kind === 'phone') sfx('sms', { vol: 0.5 })
  if (first && n.kind === 'imo') sfx('car', { vol: 0.5 })
}

function stepGame(dt) {
  if (G.over) { G.endT += dt; return }
  G.t += dt
  if (G.busy > 0) G.busy -= dt
  for (const k in G.post) if (G.post[k] > 0) G.post[k] -= dt
  if (G.winShut > 0) G.winShut -= dt
  // ふりこ（減衰つき）
  const v0 = G.v
  G.v += (-W0 * W0 * G.th - 2 * DAMP * G.v) * dt; G.th += G.v * dt
  const a = amp()
  // 2026-11-25 本人「ゆりかごを3回揺らさずに放置してたらぐずり出すように」: 押さないまま右の端を3回過ぎたら
  // （止まりかけで揺れていない時は 3 往復ぶんの時間で）ぐずり出す。押すと収まる。放っておくほど眠りが速く減る
  if (v0 > 0 && G.v <= 0 && G.th > 0) G.idleTurns++
  if (!G.learn && !G.idleFuss && (G.idleTurns >= 3 || G.t - G.lastPush > 3 * 1.7 + 0.3)) {
    G.idleFuss = 0.001; ev('idlefuss'); sfx('fuss', { vol: 0.5 }); G.idleSndAt = G.t + 1.6
    if (!SIM) sayAt('baby', L(BN.IDLE[Math.floor(rng() * BN.IDLE.length)]), 'loud', 1.4)
  }
  if (G.idleFuss) {
    G.idleFuss += dt
    const d = (3 + 5 * clamp(G.idleFuss / 4, 0, 1)) * dt; G.S -= d; hurt('weak', d)
    if (G.t >= G.idleSndAt) { sfx('fuss', { vol: 0.45 }); G.idleSndAt = G.t + 1.6 }
  }
  // 端で「きい」（音だけ。合図には使わない）
  if (!SIM) { const s = Math.sign(G.v); if (G.lastSign && s !== G.lastSign && a > 0.25) sfx('creak', { vol: 0.08 + a * 0.12, rate: 1.1 }); G.lastSign = s }
  // 眠り
  const learnK = G.learn ? 0.5 : 1
  if (a >= OK_LO && a <= OK_HI) G.S += 2.2 * dt
  else if (a < OK_LO) { const d = (OK_LO - a) / OK_LO * 4.5 * dt * learnK; G.S -= d; hurt('weak', d) }
  else { const d = (4 + (a - OK_HI) / 0.18 * 12) * dt * learnK; G.S -= d; hurt('strong', d); G.strongT += dt }
  for (const k in G.hurt) G.hurt[k] *= Math.pow(0.6, dt)
  if (G.curtain > 0) G.curtain -= dt
  for (const n of G.noises) stepNoise(n, dt)
  G.noises = G.noises.filter(n => !n.dead)
  stepMosq(dt)
  if (G.itchT > 0) G.itchT -= dt
  if (G.later) { for (const l of G.later) if (G.t >= l.at && !l.done) { l.done = true; l.f() } G.later = G.later.filter(l => !l.done) }
  schedule()
  G.S = Math.min(100, G.S)
  G.sumS += Math.max(0, G.S) * dt
  if (G.t > 60) G.minLate = Math.min(G.minLate ?? 100, G.S)
  if (Math.floor(G.t) > G.hist.length - 1) G.hist.push(Math.round(Math.max(0, G.S)))
  if (G.eyeT > 0) G.eyeT -= dt
  if (G.S <= 0) { finish('cry'); return }
  // ぐずり声・寝言（見た目と小ネタ）
  if (G.S < 35 && G.t >= G.fussAt) { sfx('fuss', { vol: 0.35 }); G.fussAt = G.t + rnd(2.2, 3.2) }
  if (G.t >= G.talkAt && G.S > 60) { sayAt('baby', L(BN.SLEEPTALK[Math.floor(rng() * BN.SLEEPTALK.length)]), 'baby', 1.6); G.talkAt = G.t + rnd(28, 40) }
  if (G.t >= G.papaTalkAt) { if (!busySrc('papa') && papa.userData.tex === 'p_nap') sayAt('papa', L(BN.PAPATALK[Math.floor(rng() * BN.PAPATALK.length)]), '', 1.8); G.papaTalkAt = G.t + rnd(40, 55) }
  if (G.learn) learnStep(dt)
  if (G.t >= DUR) finish('win')
}
function hurt(k, v) { G.hurt[k] = (G.hurt[k] || 0) + v }
function causeOf() { let best = null, bv = 0; for (const k in G.hurt) if (G.hurt[k] > bv) { bv = G.hurt[k]; best = k } return best }
function finish(kind) {
  if (G.over) return
  G.over = kind; G.endT = 0; ev('end:' + kind)
  for (const n of G.noises) if (n.st === 'warn' || n.st === 'on') n.st = 'gone'
  if (G.mq && G.mq.st !== 'dead') G.mq = null
  if (!SIM) { Snd.loop('karaoke', null); Snd.loop('vac', null); Snd.loop('mosq', null, 0, 0.2); Snd.loop('bgm', null, 0, 0.2) }
  G.cause = kind === 'cry' ? causeOf() : null
  G.line = kind === 'cry' ? L(BN.CAUSE[G.cause] || BN.GEKIGA[Math.floor(rng() * BN.GEKIGA.length)]) : L(BN.WIN_GEKIGA)
  if (kind === 'cry') { G.S = 0; sfx('wail', { vol: 1 }); if (!SIM) { fx.shake(0.07, 0.6); cutin('c_wail') } }
  else { sfx('coo', { vol: 0.7 }); sfx('j_win', { vol: 0.6 }); sayAt('baby', L(BN.WIN[0]), 'baby', 2.4) }
  unsay('hint')
}
function result() {
  const ko = G.over === 'cry', sec = Math.round(G.t)
  const mean = G.t > 0 ? G.sumS / G.t : 0
  const points = ko ? Math.round(Math.min(39, G.t / 3)) : Math.round(clamp(mean, 0, 100))
  const title = ko ? L(BN.KO_TITLES.find(r => sec >= r.sec).t) : L(BN.TITLES.find(r => points >= r.min).t)
  return { ko, sec, points, title, mean: Math.round(mean), prevented: G.prevented, stopped: G.stopped, through: G.through, jolts: G.jolts, good: G.good, line: G.line, cause: G.cause, minLate: G.minLate ?? null, mq: { seen: G.mqSeen, kills: G.mqKills, bites: G.mqBites, near: G.mqNear } }
}

// ============================================================ 初めての1回: 遊びの中で、その時に合わせて教える（止まって待たない）
function learnStep(dt) {
  const l = G.learn
  if (l.joltT > 0) l.joltT -= dt
  if ((l.push >= 3 && l.handled >= 1) || G.t > 42) { G.learn = null; G.lastPush = G.t; G.idleTurns = 0; store.set(TUT_KEY, '1'); unsay('hint'); return }
  const live = G.noises.find(n => n.st === 'warn' || n.st === 'on')
  if (live && l.handled < 1) hint('noise', live.src)
  else if (l.joltT > 0) hint('jolt')
  else if (amp() > OK_HI) hint('strong')
  else if (l.push < 3) hint('push')
  else unsay('hint')
}
function hint(k, src) {
  if (SIM) return
  const l = G.learn; l.src = src
  if (l.shown === k && G.texts.hint) return
  l.shown = k
  say('hint', L(BN.HINT[k]), '', 30)
}

// ============================================================ 文字（同時に2つまで: 教える一文＋吹き出し1つ）
function say(slot, text, cls = '', sec) { if (SIM) return; G.texts[slot] = { text, cls, until: G.clock + (sec || Math.max(1.4, 0.9 + text.length * 0.09)), born: G.clock, at: null } }
function sayAt(at, text, cls = '', sec) { if (SIM) return; G.texts.bubble = { text, cls, until: G.clock + (sec || Math.max(1.2, 0.9 + text.length * 0.09)), born: G.clock, at } }
function unsay(slot) { G.texts[slot] = null }
function flash(a = 0.8) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = String(a); requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity .6s'; f.style.opacity = '0' })) }

// ============================================================ 画面（DOM）
const VIEWS = ['vTitle', 'vHow', 'vPlay', 'vResult']
function show(id) { for (const v of VIEWS) $(v).hidden = v !== id; $('bMute').hidden = id === 'vResult' }
const v3 = new THREE.Vector3()
function toScreen(p) { v3.copy(p).project(camera); return { x: (v3.x + 1) / 2 * innerWidth, y: (1 - v3.y) / 2 * innerHeight } }
function srcXY(src) { return src === 'baby' ? babyXY() : src === 'mosq' ? (G.mq ? toScreen(G.mq.p) : babyXY()) : src && typeof src === 'object' ? src : toScreen(SRC[src]) }
function babyXY() { const p = new THREE.Vector3(0, 0.3, 0); baby.localToWorld(p.set(-0.1, 0.75, 0)); return toScreen(p) }
function cradleRect() {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const px of [-0.62, 0.62]) for (const py of [0.24, 0.7]) { const s = toScreen(new THREE.Vector3(px, py, PIVOT.z)); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y) }
  return { x0: Math.max(0, x0), y0: Math.max(0, y0 - 10), x1: Math.min(innerWidth, x1), y1: innerHeight }
}
function hitSrc(x, y) {
  let best = null, bd = 1e9; const r = Math.max(54, innerWidth * 0.15)
  for (const s in SRC) { if (s === 'kid' && !kid.visible) continue; const p = srcXY(s), d = Math.hypot(p.x - x, p.y - y); if (d < r && d < bd) { bd = d; best = s } }
  return best
}
function clockDom() {
  const k = clamp(G.t / DUR, 0, 1), mins = 13 * 60 + k * 120
  const key = Math.floor(mins); const el = $('hHour'); if (el.dataset.k == key) return; el.dataset.k = key
  const ha = ((mins / 60) % 12) / 12 * Math.PI * 2, ma = (mins % 60) / 60 * Math.PI * 2
  el.setAttribute('x2', 40 + Math.sin(ha) * 18); el.setAttribute('y2', 40 - Math.cos(ha) * 18)
  $('hMin').setAttribute('x2', 40 + Math.sin(ma) * 27); $('hMin').setAttribute('y2', 40 - Math.cos(ma) * 27)
  // 13時から15時の扇（残り）
  const a0 = ((mins / 60) % 12) / 12 * Math.PI * 2, a1 = 3 / 12 * Math.PI * 2, r = 31
  const p = (a) => (40 + Math.sin(a) * r).toFixed(1) + ' ' + (40 - Math.cos(a) * r).toFixed(1)
  $('clockArc').setAttribute('d', a1 - a0 > 0.01 ? `M40 40L${p(a0)}A${r} ${r} 0 0 1 ${p(a1)}Z` : '')
}
function marksDom() {
  const box = $('marks'), live = G.mode === 'play' && !G.over ? G.noises.filter(n => n.st === 'warn' || n.st === 'on') : []
  while (box.children.length < live.length) box.appendChild(document.createElement('i'))
  ;[...box.children].forEach((i, k) => {
    const n = live[k]; if (!n) { i.hidden = true; return }
    i.hidden = false; const p = srcXY(n.src); i.style.left = p.x + 'px'; i.style.top = p.y + 'px'; i.classList.toggle('on', n.st === 'on'); i.dataset.src = n.src
  })
}
function textsDom() {
  const now = G.clock
  for (const k in G.texts) { const v = G.texts[k]; if (v && now > v.until) G.texts[k] = null }
  for (const k of ['bubble', 'hint']) {
    const v = G.texts[k], e = $(k)
    if (!v) { if (!e.hidden) e.hidden = true; continue }
    if (e.dataset.t !== v.text || e.hidden) { e.dataset.t = v.text; e.textContent = v.text; e.className = (k === 'hint' ? 'hint ' : 'bubble ') + v.cls; e.hidden = false }
  }
  const v = G.texts.bubble; if (!v) return
  const e = $('bubble'), p = srcXY(v.at), W = innerWidth, H = innerHeight, w = e.offsetWidth, h = e.offsetHeight
  const left = clamp(p.x - w / 2, 8, W - w - 8), top = clamp(p.y - h - 40, 84, H - h - 16)
  e.style.left = Math.round(left) + 'px'; e.style.top = Math.round(top) + 'px'
  e.style.setProperty('--tail', clamp(p.x - left, 16, w - 16) + 'px')
}
let cradleR = null
function cradleDom() {
  const r = cradleR = cradleRect(), e = $('cradleHit')
  e.style.left = r.x0 + 'px'; e.style.top = r.y0 + 'px'; e.style.width = (r.x1 - r.x0) + 'px'; e.style.height = (r.y1 - r.y0) + 'px'
}
// 手は1本: 押した所へ手が行って戻る
let handAnim = null
function handTo(src) {
  const r = cradleR || cradleRect(), from = { x: (r.x0 + r.x1) / 2 + 40, y: r.y1 - 60 }
  const to = src ? (typeof src === 'object' ? src : srcXY(src)) : toScreen(new THREE.Vector3(G.th > 0 ? 0.3 : -0.3, 0.5, PIVOT.z + 0.15))
  handAnim = { from, to, t: 0, d: src ? BUSY : 0.25 }
}
function handDom(dt) {
  const h = $('hand')
  if (!handAnim) { h.style.opacity = 0; return }
  handAnim.t += dt; const k = handAnim.t / handAnim.d
  if (k >= 1) { handAnim = null; h.style.opacity = 0; return }
  const q = k < 0.5 ? ease(k * 2) : 1 - ease((k - 0.5) * 2) * 0.0
  const x = lerp(handAnim.from.x, handAnim.to.x, Math.min(1, k * 2)), y = lerp(handAnim.from.y, handAnim.to.y, Math.min(1, k * 2))
  h.style.opacity = k < 0.8 ? 1 : (1 - k) * 5; h.style.transform = `translate(${x}px,${y}px) scale(${1 + 0.15 * Math.sin(q * Math.PI)})`
}
// 初めての1回の指
function fingerDom() {
  let f = $('finger')
  const l = G.mode === 'play' && G.learn && G.texts.hint ? G.learn.shown : null
  if (!l || (l !== 'push' && l !== 'noise' && l !== 'jolt')) { if (f) f.hidden = true; return }
  if (!f) { f = document.createElement('div'); f.id = 'finger'; f.className = 'finger'; f.innerHTML = '<svg viewBox="0 0 44 44"><path d="M16 4c2 0 4 2 4 4v12l2-1c2-1 4 0 5 1l6 3c2 1 3 3 3 5l-2 10H14L8 28c-1-2 0-4 2-4s3 1 4 2V8c0-2 0-4 2-4z" fill="#fff" stroke="#222" stroke-width="2.5"/></svg>'; document.body.append(f) }
  let p
  if (l === 'noise' && G.learn.src) p = srcXY(G.learn.src)
  else { if (!inWindow() || (amp() >= 0.15 && G.th <= 0)) { f.hidden = true; return } p = toScreen(new THREE.Vector3(0.25, 0.42, PIVOT.z + 0.1)) }
  f.hidden = false
  const k = (G.clock % 0.7) / 0.7
  f.style.left = p.x + 'px'; f.style.top = (p.y + (k < 0.5 ? k * 14 : (1 - k) * 14)) + 'px'
}
// 蚊（DOM の絵。判定は tapAt）。顔の近くにいる間は輪が赤い＝今叩くと起きる
function mosqDom() {
  const e = $('mosq'), m = G.mode === 'play' && !G.over ? G.mq : null
  if (!m) { if (!e.hidden) e.hidden = true; return }
  const p = toScreen(m.p); e.hidden = false
  if (Math.abs(m.vx) > 0.0004) e.dataset.dir = m.vx > 0 ? 'r' : 'l'
  e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
  e.classList.toggle('near', m.near && m.st !== 'dead'); e.classList.toggle('dead', m.st === 'dead'); e.classList.toggle('land', m.st === 'land')
}
function cutin(img, hold) {
  if (SIM) return
  const c = $('cutin'); c.querySelector('img').src = 'img/' + img + '.webp'
  c.classList.remove('on', 'hold'); void c.offsetWidth; c.classList.add(hold ? 'hold' : 'on')
}

// ---- 指の操作: かご＝押す、それ以外＝音の出どころ
const cradleHit = $('cradleHit')
cradleHit.addEventListener('pointerdown', e => { if (G.mode !== 'play' || G.over) return; e.preventDefault(); firstTouch(); tapAt(e.clientX, e.clientY, true) })
canvas.addEventListener('pointerdown', e => {
  if (G.mode !== 'play' || G.over) return
  e.preventDefault(); firstTouch()
  tapAt(e.clientX, e.clientY, false)
})

// ============================================================ 毎フレームの見た目
const doorDraw = () => {
  const x = doorC.getContext('2d'), W = 128, H = 256
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f4f2ea'); g.addColorStop(1, '#dcd8cc'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect((i * 37) % W, (i * 53) % H, 3, 3) }
  const n = G.noises && G.noises.find(n => (n.kind === 'bell' || n.kind === 'granvisit') && (n.st === 'warn' || n.st === 'on'))
  const done = G.post.door > 0 && G.postKind && (G.postKind.door === 'bell' || G.postKind.door === 'granvisit')
  const visit = n ? n.kind === 'granvisit' : done && G.postKind.door === 'granvisit'
  if (visit) {
    // ばあばとじいじと大きな荷物（3人分の影）
    const k = n ? (n.st === 'warn' ? ease(n.t / n.warn) : 1) : clamp(G.post.door / 2.6, 0, 1)
    x.fillStyle = `rgba(60,40,50,${0.15 + 0.55 * k})`
    for (const [cx, cy, r] of [[40, 96, 20], [88, 80, 22]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.beginPath(); x.arc(cx, cy - r * 0.8, r * 0.9, Math.PI, 0); x.fill(); x.fillRect(cx - r - 6, cy + r - 2, r * 2 + 12, 160) }
    x.fillRect(16, 190, 96, 50)
  } else if (n || done) {
    const k = n ? (n.st === 'warn' ? ease(n.t / n.warn) : 1) : clamp(G.post.door / 2.6, 0, 1)
    x.fillStyle = `rgba(40,50,80,${0.15 + 0.5 * k})`
    const cx = 64 + (done ? (1 - k) * 40 : 0)
    x.beginPath(); x.ellipse(cx, 70, 24, 26, 0, 0, 7); x.fill()
    x.beginPath(); x.ellipse(cx, 40, 30, 12, 0, 0, 7); x.fill()     // 帽子
    x.fillRect(cx - 34, 96, 68, 160)
    x.fillStyle = `rgba(120,90,50,${0.2 + 0.5 * k})`; x.fillRect(cx - 40, 130, 56, 44)   // 箱
  }
  x.strokeStyle = '#6d5238'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6)
  doorT.needsUpdate = true
}
const phoneDraw = (mode) => {
  const x = phoneC.getContext('2d'), W = 64, H = 128
  if (phoneDraw.k === mode) return; phoneDraw.k = mode
  x.fillStyle = '#0d0d12'; x.fillRect(0, 0, W, H)
  if (mode === 'msg') { x.fillStyle = '#e8f0fb'; x.fillRect(2, 2, W - 4, H - 4); x.fillStyle = '#5fbf6a'; for (let i = 0; i < 5; i++) x.fillRect(6, 10 + i * 22, 44, 14); x.fillStyle = '#d83b3b'; x.beginPath(); x.arc(54, 10, 8, 0, 7); x.fill() }
  else if (mode === 'call') { x.fillStyle = '#2e7d4f'; x.fillRect(2, 2, W - 4, H - 4); x.fillStyle = '#f2d6bc'; x.beginPath(); x.arc(32, 46, 16, 0, 7); x.fill(); x.fillStyle = '#d8d8d8'; x.beginPath(); x.arc(32, 38, 15, Math.PI, 0); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(18, 104, 8, 0, 7); x.fill(); x.fillStyle = '#d83b3b'; x.beginPath(); x.arc(46, 104, 8, 0, 7); x.fill() }
  else if (mode === 'down') { x.fillStyle = '#26262c'; x.fillRect(0, 0, W, H); x.fillStyle = '#4a4a52'; x.beginPath(); x.arc(14, 14, 6, 0, 7); x.fill() }
  phoneT.needsUpdate = true
}
function castLook() {
  const live = k => G.mode === 'play' && G.noises ? G.noises.find(n => n.kind === k && (n.st === 'warn' || n.st === 'on')) : null
  const post = (src, kind) => G.post && G.post[src] > 0 && G.postKind && G.postKind[src] === kind
  const jit = a => (Math.random() - 0.5) * a
  // 犬
  const nd = live('dog')
  setPaper(dog, nd ? (nd.st === 'on' ? 'd_bark' : 'd_alert') : post('dog', 'dog') ? 'd_chew' : 'd_sleep', nd ? 0.36 : 0.3)
  dog.position.x = -0.5 + (nd && nd.st === 'on' ? jit(0.02) : 0)
  // 上の子: 廊下から忍び足で来て、ラッパ
  const nk = live('kid') || live('kid2') || live('kid3'), pkk = G.post && G.post.kid > 0 && G.postKind && G.postKind.kid, pk = !!pkk
  kid.visible = !!(nk || pk)
  if (nk) { setPaper(kid, { kid: 'k_horn', kid2: 'k_cym', kid3: 'k_taiko' }[nk.kind], 0.78); const k = nk.st === 'warn' ? ease(nk.t / nk.warn) : 1; kid.position.set(-0.72, 0, lerp(-2.6, -1.78, k)); kid.scale.y *= nk.st === 'on' ? 1 + Math.abs(Math.sin(G.clock * 18)) * 0.04 : 1 }
  else if (pk) { setPaper(kid, pkk === 'kid' ? 'k_shh' : 'k_caught', 0.78); const k = 1 - G.post.kid / 2.6; kid.position.set(-0.72, 0, lerp(-1.78, -2.7, ease(k))) }
  // パパ
  const ns = live('sneeze'), nv = live('vacuum'), pv = post('papa', 'vacuum')
  if (nv || pv) {
    // 起きて「手伝う」。掃除機をかけながら部屋を動き回る（的も一緒に動く）
    let px = 0.5, pz = -1.22
    if (nv && nv.st === 'on') { px = 0.12 + 0.42 * Math.sin(nv.t * 1.3); pz = -1.15 + 0.15 * Math.cos(nv.t * 0.9) }
    if (pv) { px = papa.position.x; pz = papa.position.z }
    setPaper(papa, nv ? (nv.st === 'warn' ? 'p_stretch' : 'p_vac') : 'p_off', 0.8)
    papa.position.set(px + (nv && nv.st === 'on' ? jit(0.01) : 0), 0, pz)
    SRC.papa.set(px, 0.45, pz)
  } else {
    setPaper(papa, ns ? (ns.st === 'warn' ? 'p_sneeze' : 'p_nap') : post('papa', 'sneeze') ? 'p_pinch' : 'p_nap', 0.44)
    papa.position.set(0.56, 0.27 + (ns && ns.st === 'warn' ? Math.abs(Math.sin(G.clock * 9)) * 0.012 * (ns.t / ns.warn) : 0), -1.38)
    SRC.papa.copy(PAPA_SOFA)
  }
  // 夕立: 窓の外が暗くなる。雷を止めたらカーテンが閉まる
  outMat.color.set(G.mode === 'play' && G.scene >= 2 && G.scene < 3 ? '#7d8796' : G.scene >= 3 && G.mode === 'play' ? '#b9c2cc' : '#ffffff')
  const cc = G.curtain > 0 ? 1 : 0
  curtL.position.x = lerp(curtL.position.x, cc ? 0.35 : WIN.x0 - 0.02, 0.15); curtL.scale.x = lerp(curtL.scale.x, cc ? 2.4 : 1, 0.15)
  curtR.position.x = lerp(curtR.position.x, cc ? 0.75 : WIN.x1 + 0.02, 0.15); curtR.scale.x = lerp(curtR.scale.x, cc ? 2.4 : 1, 0.15)
  // スマホ
  const np = live('phone') || live('gran')
  phoneDraw(np ? (np.kind === 'gran' ? 'call' : 'msg') : (post('phone', 'phone') || post('phone', 'gran')) ? 'down' : 'off')
  phone.position.x = 0.56 + (np ? jit(np.st === 'on' ? 0.012 : 0.004) : 0)
  phone.rotation.y = np ? jit(0.1) : 0
  // 額（隣のカラオケ）
  const nr = live('karaoke')
  frame.rotation.z = nr ? Math.sin(G.clock * (nr.st === 'on' ? 26 : 9)) * (nr.st === 'on' ? 0.06 : 0.02) : 0
  // 窓の外の車
  for (const [m, kind] of [[car, 'car'], [imo, 'imo']]) {
    const nc = live(kind), pc = post('window', kind)
    m.visible = !!(nc || pc)
    if (nc) { const k = nc.st === 'warn' ? nc.t / nc.warn : 1 + nc.t / nc.len * 0.6; m.position.set(lerp(-0.9, 0.5, Math.min(k, 1)) + Math.max(0, k - 1) * 0.6, 0.76, -3.5) }
    else if (pc) { m.position.x += 0.004 }
  }
  // 窓を閉める
  sash.position.x = lerp(sash.position.x, G.winShut > 0 ? 0.35 : 0.75, 0.2)
  // 鳩時計
  const nq = live('clock'), pq = post('clock', 'clock')
  cuckoo.visible = !!(nq && (nq.st === 'on' || nq.t > nq.warn * 0.6)) || pq
  clockDoor.rotation.y = nq ? (nq.st === 'on' ? -1.6 : Math.sin(G.clock * 20) * 0.15 * nq.t / nq.warn) : pq ? -1.2 : 0
  if (cuckoo.visible) { const out = nq && nq.st === 'on' ? 0.16 : pq ? 0.07 : 0.04; cuckoo.position.set(-0.17, 1.56 + (nq && nq.st === 'on' ? Math.abs(Math.sin(G.clock * 12)) * 0.02 : 0), R.z0 + 0.05 + out); cuckoo.rotation.z = pq ? 0.3 : 0 }
  // 時計の針
  const mins = 13 * 60 + clamp(G.t / DUR, 0, 1) * 120
  clockHand.rotation.z = -(mins % 60) / 60 * Math.PI * 2; clockHand.position.set(Math.sin((mins % 60) / 60 * Math.PI * 2) * 0.025, -0.04 + Math.cos((mins % 60) / 60 * Math.PI * 2) * 0.025, 0.052)
  doorDraw()
}
function babyLook(dt) {
  let name = 'b_deep'
  const S = G.mode === 'play' || G.mode === 'result' ? G.S : 80
  if (G.over === 'cry') name = 'b_wail'
  else if (G.over === 'win') name = 'b_wake'
  else if (G.eyeT > 0) name = 'b_eye'
  else if (G.mode !== 'play') name = 'b_deep'
  else if (S < 35 || G.itchT > 0 || G.idleFuss) name = 'b_fuss'
  else if (S < 60 || amp() > OK_HI) name = 'b_light'
  setPaper(baby, name, 0.36)
  baby.position.set(0, 0, 0)
  if (name === 'b_fuss' || name === 'b_wail') baby.position.x = (Math.random() - 0.5) * (name === 'b_wail' ? 0.02 : 0.006)
  // 鼻ちょうちん: 眠りが深いほど大きい。寝息でふくらむ。38を切ったら割れる
  const nose = NOSE[name]
  if (G.mode === 'play' && !G.over) {
    if (G.bubbleOn && S < 38) { G.bubbleOn = false; G.popAt = G.clock; sfx('pop', { vol: 0.5 }) }
    else if (!G.bubbleOn && S > 46) G.bubbleOn = true
  } else G.bubbleOn = G.mode !== 'play' || !G.over
  G.popT = G.popAt != null ? Math.max(0, 0.25 - (G.clock - G.popAt)) : 0
  const on = G.bubbleOn && nose && G.over !== 'cry' && G.over !== 'win'
  noseBubble.visible = on || G.popT > 0
  if (noseBubble.visible) {
    const img = TEX[name] && TEX[name].image, asp = img && img.width ? img.width / img.height : 1.1, w = 0.36 * asp, n = nose || NOSE.b_deep
    const base = G.popT > 0 ? 0.05 * (1 + (0.25 - G.popT) * 6) : 0.016 + 0.048 * clamp((S - 38) / 62, 0, 1)
    const breath = G.popT > 0 ? 1 : 1 + 0.28 * Math.sin(G.clock * Math.PI * 2 / 2.6)
    const r = base * breath
    noseBubble.scale.set(r, r, r * 0.8); noseBubble.position.set((n[0] - 0.5) * w + r * 1.15, n[1] * 0.36 + r * 0.5, 0.03)
    bubbleMat.opacity = G.popT > 0 ? G.popT * 2 : 0.78
  }
}
function swingLook() {
  swing.rotation.z = G.th * MAXANG
  // 押せる瞬間だけ縁がほんのり光る。右の端だけ（2026-11-10 本人「両方光るとわかりづらい」）。右だけ押すと振れ幅がちょうど良い所に落ち着く
  const on = G.mode === 'play' && !G.over && amp() >= 0.15 && inWindow() && G.th > 0
  rimMat.emissiveIntensity = lerp(rimMat.emissiveIntensity, on ? 0.55 : 0, 0.35)
}

// ============================================================ 遊びの開始・終わり
function firstTouch() {
  Snd.init()
  if (!Snd.loops.amb && !SIM) { Snd.loop('amb', S_('amb_birds'), 0.12); Snd.loop('tick', S_('amb_tick'), 0.1); Snd.loop('bgm', S_('bgm_box'), 0.22) }
}
let resultShown = false
function startPlay(learn = false) {
  const seed = params.has('seed') ? +params.get('seed') : (Date.now() % 100000) + G.playNo * 7
  G.texts = { bubble: null, hint: null }; resultShown = false; window.__lastResult = null
  if (!SIM) Snd.loop('mosq', null, 0, 0.1)   // 前の回の羽音を残さない
  newGame(seed, learn); G.mode = 'play'
  $('gekiga').hidden = true; $('gekiga').classList.remove('out'); $('gekigaLine').classList.remove('on')
  $('cutin').classList.remove('on', 'hold')
  if (window.TM) TM.start()
  show('vPlay')
  if (!Snd.loops.bgm && !SIM && Snd.ctx) Snd.loop('bgm', S_('bgm_box'), 0.22)
}
function begin() {
  firstTouch(); sfx('click', { vol: 0.6 }); G.playNo++
  startPlay(!store.get(TUT_KEY) && !params.has('notut'))
}
// 終わりの演出: 大泣き、泣き止んで渋い顔で銃を構える、一言、暗転
function stepEnd() {
  if (!G.over || G.mode !== 'play') return
  const t = G.endT
  if (G.over === 'cry') {
    if (t > 0.5 && !G.wail2) { G.wail2 = true; sfx('wail', { vol: 1 }) }
    if (t > 1.5 && !G.gek) {
      G.gek = true
      if (!SIM) { Snd.duck(0.0, 3.5); $('cutin').classList.remove('on', 'hold'); showGekiga('g_aim', false) }
    }
    if (t > 1.75 && !G.cock) { G.cock = true; sfx('cock', { vol: 0.9 }) }
    if (t > 2.15 && !G.lineOn) { G.lineOn = true; if (!SIM) { $('gekigaLine').classList.add('on'); sfx('j_gekiga', { vol: 0.6 }) } }
    if (t > 4.3 && !G.blk) { G.blk = true; if (!SIM) $('gekiga').classList.add('out') }
    if (t > 5.3 && !resultShown) { resultShown = true; showResult() }
  } else {
    // ご褒美: 起きた赤ちゃんが、劇画の顔でミルク瓶をグラスのように揺らす
    if (t > 1.8 && !G.gek) { G.gek = true; if (!SIM) { showGekiga('g_milk', true); sfx('j_gekiga', { vol: 0.5 }) } }
    if (t > 2.1 && !G.lineOn) { G.lineOn = true; if (!SIM) $('gekigaLine').classList.add('on') }
    if (t > 5.0 && !resultShown) { resultShown = true; showResult() }
  }
}
function showGekiga(img, win) {
  const g = $('gekiga'); $('gekigaImg').src = 'img/' + img + '.webp'
  $('gekigaLine').textContent = G.line.length > 9 ? G.line.replace(/([。、.,])(?=.)/, '$1\n') : G.line
  $('gekigaLine').classList.remove('on'); g.classList.remove('out'); g.classList.toggle('win', win); g.hidden = false
}
async function showResult() {
  const r = result()
  G.mode = 'result'; show('vResult'); fitCard()   // 札の大きさを先に決める（描く前に原寸で出て縮むとガタつく）
  if (window.TM) TM.end(r.points, !r.ko)
  await drawCard(r)
  fitCard()
  $('gekiga').hidden = true
  const text = r.ko
    ? K3(`${clockStr(r.sec)}、赤ちゃんを起こした。「${r.line}」 #寝かしつけ防衛戦`, `Woke the baby at ${clockStr(r.sec)}. "${r.line}" #NapDefense`, `${clockStr(r.sec)}, 아기를 깨웠다. “${r.line}” #재우기방어전`)
    : K3(`15時まで寝かせきった。眠りの深さ${r.points}点「${r.title}」 #寝かしつけ防衛戦`, `Kept the baby asleep till 3 PM. Sleep score ${r.points}. "${r.title}" #NapDefense`, `오후 3시까지 재웠다. 잠의 깊이 ${r.points}점 “${r.title}” #재우기방어전`)
  $('bPost').href = 'https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://tom3games.com/play/baby-nap-guard/')
  window.__lastResult = r
}
const clockStr = sec => { const m = 13 * 60 + Math.round(sec); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') }
function fitCard() {
  const box = $('cardBox'), c = $('card'), bw = box.clientWidth, bh = box.clientHeight
  const s = Math.min(bw / 720, bh / 1000); c.style.width = Math.floor(720 * s) + 'px'; c.style.height = Math.floor(1000 * s) + 'px'
}
addEventListener('resize', () => { if (!$('vResult').hidden) fitCard() })
if (window.ResizeObserver) new ResizeObserver(() => { if (!$('vResult').hidden) fitCard() }).observe($('cardBox'))
function loadImg(src) { return new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src }) }
// 結果: 育児日記の1ページ（眠りの線・邪魔者の印・写真・ひとこと）
async function drawCard(r) {
  const c = $('card'), x = c.getContext('2d'), W = 720, H = 1000
  try { await Promise.all([document.fonts.load('40px "Klee One"'), document.fonts.load('800 40px "Shippori Mincho B1"'), ...(lang === 'ko' ? [document.fonts.load('40px "Gaegu"', '가'), document.fonts.load('800 40px "Nanum Myeongjo"', '가')] : [])]) } catch (e) {}
  const pen = lang === 'ko' ? '"Gaegu", "Gothic A1", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' : '"Klee One", "Hiragino Maru Gothic ProN", sans-serif', min = lang === 'ko' ? '"Nanum Myeongjo", "AppleMyungjo", serif' : '"Shippori Mincho B1", "Hiragino Mincho ProN", serif'
  x.fillStyle = '#fffdf6'; x.fillRect(0, 0, W, H)
  x.strokeStyle = 'rgba(63,108,156,.18)'; x.lineWidth = 1.5; for (let y = 120; y < H; y += 40) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke() }
  x.strokeStyle = 'rgba(217,96,126,.45)'; x.lineWidth = 2; x.beginPath(); x.moveTo(56, 0); x.lineTo(56, H); x.stroke()
  const d = new Date()
  x.fillStyle = '#2b2620'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'
  x.font = `600 40px ${pen}`; x.fillText(K3('育児日記', 'Baby log', '육아 일기'), 76, 70)
  x.font = `600 26px ${pen}`; x.fillText(K3(`${d.getMonth() + 1}月${d.getDate()}日　お昼寝 `, `${d.getMonth() + 1}/${d.getDate()}  nap `, `${d.getMonth() + 1}월 ${d.getDate()}일  낮잠 `) + '13:00 - ' + clockStr(r.ko ? r.sec : DUR), 250, 68)
  // 眠りの線（13:00〜15:00）
  const gx = 90, gw = 580, gy = 150, gh = 150
  x.strokeStyle = 'rgba(43,38,32,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(gx, gy + gh); x.lineTo(gx + gw, gy + gh); x.stroke()
  x.font = `600 20px ${pen}`; x.fillStyle = '#5a4c3a'; x.textAlign = 'center'
  for (const [k, s] of [[0, '13:00'], [0.5, '14:00'], [1, '15:00']]) { x.fillText(s, gx + gw * k, gy + gh + 28); x.beginPath(); x.moveTo(gx + gw * k, gy + gh - 6); x.lineTo(gx + gw * k, gy + gh + 4); x.stroke() }
  x.textAlign = 'left'; x.fillText(K3('ぐっすり', 'deep', '푹'), gx - 4, gy - 8)
  const hs = G.hist.length ? G.hist : [72]
  x.strokeStyle = '#3f6c9c'; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath()
  hs.forEach((v, i) => { const px = gx + gw * (i / DUR), py = gy + gh - gh * v / 100; i ? x.lineTo(px, py) : x.moveTo(px, py) })
  const endX = gx + gw * Math.min(1, r.sec / DUR); x.lineTo(endX, gy + gh - gh * (r.ko ? 0 : hs[hs.length - 1]) / 100); x.stroke()
  // 邪魔者の印（止めた=丸、止めきれず=三角、鳴りきった=×）
  for (const [t, kind, res] of G.log) {
    const px = gx + gw * (t / DUR), py = gy + gh + 44
    x.strokeStyle = res === 't' ? '#b0402c' : '#3f6c9c'; x.lineWidth = 3; x.beginPath()
    if (res === 'p') x.arc(px, py, 7, 0, 7); else if (res === 's') { x.moveTo(px, py - 8); x.lineTo(px + 8, py + 6); x.lineTo(px - 8, py + 6); x.closePath() } else { x.moveTo(px - 7, py - 7); x.lineTo(px + 7, py + 7); x.moveTo(px + 7, py - 7); x.lineTo(px - 7, py + 7) }
    x.stroke()
  }
  if (r.ko) { x.fillStyle = '#b0402c'; x.font = `600 28px ${pen}`; x.textAlign = 'center'; x.textAlign = 'right'; x.fillText(K3('ギャン泣き', 'WAAAH', '엉엉'), gx + gw, gy - 8) }
  // 写真（マスキングテープ留め）
  const ph = await loadImg('img/' + (r.ko ? 'g_aim' : 'g_milk') + '.webp')
  const px0 = r.ko ? 150 : 200, py0 = 384, pw = r.ko ? 420 : 320, phh = r.ko ? 430 : 300
  x.save(); x.translate(px0 + pw / 2, py0 + phh / 2); x.rotate(r.ko ? -0.025 : 0.03)
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(-pw / 2 + 6, -phh / 2 + 8, pw, phh)
  x.fillStyle = r.ko ? '#e9e2d2' : '#fff'; x.fillRect(-pw / 2, -phh / 2, pw, phh)
  if (r.ko) { x.save(); x.beginPath(); x.rect(-pw / 2 + 12, -phh / 2 + 12, pw - 24, phh - 24); x.clip(); x.fillStyle = '#111'; for (let a = 0; a < Math.PI * 2; a += 0.07) { x.beginPath(); x.moveTo(0, -20); x.lineTo(Math.cos(a) * 600, Math.sin(a) * 600 - 20); x.lineTo(Math.cos(a + 0.02) * 600, Math.sin(a + 0.02) * 600 - 20); x.fill() } x.restore() }
  else { x.fillStyle = '#f3e7cf'; x.fillRect(-pw / 2 + 12, -phh / 2 + 12, pw - 24, phh - 24) }
  if (ph) { const h = phh - 30, w = Math.min(pw - 24, ph.width / ph.height * h); x.drawImage(ph, -w / 2, -phh / 2 + 16, w, w / (ph.width / ph.height)) }
  x.fillStyle = 'rgba(233,165,182,.75)'; x.fillRect(-60, -phh / 2 - 14, 120, 30)
  x.restore()
  // 付箋: 倒した蚊（蚊が来た回だけ）
  if (r.mq && r.mq.seen) {
    const en = lang === 'en', k = r.mq.kills, b = r.mq.bites
    const joke = b >= 2 ? K3('ぷっくり祭り', 'itchy all over', '볼록볼록 축제') : b ? K3(`刺され ${b}`, `bitten ${b}`, `물림 ${b}`) : r.mq.near >= 2 ? K3('拍手が大きい', 'loud hands', '박수가 크다') : k >= 3 ? K3('蚊の天敵', 'mosquito hunter', '모기의 천적') : k ? K3('刺されず', 'no bites', '안 물림') : ''
    x.save(); x.translate(646, 470); x.rotate(0.06)
    x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(-54, -60, 112, 128); x.fillStyle = '#fff3a8'; x.fillRect(-58, -66, 112, 128)
    x.fillStyle = '#2b2620'; x.textAlign = 'center'; x.font = `600 ${en ? 17 : 21}px ${pen}`; x.fillText(K3('倒した蚊', 'Mosquitoes', '잡은 모기'), -2, -34)
    x.font = `600 40px ${pen}`; x.fillText(en ? '× ' + k : k + K3('匹', '', '마리'), -2, 12)
    if (joke) { x.font = `600 ${en ? 15 : 18}px ${pen}`; x.fillStyle = b ? '#b0402c' : '#5a4c3a'; let fs = en ? 15 : 18; while (x.measureText(joke).width > 100 && fs > 11) { fs--; x.font = `600 ${fs}px ${pen}` } x.fillText(joke, -2, 46) }
    x.restore()
  }
  // ひとこと（銃のときは劇画の字）
  x.textAlign = 'center'
  if (r.ko) {
    x.font = `800 40px ${min}`; let fs = 40; while (x.measureText(r.line).width > 600 && fs > 26) { fs -= 2; x.font = `800 ${fs}px ${min}` }
    x.fillStyle = '#111'; x.fillText(r.line, W / 2, 846)
  } else {
    x.font = `600 34px ${pen}`; x.fillStyle = '#2b2620'; x.fillText(r.line || K3('15時まで、ぐっすり。', 'Slept until 3 PM.', '오후 3시까지, 푹 잤다.'), W / 2, 712)
  }
  // 称号と点
  x.font = `600 ${r.ko ? 32 : 46}px ${pen}`; x.fillStyle = r.ko ? '#5a4c3a' : '#b03c5a'
  x.fillText(r.title, W / 2, r.ko ? 900 : 790)
  if (!r.ko) { x.font = `600 30px ${pen}`; x.fillStyle = '#2b2620'; x.fillText(K3('眠りの深さ ', 'Sleep score ', '잠의 깊이 ') + r.points, W / 2, 846) }
  const line = K3(`鳴る前に止めた ${r.prevented}　鳴ってから ${r.stopped}　鳴りきった ${r.through}　ガタッ ${r.jolts}`, `Stopped early ${r.prevented} / Stopped late ${r.stopped} / Let through ${r.through} / Jolts ${r.jolts}`, `울기 전에 막음 ${r.prevented} / 울고 나서 ${r.stopped} / 끝까지 울림 ${r.through} / 덜컹 ${r.jolts}`)
  x.font = `600 25px ${pen}`; x.fillStyle = '#5a4c3a'; let ls = 25; while (x.measureText(line).width > 640 && ls > 14) { ls--; x.font = `600 ${ls}px ${pen}` } x.fillText(line, W / 2, 950)
  x.font = `600 22px ${pen}`; x.fillStyle = 'rgba(60,50,40,.6)'; x.textAlign = 'right'; x.fillText(K3('寝かしつけ防衛戦', 'Nap Defense', '재우기 방어전'), W - 20, 985)
}

// ============================================================ ボタン
function applyLang() {
  document.documentElement.lang = lang
  $('t1').textContent = T('title1'); $('t2').textContent = T('title2'); $('tSub').textContent = T('sub')
  $('bStart').textContent = T('start'); $('bHow').setAttribute('aria-label', T('how')); if (window.__lm) window.__lm.refresh()
  $('howH').textContent = T('how'); $('howWarn').textContent = L(BN.HOWTO.warn); $('howMosq').textContent = L(BN.HOWTO.mosq); $('bHowClose').textContent = T('close'); $('lPrivacy').textContent = T('privacy')
  $('howCredit').textContent = lang === 'ko' ? '소리: Jhang Y & Oller D(CC BY 4.0), Andreas Richter(CC BY 3.0), Gravity Sound(CC BY 4.0) 외 CC0·퍼블릭 도메인 녹음' : lang === 'en' ? 'Sounds: Jhang Y & Oller D (CC BY 4.0), Andreas Richter (CC BY 3.0), Gravity Sound (CC BY 4.0), Kenney, Commons and OpenGameArt contributors (CC0/PD)' : '音: Jhang Y・Oller D（CC BY 4.0）、Andreas Richter（CC BY 3.0）、Gravity Sound（CC BY 4.0）ほか CC0 と パブリックドメインの録音'
  const ruleImg = ['img/b_deep.webp', 'img/d_alert.webp', 'img/b_fuss.webp']
  $('howRules').innerHTML = ''
  BN.HOWTO.rules.forEach(([a, b], i) => {
    const li = document.createElement('li')
    const pic = Object.assign(document.createElement('img'), { src: ruleImg[i], alt: '' })
    const t = document.createElement('div'); t.innerHTML = '<b></b><span></span>'; t.querySelector('b').textContent = L(a); t.querySelector('span').textContent = L(b)
    li.append(pic, t); $('howRules').append(li)
  })
  $('bAgain').textContent = T('again'); $('bPost').setAttribute('aria-label', T('post'));
}
$('bStart').onclick = begin
$('bAgain').onclick = begin
$('bHow').onclick = () => { firstTouch(); show('vHow') }
$('bHowClose').onclick = () => show('vTitle')
window.__lm = LangMenu($('bLang'), { langs: LANGS, get: () => lang, set: l => { lang = l; store.set('bn_lang', lang); applyLang() } })
$('bMute').onclick = () => { muted = !muted; store.set('bn_mute', muted ? '1' : '0'); Snd.setMute(muted); $('bMute').classList.toggle('off', muted) }
$('bMute').classList.toggle('off', muted)
$('bPost').onclick = () => { if (window.TM) TM.share('x') }

// ============================================================ ループ
const STEP = 1 / 60
let last = performance.now(), acc = 0
function logic(dt) {
  G.clock += dt
  if (G.mode === 'play') {
    if (G.bot && !SIM && !G.over) G.bot(api, G.botSt || (G.botSt = { r: mulberry(5) }), dt)
    stepGame(dt); stepEnd()
  } else if (G.mode === 'title' || G.mode === 'boot') {
    // タイトルの裏でも、かごはゆっくり揺れている
    G.th = Math.sin(G.clock * W0) * 0.45; G.v = 0
  }
}
// dbg.step を1回の evaluate で何百回も呼ぶと、WebGL の描画が溜まって共有の GPU プロセスが詰まり、
// 同じブラウザで次のページが開かなくなる（verify が「文字は2つまで」の後で止まっていた原因）。
// dbg から呼んだ描画は、同じコマの中では2回目から WebGL を飛ばして DOM と行列だけ更新する
let glFrame = 0, glDone = -1
function render(dtR, fromDbg) {
  const vdt = fx.update(dtR)
  swingLook(); babyLook(vdt); castLook()
  for (const m of PAPERS) { if (!m.visible || !m.userData.face) continue; m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z) }
  babyPivot.rotation.x = -0.62
  camera.position.copy(CAM.p); camera.lookAt(CAM.t)
  look.update(); fx.applyCamera()
  if (fromDbg && glDone === glFrame) { scene.updateMatrixWorld(); camera.updateMatrixWorld() }
  else { renderer.render(scene, camera); glDone = glFrame }
  if (G.mode === 'play') { cradleDom(); textsDom(); clockDom(); marksDom(); mosqDom(); handDom(dtR); fingerDom() }
  else { for (const k of ['bubble', 'hint']) $(k).hidden = true; $('marks').innerHTML = ''; mosqDom(); fingerDom(); handDom(dtR) }
}
function loop(now) {
  requestAnimationFrame(loop); glFrame++
  let dt = (now - last) / 1000; last = now
  if (dt > 0.25) dt = 0.25
  if (!G.paused) { acc += dt * (G.speed || 1); let n = 0; while (acc >= STEP && n < 240) { logic(STEP); acc -= STEP; n++ } }
  render(G.paused ? 0 : dt)
}

// ============================================================ 検証用の窓口と bot
const api = {
  get state() { return { mode: G.mode, t: G.t, S: G.S, th: G.th, v: G.v, amp: amp(), win: inWindow(), busy: G.busy, over: G.over, noises: (G.noises || []).map(n => ({ kind: n.kind, src: n.src, st: n.st, t: n.t, warn: n.warn, at: n.at })), good: G.good, jolts: G.jolts, prevented: G.prevented, stopped: G.stopped, through: G.through, learn: G.learn && { ...G.learn }, eyeT: G.eyeT, bubble: G.bubbleOn, face: baby.userData.tex, mosq: G.mq ? (() => { const m = G.mq, q = toScreen(m.p); return { st: m.st, t: m.t, T: m.T, x: q.x, y: q.y, d: m.d, near: m.near, born: m.born } })() : null, mq: { seen: G.mqSeen, kills: G.mqKills, bites: G.mqBites, near: G.mqNear }, mqNext: G.mqNext } },
  push, tapSrc, tapAt, result, srcXY, SRC: Object.keys(SRC), mqHitR, headXY: () => toScreen(headW(new THREE.Vector3())),
  cradleXY() { const r = cradleRect(); return { x: (r.x0 + r.x1) / 2, y: (r.y0 + Math.min(r.y1, r.y0 + 200)) / 2 + 20 } },
  texts: () => Object.values(G.texts).filter(Boolean).map(v => v.text),
  events: () => G.events.slice(),
  sim(botName, seed, o = {}) {
    SIM = true; const keepMode = G.mode
    newGame(seed); G.mode = 'play'
    const bot = BOTS[botName], st = { r: mulberry(seed * 13 + 3), ...o }
    let n = 0
    const trace = []
    while (!G.over && n < 60 * 200) { bot(api, st, STEP); stepGame(STEP); n++; if (o.trace && n % 30 === 0) trace.push([Math.round(G.t * 10) / 10, Math.round(G.S), Math.round(amp() * 100) / 100, G.noises.map(x => x.kind + ':' + x.st).join(',')]) }
    const r = result(); r.events = o.events ? G.events.slice() : undefined; if (o.trace) r.trace = trace; r.mtaps = st.mtaps || 0; r.mhits = st.mhits || 0
    SIM = false; G.mode = keepMode === 'play' ? 'title' : keepMode; G.over = null
    return r
  },
  dbg: {
    pause(v = true) { G.paused = v; if (!v) last = performance.now() },
    step(n = 1) { for (let i = 0; i < n; i++) logic(STEP); render(0, true) },
    tick(n = 1) { for (let i = 0; i < n; i++) logic(STEP) },
    speed(k) { G.speed = k },
    render() { render(0, true) },
    G, newGame, startPlay, showResult, spawn, finish, cutin, mqSpawn, MQ,
    set(o) { Object.assign(G, o) },
    camera, scene, CAM, say, sayAt,
  },
}
window.bn = api
// bot: 人間の速さで動く（気配に気づくまで react 秒・押す判断は amp を見て）
const BOTS = {
  idle() {},
  // 揺らすだけ: 端に来たら押す（揺れが小さい時だけ）。邪魔者は見ない
  rock(api, st) { const s = api.state; if (s.win && s.amp < (st.hi ?? 0.55) && s.amp >= 0) api.push() },
  // 排除だけ: 気配に気づいたら止める。揺らさない
  clear(api, st, dt) { const s = api.state; st.seen = st.seen || {}; for (const n of s.noises) if (n.st === 'warn' || n.st === 'on') { const k = n.kind + n.at; st.seen[k] = (st.seen[k] || 0) + dt; if (st.seen[k] >= (st.react ?? 0.6)) { { const r = api.tapSrc(n.src); if (r !== 'busy' && r !== 'hit') st.seen[k] = -99 } } } },
  // 連打: かごも的もでたらめに叩く
  spam(api, st) { if (st.r() < 0.06) api.push(); if (st.r() < 0.02) api.tapSrc(api.SRC[Math.floor(st.r() * api.SRC.length)]) },
  // 上手い / 普通: 揺らしながら、気配を見て止める。止めるのは揺れの真ん中（押せない時間）を選ぶ
  good(api, st, dt) {
    const s = api.state; st.seen = st.seen || {}; st.cool = (st.cool || 0) - dt
    const react = st.react ?? 0.6, lo = st.lo ?? 0.5
    // 蚊: 気づいたら、顔から離れているうちに叩く。顔に近い間は待ち、止まったら刺される前に叩く（人の指は少し遅れて少しずれる）
    const m = s.mosq
    if (m && (m.st === 'fly' || m.st === 'land')) {
      st.mh = st.mh || []; st.mh.push([s.t, m.x, m.y]); while (st.mh.length > 2 && st.mh[0][0] < s.t - 0.6) st.mh.shift()
      st.mseen = st.mid === m.born ? st.mseen + dt : 0; st.mid = m.born
      const go = st.mseen >= (st.mreact ?? react) && st.cool <= 0 && s.busy <= 0 && (!m.near || m.st === 'land' || (st.reckless && st.r() < st.reckless * dt))
      if (go) {
        const lag = st.lag ?? 0.15, aim = st.aim ?? 12, h = st.mh.find(h => h[0] >= s.t - lag) || st.mh[0]
        const g = () => { const u = Math.max(1e-9, st.r()), v = st.r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
        const r = api.tapAt(h[1] + g() * aim, h[2] + g() * aim); st.mtaps = (st.mtaps || 0) + 1; if (r === 'kill' || r === 'near') st.mhits = (st.mhits || 0) + 1
        st.cool = st.gap ?? 0.3; return
      }
    }
    let want = null
    for (const n of s.noises) if (n.st === 'warn' || n.st === 'on') { const k = n.kind + n.at; st.seen[k] = (st.seen[k] || 0) + dt; if (st.seen[k] >= react && (!want || n.st === 'on')) want = n }
    if (want && (!s.win || want.st === 'on' || want.t > want.warn - 0.8 || s.amp > lo) && st.cool <= 0) { const r = api.tapSrc(want.src); if (r !== 'busy') { if (r !== 'hit') st.seen[want.kind + want.at] = -99; st.cool = st.gap ?? 0.3 } return }
    if (s.win && s.amp < lo && st.cool <= 0) {
      if (st.miss && st.r() < st.miss) { st.cool = 0.5; return }   // 普通の人は時々押しそびれる
      api.push(); st.cool = st.gap ?? 0.3
    }
    if (st.sloppy && st.r() < st.sloppy * dt) api.push()   // 普通の人は時々途中で押す
  },
}
BOTS.slow = (api, st, dt) => { st.react = st.react ?? 2.0; st.lag = st.lag ?? 0.3; st.aim = st.aim ?? 20; BOTS.normal(api, st, dt) }
BOTS.normal = (api, st, dt) => { st.react = st.react ?? 1.6; st.lag = st.lag ?? 0.22; st.aim = st.aim ?? 16; st.reckless = st.reckless ?? 0.15; st.lo = st.lo ?? 0.45; st.miss = st.miss ?? 0.35; st.sloppy = st.sloppy ?? 0.25; st.gap = st.gap ?? 0.45; BOTS.good(api, st, dt) }

// ============================================================ 起動
applyLang()
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => applyLang())
const PRE = ['b_deep', 'p_nap', 'd_sleep', 'cuckoo']
const LATER = ['k_cym', 'k_taiko', 'k_caught', 'p_vac', 'p_off', 'p_stretch', 'g_milk', 'b_light', 'b_fuss', 'b_wail', 'b_eye', 'b_wake', 'p_sneeze', 'p_pinch', 'd_alert', 'd_bark', 'd_chew', 'k_horn', 'k_shh', 'car', 'imo', 'c_wail', 'g_aim']
let readyDone = false
// 顔の位置を、かごの中の寝顔の絵から取る（絵の縦横比で変わるので、絵が届いてから1回）
function calibHead() {
  const th = swing.rotation.z; swing.rotation.z = 0; babyPivot.rotation.x = -0.62; setPaper(baby, 'b_deep', 0.36); scene.updateMatrixWorld(true)
  const p = baby.localToWorld(new THREE.Vector3(-0.1, 0.62, 0)); swing.worldToLocal(p)
  HEAD_L.x = p.x; HEAD_L.y = p.y; HEAD_L.z = p.z; swing.rotation.z = th; scene.updateMatrixWorld(true)
}
function ready() {
  if (readyDone) return; readyDone = true
  calibHead()
  for (const n of LATER) tex(n)
  for (const n of ['c_wail', 'g_aim', 'g_milk']) { const i = new Image(); i.src = 'img/' + n + '.webp' }
  window.__bootDone = true; $('boot').classList.add('gone')
  G.mode = 'title'; show('vTitle')
  window.__bnReady = true
  // 確認用: ?bot=normal で人の速さの bot が実時間で遊ぶ（iOS シミュレーターはタップを送れないため。触らないので音は鳴らない）
  if (params.has('bot') && BOTS[params.get('bot')]) { G.playNo++; startPlay(false); G.bot = BOTS[params.get('bot')]; G.botSt = null; if (params.has('t0')) G.t = +params.get('t0') }
}
let pending = PRE.length
for (const n of PRE) { const t = tex(n); const chk = () => { if (t.image && t.image.complete !== false && t.image.width) { if (window.__bootStep) __bootStep(); if (--pending <= 0) ready() } else setTimeout(chk, 50) }; chk() }
setTimeout(ready, 9000)
requestAnimationFrame(t => { last = t; loop(t) })
