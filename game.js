const WINDS = ["東", "南", "西", "北"];
const CHARS = [
  { id: "kuroe", name: "🕵️ クロエ", skill: "🌑 伏せ牌", desc: "捨て牌を裏向きにし、誰からも鳴き・ロンを封じる" },
  { id: "akane", name: "🔥 アカネ", skill: "🔥 赤ドラ錬成", desc: "手牌の最大3枚を赤ドラ（+1翻）に変化させる" },
  { id: "shiori", name: "👁️ シオリ", skill: "👁️ 千里眼", desc: "次の手番まで他家全員の手牌をすべて透視する" },
  { id: "gou", name: "⚡ ゴウ", skill: "⚡ 剛腕ツモ", desc: "山牌から手牌と相性の良い有効牌を引き寄せる" }
];

let seatCfg = [
  { type: "人間", charIdx: 0 }, { type: "CPU", charIdx: 1 },
  { type: "CPU", charIdx: 2 }, { type: "CPU", charIdx: 3 }
];

let players = [], wall = [], doraInd = null, dealerOffset = 0;
let roundIdx = 0, honba = 0, kyotaku = 0, turn = 0;
let faceDownMode = false, pending = null, gameOver = false, winCache = null;

// --- 効果音（Web Audio API 合成音） ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
  try {
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === "discard") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.08);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now); osc.stop(now + 0.08);
    } else if (type === "call") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now); osc.stop(now + 0.25);
    } else if (type === "skill") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.35);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
      osc.start(now); osc.stop(now + 0.35);
    } else if (type === "win") {
      osc.type = "square";
      [523, 659, 784, 1046].forEach((freq, idx) => {
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      });
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      osc.start(now); osc.stop(now + 0.45);
    }
  } catch (e) {}
}

// --- カットイン演出 ---
function showCutin(text) {
  const el = document.getElementById("cutin");
  el.innerText = text;
  el.style.display = "block";
  setTimeout(() => { el.style.display = "none"; }, 1100);
}

// --- 本格麻雀牌 SVGイラスト生成 ---
function getTileSVG(id, isRed) {
  const kanjiNums = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const honors = ["東", "南", "西", "北", "白", "發", "中"];
  const redCol = "#d63031", blueCol = "#1b4f72", greenCol = "#1e8449";

  // 萬子 (0-8)
  if (id < 9) {
    let nCol = isRed ? redCol : blueCol;
    return `<svg viewBox="0 0 60 80">
      <text x="30" y="34" text-anchor="middle" font-size="30" font-weight="900" fill="${nCol}" font-family="serif">${kanjiNums[id]}</text>
      <text x="30" y="68" text-anchor="middle" font-size="28" font-weight="900" fill="${redCol}" font-family="serif">萬</text>
    </svg>`;
  }
  // 筒子 (9-17)
  if (id < 18) {
    let n = (id - 9) + 1;
    let c = isRed ? redCol : blueCol;
    const pts = {
      1: [[30,40,18,redCol]],
      2: [[30,24,11,c],[30,56,11,greenCol]],
      3: [[18,20,9,c],[30,40,9,redCol],[42,60,9,greenCol]],
      4: [[20,24,10,c],[40,24,10,greenCol],[20,56,10,greenCol],[40,56,10,c]],
      5: [[18,22,8,c],[42,22,8,greenCol],[30,40,9,redCol],[18,58,8,greenCol],[42,58,8,c]],
      6: [[20,20,8,greenCol],[40,20,8,greenCol],[20,40,8,redCol],[40,40,8,redCol],[20,60,8,redCol],[40,60,8,redCol]],
      7: [[16,18,6,greenCol],[30,22,6,greenCol],[44,26,6,greenCol],[20,45,7,redCol],[40,45,7,redCol],[20,63,7,redCol],[40,63,7,redCol]],
      8: [[20,16,6,c],[40,16,6,c],[20,32,6,c],[40,32,6,c],[20,48,6,c],[40,48,6,c],[20,64,6,c],[40,64,6,c]],
      9: [[16,18,6,c],[30,18,6,c],[44,18,6,c],[16,40,6,redCol],[30,40,6,redCol],[44,40,6,redCol],[16,62,6,greenCol],[30,62,6,greenCol],[44,62,6,greenCol]]
    };
    let circles = pts[n].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}" fill="${p[3]}" stroke="#fff" stroke-width="1"/><circle cx="${p[0]}" cy="${p[1]}" r="${p[2]*0.35}" fill="#fff"/>`).join("");
    return `<svg viewBox="0 0 60 80">${circles}</svg>`;
  }
  // 索子 (18-26)
  if (id < 27) {
    let n = (id - 18) + 1;
    let c = isRed ? redCol : greenCol;
    if (n === 1) {
      return `<svg viewBox="0 0 60 80"><circle cx="30" cy="42" r="18" fill="${c}"/><circle cx="30" cy="42" r="10" fill="#f1c40f"/><text x="30" y="48" text-anchor="middle" font-size="18" font-weight="bold" fill="${redCol}">鳥</text></svg>`;
    }
    const cols = n <= 3 ? [30] :;
    let bars = "";
    for (let i = 0; i < n; i++) {
      let x = n <= 3 ? 30 : (i % 2 === 0 ? 20 : 40);
      let row = n <= 3 ? i : Math.floor(i / 2);
      let rows = n <= 3 ? n : Math.ceil(n / 2);
      let h = 54 / rows - 4;
      let y = 12 + row * (54 / rows);
      let col = (n === 8 && i === 3) || (n === 9 && i % 2 === 1) ? redCol : c;
      bars += `<rect x="${x-5}" y="${y}" width="10" height="${h}" rx="3" fill="${col}"/>`;
    }
    return `<svg viewBox="0 0 60 80">${bars}</svg>`;
  }
  // 字牌 (27-33)
  let hIdx = id - 27;
  if (hIdx === 4) {
    return `<svg viewBox="0 0 60 80"><rect x="10" y="10" width="40" height="60" rx="4" fill="none" stroke="${blueCol}" stroke-width="4"/></svg>`;
  }
  let hCol = hIdx === 5 ? greenCol : hIdx === 6 ? redCol : "#111";
  return `<svg viewBox="0 0 60 80"><text x="30" y="54" text-anchor="middle" font-size="44" font-weight="900" fill="${hCol}" font-family="serif">${honors[hIdx]}</text></svg>`;
}

function getTxt(id) {
  if (id < 9) return (id + 1) + "萬";
  if (id < 18) return (id - 8) + "筒";
  if (id < 27) return (id - 17) + "索";
  return ["東", "南", "西", "北", "白", "發", "中"][id - 27];
}

function getDora(i) {
  if (i < 9) return (i + 1) % 9;
  if (i < 18) return 9 + ((i - 8) % 9);
  if (i < 27) return 18 + ((i - 17) % 9);
  if (i < 31) return 27 + ((i - 26) % 4);
  return 31 + ((i - 30) % 3);
}

function renderLobby() {
  const pos = ["あなた（下）", "下家（右）", "対面（上）", "上家（左）"];
  document.getElementById("seats-config").innerHTML = seatCfg.map((c, i) => {
    let opts = CHARS.map((ch, ci) => `<option value="${ci}" ${c.charIdx === ci ? "selected" : ""}>${ch.name}</option>`).join("");
    let typeBtn = i === 0
      ? `<div style="padding:7px;background:#d4af37;color:#111;border-radius:6px;font-weight:bold;margin-top:8px;">人間（固定）</div>`
      : `<button onclick="chgType(${i})" style="background:#34495e;color:#fff;">${c.type}</button>`;
    return `<div class="seat-card"><strong>${pos[i]}</strong>${typeBtn}
      <select onchange="chgChar(${i},this.value)">${opts}</select>
      <div class="char-desc">【${CHARS[c.charIdx].skill}】<br>${CHARS[c.charIdx].desc}</div></div>`;
  }).join("");
}
function chgType(i) { seatCfg[i].type = seatCfg[i].type === "CPU" ? "人間" : "CPU"; renderLobby(); }
function chgChar(i, v) { seatCfg[i].charIdx = Number(v); renderLobby(); }
function logMsg(m) { const e = document.getElementById("log"); e.innerHTML = `<div>${m}</div>` + e.innerHTML; }
function startMatch() {
  document.getElementById("lobby").style.display = "none";
  document.getElementById("game").style.display = "block";
  roundIdx = 0; honba = 0; kyotaku = 0;
  dealerOffset = Math.floor(Math.random() * 4);
  players = seatCfg.map((c, i) => ({
    id: i, char: CHARS[c.charIdx], type: c.type,
    name: (i === 0 ? "あなた" : c.type + i) + "(" + CHARS[c.charIdx].name.split(" ")[1] + ")",
    score: 25000, hand: [], melds: [], discards: [], riichi: false, skillLeft: 1, clairvoyance: false
  }));
  startRound();
}
document.getElementById("btn-start").addEventListener("click", startMatch);

function makeWall() {
  let d = [];
  for (let id = 0; id < 34; id++) {
    for (let k = 0; k < 4; k++) d.push({ id: id, isRed: ((id === 4 || id === 13 || id === 22) && k === 0) });
  }
  return d.sort(() => Math.random() - 0.5);
}

function startRound() {
  gameOver = false; pending = null; winCache = null;
  document.getElementById("modal").style.display = "none";
  document.getElementById("wait-guide").style.display = "none";
  wall = makeWall(); doraInd = wall.pop();
  let curDealer = (dealerOffset + roundIdx) % 4;
  players.forEach((p, i) => {
    p.seatWind = (i - curDealer + 4) % 4;
    p.hand = []; p.melds = []; p.discards = []; p.riichi = false; p.skillLeft = 1; p.clairvoyance = false;
  });
  for (let k = 0; k < 13; k++) players.forEach(p => p.hand.push(wall.pop()));
  players.forEach(p => p.hand.sort((a, b) => a.id - b.id || (b.isRed - a.isRed)));
  turn = curDealer;
  logMsg(`=== 東${roundIdx + 1}局(${honba}本場) 親:${players[turn].name} ===`);
  drawTurn();
}

function canWin(h, m) {
  let c = Array(34).fill(0); h.forEach(t => c[t.id]++);
  if (m === 0 && c.filter(x => x === 2).length === 7) return true;
  for (let i = 0; i < 34; i++) if (c[i] >= 2) { c[i] -= 2; if (chkMeld(c, 4 - m)) return true; c[i] += 2; }
  return false;
}
function chkMeld(c, n) {
  if (n === 0) return true;
  let i = c.findIndex(x => x > 0); if (i === -1) return false;
  if (c[i] >= 3) { c[i] -= 3; if (chkMeld(c, n - 1)) return true; c[i] += 3; }
  if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
    c[i]--; c[i + 1]--; c[i + 2]--;
    if (chkMeld(c, n - 1)) return true;
    c[i]++; c[i + 1]++; c[i + 2]++;
  }
  return false;
}

function getWaits(handTiles, meldCount) {
  let waits = [];
  for (let id = 0; id < 34; id++) {
    if (canWin([...handTiles, { id }], meldCount)) {
      let rem = wall.filter(t => t.id === id).length;
      waits.push({ id, rem });
    }
  }
  return waits;
}

function evalHand(p, w, tsumo) {
  let all = [...p.hand, ...(tsumo ? [] : [w])]; p.melds.forEach(m => all.push(...m.tiles));
  let y = [], han = 0, men = (p.melds.length === 0);
  if (p.riichi) { y.push("リーチ(1翻)"); han++; }
  if (tsumo && men) { y.push("門前清自摸和(1翻)"); han++; }
  if (all.every(t => t.id < 27 && t.id % 9 >= 1 && t.id % 9 <= 7)) { y.push("断幺九(1翻)"); han++; }
  let c = Array(34).fill(0); all.forEach(t => c[t.id]++);
  if (c[31] >= 3) { y.push("白(1翻)"); han++; }
  if (c[32] >= 3) { y.push("發(1翻)"); han++; }
  if (c[33] >= 3) { y.push("中(1翻)"); han++; }
  if (c[27] >= 3) { y.push("場風:東(1翻)"); han++; }
  if (c[27 + p.seatWind] >= 3 && p.seatWind !== 0) { y.push("自風(1翻)"); han++; }
  let hc = Array(34).fill(0); [...p.hand, ...(tsumo ? [] : [w])].forEach(t => hc[t.id]++);
  if (men && hc.filter(x => x === 2).length === 7) { y.push("七対子(2翻)"); han += 2; }
  let s = new Set(all.filter(t => t.id < 27).map(t => Math.floor(t.id / 9))), hon = all.some(t => t.id >= 27);
  if (s.size === 1 && hon) { let h = men ? 3 : 2; y.push(`混一色(${h}翻)`); han += h; }
  else if (s.size === 1 && !hon) { let h = men ? 6 : 5; y.push(`清一色(${h}翻)`); han += h; }
  if (han === 0) return null;

  let dId = getDora(doraInd.id), dc = all.filter(t => t.id === dId).length, rc = all.filter(t => t.isRed).length;
  if (dc > 0) { y.push(`ドラ(${dc}翻)`); han += dc; }
  if (rc > 0) { y.push(`赤ドラ(${rc}翻)`); han += rc; }

  let b = han >= 13 ? 32000 : han >= 11 ? 24000 : han >= 8 ? 16000 : han >= 6 ? 12000 : han === 5 ? 8000 : han === 4 ? 7700 : han === 3 ? 3900 : han === 2 ? 2000 : 1000;
  let r = han >= 13 ? "役満" : han >= 11 ? "三倍満" : han >= 8 ? "倍満" : han >= 6 ? "跳満" : han === 5 ? "満貫" : `${han}翻`;
  if (p.seatWind === 0) b = Math.ceil((b * 1.5) / 100) * 100;
  b += honba * 300;
  return { yaku: y, han: han, points: b, rankName: r };
}

function drawTurn() {
  if (gameOver) return;
  if (wall.length === 0) { endDraw(); return; }
  faceDownMode = false; let p = players[turn]; p.clairvoyance = false;
  let d = wall.pop(); p.hand.push(d);
  winCache = canWin(p.hand, p.melds.length) ? evalHand(p, d, true) : null;
  let canR = (!p.riichi && p.melds.length === 0 && p.score >= 1000 && chkTenpai(p));
  render(winCache, canR);

  if (p.type === "CPU") setTimeout(() => {
    if (winCache) { doWin(turn, null, true, winCache); return; }
    if (canR) { p.riichi = true; p.score -= 1000; kyotaku++; p.riichiNext = true; playSound("call"); showCutin("リーチ！"); logMsg(`⚡ ${p.name} リーチ！`); }
    cpuAct(p);
  }, 550);
}

function chkTenpai(p) {
  for (let i = 0; i < p.hand.length; i++) {
    let t = p.hand.filter((_, x) => x !== i);
    if (getWaits(t, p.melds.length).length > 0) return true;
  }
  return false;
}

function useSkill(idx) {
  let p = players[idx]; if (p.skillLeft <= 0 || p.riichi) return;
  let cid = p.char.id;
  if (cid === "kuroe") { faceDownMode = !faceDownMode; render(); return; }
  p.skillLeft--;
  playSound("skill");
  showCutin(p.char.skill + "！");

  if (cid === "akane") {
    let c = p.hand.filter(t => !t.isRed).sort(() => Math.random() - 0.5);
    for (let k = 0; k < Math.min(3, c.length); k++) c[k].isRed = true;
    logMsg(`🔥【${p.name}】赤ドラ錬成発動！`);
  } else if (cid === "shiori") {
    p.clairvoyance = true; logMsg(`👁️【${p.name}】千里眼発動！全員の手牌を透視！`);
  } else if (cid === "gou") {
    let ids = new Set(p.hand.map(t => t.id));
    let wi = wall.findIndex(t => ids.has(t.id) || ids.has(t.id - 1) || ids.has(t.id + 1));
    if (wi !== -1) { let good = wall.splice(wi, 1)[0], old = p.hand.pop(); wall.unshift(old); p.hand.push(good); }
    logMsg(`⚡【${p.name}】剛腕ツモ発動！有効牌を引き寄せた！`);
  }
  render();
}

function cpuAct(p) {
  if (p.riichi) { discard(turn, p.hand.length - 1); return; }
  if (p.skillLeft > 0 && Math.random() < 0.2) {
    if (p.char.id === "kuroe") { p.skillLeft--; faceDownMode = true; playSound("skill"); showCutin("🌑 伏せ牌！"); logMsg(`🌑【${p.name}】伏せ牌発動！`); }
    else useSkill(turn);
  }
  let c = Array(34).fill(0); p.hand.forEach(t => c[t.id]++);
  let bi = 0, ms = -999;
  p.hand.forEach((t, i) => {
    let s = c[t.id] >= 2 ? -20 : 0;
    if (t.id < 27) { let n = t.id % 9; if (n > 0 && c[t.id - 1] > 0) s -= 15; if (n < 8 && c[t.id + 1] > 0) s -= 15; if (n === 0 || n === 8) s += 5; } else s += 10;
    if (t.isRed) s -= 10; if (s > ms) { ms = s; bi = i; }
  });
  discard(turn, bi);
}

function doRiichi() {
  let p = players[turn]; if (p.riichi || p.melds.length > 0 || p.score < 1000) return;
  p.riichi = true; p.score -= 1000; kyotaku++; p.riichiNext = true;
  playSound("call"); showCutin("⚡ リーチ！");
  logMsg(`⚡ ${p.name} リーチ宣言！`); render();
}

function previewWait(ti) {
  const guide = document.getElementById("wait-guide");
  if (turn !== 0 || pending || gameOver) { guide.style.display = "none"; return; }
  let test = players[0].hand.filter((_, x) => x !== ti);
  let waits = getWaits(test, players[0].melds.length);
  if (waits.length === 0) { guide.style.display = "none"; return; }
  guide.innerHTML = `<strong style="color:#f1c40f;">テンパイ待ち:</strong>` + waits.map(w =>
    `<div class="wait-item"><div class="tile sm">${getTileSVG(w.id, false)}</div><span class="wait-cnt">残${w.rem}枚</span></div>`
  ).join("");
  guide.style.display = "flex";
}

function discard(pi, ti) {
  if (pi !== turn || pending) return;
  document.getElementById("wait-guide").style.display = "none";
  playSound("discard");
  let p = players[pi], t = p.hand.splice(ti, 1)[0];
  if (faceDownMode && p.type === "人間") { p.skillLeft--; showCutin("🌑 伏せ牌！"); logMsg(`🌑【${p.name}】伏せ牌で捨てた！（鳴き・ロン不可）`); }
  t.faceDown = faceDownMode;
  if (p.riichiNext) { t.isRiichiTile = true; p.riichiNext = false; }
  p.discards.push(t);
  p.hand.sort((a, b) => a.id - b.id || (b.isRed - a.isRed));
  if (t.faceDown) { turn = (turn + 1) % 4; drawTurn(); return; }
  checkCalls(pi, t);
}

function checkCalls(di, t) {
  let o = [];
  for (let f = 1; f <= 3; f++) {
    let i = (di + f) % 4, p = players[i];
    if (canWin([...p.hand, t], p.melds.length)) { let r = evalHand(p, t, false); if (r) o.push({ pi: i, type: "RON", res: r }); }
    if (p.riichi) continue;
    if (p.hand.filter(x => x.id === t.id).length >= 2) o.push({ pi: i, type: "PON" });
    if (f === 1 && t.id < 27) {
      let n = t.id % 9, h = d => p.hand.some(x => x.id === t.id + d);
      if (n >= 2 && h(-2) && h(-1)) o.push({ pi: i, type: "CHII", pat: [-2, -1] });
      if (n >= 1 && n <= 7 && h(-1) && h(1)) o.push({ pi: i, type: "CHII", pat: [-1, 1] });
      if (n <= 6 && h(1) && h(2)) o.push({ pi: i, type: "CHII", pat: [1, 2] });
    }
  }
  if (o.length === 0) { turn = (di + 1) % 4; drawTurn(); return; }
  let cr = o.find(x => x.type === "RON" && players[x.pi].type === "CPU");
  if (cr) { doWin(cr.pi, di, false, cr.res); return; }
  let ho = o.filter(x => players[x.pi].type === "人間");
  if (ho.length > 0) { pending = { di: di, t: t, ho: ho }; render(); return; }
  let cp = o.find(x => x.type === "PON" && players[x.pi].type === "CPU");
  if (cp && Math.random() < 0.3) { doMeld(cp.pi, di, t, "PON"); return; }
  turn = (di + 1) % 4; drawTurn();
}

function actCall(oi) {
  if (!pending) return;
  let { di, t, ho } = pending; pending = null;
  if (oi === -1) { turn = (di + 1) % 4; drawTurn(); return; }
  let o = ho[oi];
  if (o.type === "RON") { doWin(o.pi, di, false, o.res); return; }
  doMeld(o.pi, di, t, o.type, o.pat);
}

function doMeld(ci, di, t, ty, pat) {
  playSound("call");
showCutin(ty === "PON" ? "ポン！" : "チー！");
let c = players[ci]; players[di].discards.pop(); let m = [t];
if (ty === "PON") {
for (let i = 0; i < 2; i++) m.push(c.hand.splice(c.hand.findIndex(x => x.id === t.id), 1)[0]);
logMsg(📢 ${c.name} ポン！);
} else {
pat.forEach(d => m.push(c.hand.splice(c.hand.findIndex(x => x.id === t.id + d), 1)[0]));
m.sort((a, b) => a.id - b.id);
logMsg(📢 ${c.name} チー！);
}
c.melds.push({ type: ty, tiles: m }); turn = ci; render();
if (c.type === "CPU") setTimeout(() => cpuAct(c), 550);
}
function doWin(wi, li, ts, r) {
gameOver = true; let w = players[wi];
playSound("win");
showCutin(ts ? "🔥 ツモ！！ 🔥" : "🔥 ロン！！ 🔥");
let bonus = kyotaku * 1000; kyotaku = 0;
if (ts) {
let p = Math.ceil((r.points / 3) / 100) * 100;
players.forEach((x, i) => { if (i !== wi) { x.score -= p; w.score += p; } });
w.score += bonus;
logMsg(🎉【ツモ】${w.name} ${r.rankName}(${r.points}点));
} else {
players[li].score -= r.points; w.score += r.points + bonus;
logMsg(🎉【ロン】${w.name} ${r.rankName}(${r.points}点));
}
setTimeout(() => showRes(${w.name} の${ts ? "ツモ" : "ロン"}アガリ！, r, w.seatWind === 0), 900);
}
function endDraw() { gameOver = true; logMsg("流局（山牌切れ）"); showRes("流局（山牌切れ）", null, false); }
function showRes(t, r, dw) {
render();
let yh = r ? <div style="background:rgba(0,0,0,.55);padding:12px;border-radius:8px;margin:12px 0;"><div>${r.yaku.join(" / ")}</div><h2 style="color:#f1c40f;margin:8px 0;">${r.han}翻 ${r.rankName}：${r.points}点</h2></div> : <p>全員ノーテン扱いとして次局へ</p>;
let sh = players.map(p => <div style="margin:4px 0;"><span class="wind-badge">${WINDS[p.seatWind]}</span>${p.name}: <strong>${p.score}点</strong></div>).join("");
document.getElementById("modal-body").innerHTML = <h2>${t}</h2>${yh}<div style="margin:15px 0;">${sh}</div><button class="btn-start" onclick="nextRnd(${dw})">次の局へ進む</button>;
document.getElementById("modal").style.display = "flex";
}
function nextRnd(dw) {
if (dw) honba++; else { roundIdx++; honba = 0; }
if (roundIdx >= 4 || players.some(p => p.score < 0)) {
let s = [...players].sort((a, b) => b.score - a.score);
document.getElementById("modal-body").innerHTML = <h2>🏆 終局・最終結果 🏆</h2> +
s.map((p, i) => <p style="font-size:18px;">${i + 1}位：${p.name} — <strong>${p.score}点</strong></p>).join("") +
<button class="btn-start" onclick="location.reload()">タイトルへ戻る</button>;
return;
}
startRound();
}
function render(wr = null, cr = false) {
document.getElementById("round-txt").innerText = 東${roundIdx + 1}局;
document.getElementById("honba-txt").innerText = honba;
document.getElementById("wall-txt").innerText = wall.length;
document.getElementById("kyotaku-txt").innerText = kyotaku;
document.getElementById("dora-box").innerHTML = doraInd ? <div class="tile sm ${doraInd.isRed ? "red-glow" : ""}">${getTileSVG(doraInd.id, doraInd.isRed)}</div> : "";
const it = i => (turn === i && !pending);
const cell = i => <div class="comp-cell ${it(i) ? "active" : ""}"><span class="wind-badge">${WINDS[players[i].seatWind]}</span>${players[i].score}</div>;
document.getElementById("compass").innerHTML = ${cell(2)}<div class="comp-row">${cell(3)}${cell(1)}</div>${cell(0)};
players.forEach((p, i) => {
document.getElementById(river-${i}).innerHTML = p.discards.map(t => {
if (t.faceDown) return <div class="tile sm facedown ${t.isRiichiTile ? "riichi-tile" : ""}"></div>;
return <div class="tile sm ${t.isRed ? "red-glow" : ""} ${t.isRiichiTile ? "riichi-tile" : ""}">${getTileSVG(t.id, t.isRed)}</div>;
}).join("");
});
let seeAll = players[0].clairvoyance || gameOver;
[1, 2, 3].forEach(i => {
const p = players[i], sd = (i === 1 || i === 3), tc = sd ? "side-t" : "top-t", rc = sd ? "tiles-v" : "tiles-h";
let hh = p.hand.map(t => (seeAll || p.type === "人間")
? <div class="tile ${tc} ${t.isRed ? "red-glow" : ""}">${getTileSVG(t.id, t.isRed)}</div>
: <div class="tile ${tc} back"></div>).join("");
let mh = p.melds.map(m => <div class="${rc}">${m.tiles.map(t => <div class="tile ${tc} ${t.isRed ? "red-glow" : ""}">${getTileSVG(t.id, t.isRed)}).join("")}</div>).join("");
document.getElementById(seat-${i}).innerHTML =
<div class="p-plate ${it(i) ? "active" : ""}"><span class="wind-badge">${WINDS[p.seatWind]}</span>${p.name}${p.riichi ? リーチ : ""}</div> +
<div class="hand-area" style="flex-direction:${sd ? "column" : "row"}"><div class="${rc}">${hh}</div>${mh ? <div class="melds-box" style="flex-direction:${sd ? "column" : "row"}">${mh} : ""}</div>;
});
const me = players[0]; let ah = "";
if (pending) {
pending.ho.forEach((o, i) => {
if (o.type === "RON") ah += <button class="btn-win" onclick="actCall(${i})">🔥 ロン！(${o.res.points}点)</button>;
else if (o.type === "PON") ah += <button class="btn-act" onclick="actCall(${i})">ポン</button>;
else if (o.type === "CHII") ah += <button class="btn-act" onclick="actCall(${i})">チー(${o.pat.map(d => getTxt(pending.t.id + d)).join("")})</button>;
});
ah += <button class="btn-pass" onclick="actCall(-1)">スルー</button>;
} else if (it(0) && !gameOver) {
if (wr) ah += <button class="btn-win" onclick="doWin(0,null,true,winCache)">🔥 ツモ！(${wr.points}点)</button>;
if (cr) ah += <button class="btn-act" onclick="doRiichi()">⚡ リーチ</button>;
}
let sh = (it(0) && !gameOver)
? <button class="btn-sk ${faceDownMode ? "on" : ""}" onclick="useSkill(0)" ${me.skillLeft <= 0 || me.riichi ? "disabled" : ""}>${me.char.skill} (残${me.skillLeft})</button> : "";
let myH = me.hand.map((t, ti) => {
let rc = t.isRed ? "red-glow" : "";
let gap = (it(0) && ti === me.hand.length - 1 && me.hand.length % 3 === 2) ? "drawn-gap" : "";
let ok = (it(0) && !gameOver && (!me.riichi || ti === me.hand.length - 1));
return ok
? <div class="tile clickable ${rc} ${gap}" onmouseenter="previewWait(${ti})" onclick="discard(0,${ti})">${getTileSVG(t.id, t.isRed)}</div>
: <div class="tile ${rc} ${gap}">${getTileSVG(t.id, t.isRed)}</div>;
}).join("");
let myM = me.melds.map(m => <div class="tiles-h">${m.tiles.map(t => <div class="tile ${t.isRed ? "red-glow" : ""}">${getTileSVG(t.id, t.isRed)}).join("")}</div>).join("");
document.getElementById("seat-0").innerHTML =
<div class="ctrl-bar"><div class="btn-row">${ah}</div><div class="btn-row">${sh}</div></div> +
<div class="p-plate ${it(0) ? "active" : ""}"><span class="wind-badge">${WINDS[me.seatWind]}</span>${me.name}${me.riichi ? リーチ : ""}</div> +
<div class="hand-area"><div class="tiles-h">${myH}</div>${myM ? ${myM} : ""}</div>;
}
renderLobby();
