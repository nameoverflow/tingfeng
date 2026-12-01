// Tingfeng (《听风录》) Crema Bootstrapper (`client/public/app.js`).
import { mountCremaApp } from "/wasm/crema.js";

const pageKind = document.body.dataset.page || "game";
const canvas = document.getElementById("c2d-stage");
const imeInput = document.getElementById("ime-proxy");
let stageProbe = document.getElementById("stage-probe");
const reducedMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");

let resolveWasmReady = null;
globalThis.__tfHsReady = new Promise((r) => { resolveWasmReady = r; });

let cremaApp = null;
let wasmReady = false;
let latestLabStateObj = {
  stageEventId: "idle", playerDashX: 0, playerDashY: 0, soundOn: false, logCount: 0,
  game: { battle: { active: false, player: null, enemy: null, presentation: null, animation: { activeTimeline: null, queueDepth: 0 } } },
  playback: { paused: false, speed: 1, elapsedMs: 0, durationMs: 0 },
};

function ensureStageProbe() {
  if (!stageProbe) {
    stageProbe = document.createElement("div");
    stageProbe.id = "stage-probe";
    stageProbe.className = "silhouette-stage";
    stageProbe.setAttribute("data-event-id", "idle");
    stageProbe.setAttribute("aria-hidden", "true");
    stageProbe.innerHTML = '<div data-side="player"></div><div data-side="enemy"></div>';
    document.body.appendChild(stageProbe);
  }
  stageProbe.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:3";
  for (const el of stageProbe.querySelectorAll("[data-side]")) {
    el.style.cssText = "position:absolute;width:1px;height:1px;transform:matrix(1,0,0,1,0,0)";
  }
  return stageProbe;
}
if (stageProbe) ensureStageProbe();

// 1. Xuan-Paper Grain Overlay
let paperPattern = null, xuanCacheCanvas = null, xuanCacheW = 0, xuanCacheH = 0;
function ensurePaperPattern(ctx) {
  if (paperPattern !== null) return paperPattern;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 192;
  const tctx = tile.getContext("2d");
  if (!tctx) return (paperPattern = false);
  let seed = 1337;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 950; i++) {
    const x = rand() * 192, y = rand() * 192;
    tctx.fillStyle = rand() > 0.42 ? "rgba(72,56,38,0.036)" : "rgba(255,253,246,0.068)";
    tctx.fillRect(x, y, 1 + rand() * 2.2, 1 + (rand() > 0.7 ? 0.8 : 0));
  }
  for (let i = 0; i < 64; i++) {
    const x = rand() * 192, y = rand() * 192, len = 10 + rand() * 26;
    tctx.strokeStyle = rand() > 0.5 ? "rgba(92,74,52,0.028)" : "rgba(255,251,240,0.042)";
    tctx.lineWidth = 0.6 + rand() * 0.4;
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 4, x + len, y + (rand() - 0.5) * 3.5);
    tctx.stroke();
  }
  return (paperPattern = ctx.createPattern(tile, "repeat") || false);
}

function drawXuanPaperOverlay(ctx, w, h) {
  const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h));
  if (!xuanCacheCanvas || xuanCacheW !== cw || xuanCacheH !== ch) {
    const c = xuanCacheCanvas || document.createElement("canvas");
    c.width = cw; c.height = ch;
    const octx = c.getContext("2d");
    if (octx) {
      octx.clearRect(0, 0, cw, ch);
      const pat = ensurePaperPattern(octx);
      if (pat) { octx.fillStyle = pat; octx.fillRect(0, 0, cw, ch); }
      xuanCacheCanvas = c; xuanCacheW = cw; xuanCacheH = ch;
    }
  }
  if (xuanCacheCanvas) ctx.drawImage(xuanCacheCanvas, 0, 0, w, h);
}

// 2. Martial WebAudio SFX
const SFX_SPEC = {
  parry: ["triangle", 960, 420, 0.14, 0.15, 0.15],
  impact: ["sine", 175, 46, 0.13, 0.20, 0.14],
  default: ["sine", 420, 220, 0.06, 0.06, 0.06],
};
let audioCtx = null;
function playTingfengSfx(kind) {
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const now = audioCtx.currentTime;
    const [type, f0, f1, ft, g0, dur] = SFX_SPEC[kind] || SFX_SPEC.default;
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + ft);
    gain.gain.setValueAtTime(g0, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.start(now); osc.stop(now + dur);
  } catch (_) {}
}

// 3. WebSocket + `/api/bridge` HTTP Long-Poll Transport
function createTingfengNet({ writeStr, invokeWasm, getExports }) {
  const bridgePrefix = "/api/bridge";
  const JSON_HDR = { "Content-Type": "application/json" };
  let netGen = 0, ws = null, bridgeSession = null, bridgeAborter = null, activeFallbackTimer = null;

  const postBridge = (ep, bodyObj, extra = {}) =>
    fetch(`${bridgePrefix}/${ep}`, { method: "POST", headers: JSON_HDR, body: JSON.stringify(bodyObj), ...extra });
  const emitOpen = (m, u, t) => { const e = getExports(); if (e?.tf_on_net_open) invokeWasm(() => e.tf_on_net_open(writeStr(m), writeStr(u), writeStr(t))); };
  const emitMsg = (msg) => { const e = getExports(); if (e?.tf_on_net_message) invokeWasm(() => e.tf_on_net_message(writeStr(msg))); };
  const emitClose = () => { const e = getExports(); if (e?.tf_on_net_close) invokeWasm(() => e.tf_on_net_close()); };
  const clearFallback = (t) => { clearTimeout(t); if (activeFallbackTimer === t) activeFallbackTimer = null; };

  function closeHttpBridge(sid, useBeacon = false) {
    if (!sid) return;
    const body = JSON.stringify({ sessionId: sid });
    if (useBeacon && navigator?.sendBeacon) {
      try { navigator.sendBeacon(`${bridgePrefix}/close`, new Blob([body], { type: "application/json" })); return; } catch (_) {}
    }
    fetch(`${bridgePrefix}/close`, { method: "POST", headers: JSON_HDR, body, keepalive: true }).catch(() => {});
  }

  function teardownTransport(useBeacon = false) {
    if (activeFallbackTimer !== null) clearFallback(activeFallbackTimer);
    if (ws) { try { ws.close(); } catch (_) {} ws = null; }
    if (bridgeAborter) { try { bridgeAborter.abort(); } catch (_) {} bridgeAborter = null; }
    if (bridgeSession) { const sid = bridgeSession; bridgeSession = null; closeHttpBridge(sid, useBeacon); }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", () => { netGen++; teardownTransport(true); });
  }

  async function startHttpBridgeLoop(gen, sessionId) {
    while (gen === netGen && bridgeSession === sessionId) {
      try {
        bridgeAborter = new AbortController();
        const res = await postBridge("poll", { sessionId }, { signal: bridgeAborter.signal });
        if (gen !== netGen || bridgeSession !== sessionId) break;
        if (!res.ok) { bridgeSession = null; emitClose(); break; }
        const { messages, closed } = await res.json();
        if (gen !== netGen || bridgeSession !== sessionId) break;
        for (const m of messages || []) {
          if (gen !== netGen || bridgeSession !== sessionId) break;
          emitMsg(m);
        }
        if (closed) {
          if (gen === netGen && bridgeSession === sessionId) { bridgeSession = null; emitClose(); }
          break;
        }
      } catch (e) {
        if (e.name === "AbortError" || gen !== netGen || bridgeSession !== sessionId) break;
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }

  async function openHttpBridge(gen, mode, user, token) {
    if (gen !== netGen) return;
    try {
      const res = await postBridge("open", {});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { sessionId } = await res.json();
      if (gen !== netGen) { closeHttpBridge(sessionId); return; }
      bridgeSession = sessionId;
      emitOpen(mode, user, token);
      if (gen === netGen && bridgeSession === sessionId) startHttpBridgeLoop(gen, sessionId);
    } catch (_) {
      if (gen === netGen) emitClose();
    }
  }

  function connectNet(mode, user, token) {
    const gen = ++netGen;
    teardownTransport(false);
    const targetUrl = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
    let settled = false;
    const fallbackTimer = setTimeout(() => {
      if (activeFallbackTimer === fallbackTimer) activeFallbackTimer = null;
      if (gen !== netGen || settled) return;
      settled = true;
      if (ws) { try { ws.close(); } catch (_) {} ws = null; }
      openHttpBridge(gen, mode, user, token);
    }, 950);
    activeFallbackTimer = fallbackTimer;

    try {
      const sock = new WebSocket(targetUrl);
      ws = sock;
      sock.addEventListener("open", () => {
        if (gen !== netGen || ws !== sock) { try { sock.close(); } catch (_) {} return; }
        if (settled) return;
        settled = true; clearFallback(fallbackTimer);
        emitOpen(mode, user, token);
      });
      sock.addEventListener("message", (ev) => {
        if (gen === netGen && ws === sock && typeof ev.data === "string") emitMsg(ev.data);
      });
      sock.addEventListener("error", () => {
        if (gen !== netGen || ws !== sock || settled) return;
        settled = true; clearFallback(fallbackTimer); ws = null;
        openHttpBridge(gen, mode, user, token);
      });
      sock.addEventListener("close", () => {
        if (gen === netGen && ws === sock && settled) { ws = null; emitClose(); }
      });
    } catch (_) {
      clearFallback(fallbackTimer);
      if (gen === netGen) openHttpBridge(gen, mode, user, token);
    }
  }

  function sendNet(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) { ws.send(payload); return; }
    if (!bridgeSession) return;
    const gen = netGen, sid = bridgeSession;
    postBridge("send", { sessionId: sid, payload })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (gen !== netGen || bridgeSession !== sid || !data?.messages?.length) return;
        for (const m of data.messages) emitMsg(m);
      })
      .catch(() => {});
  }

  return { connectNet, sendNet, closeNet: () => { netGen++; teardownTransport(false); } };
}

// 4. Lab / Fixture Probe & App Boot
function pullLabState() {
  if (!cremaApp) return latestLabStateObj;
  const { exports, readStr, invokeWasm } = cremaApp;
  const raw = invokeWasm(() => readStr(exports.tf_lab_state_json()));
  if (raw) {
    latestLabStateObj = JSON.parse(raw);
    if (stageProbe) {
      stageProbe.setAttribute("data-event-id", latestLabStateObj.stageEventId || "idle");
      const pNode = stageProbe.querySelector('[data-side="player"]');
      if (pNode) {
        const dx = +(latestLabStateObj.playerDashX || 0).toFixed(2);
        const dy = +(latestLabStateObj.playerDashY || 0).toFixed(2);
        pNode.style.transform = `matrix(1, 0, 0, 1, ${dx}, ${dy})`;
      }
    }
  }
  return latestLabStateObj;
}

const callUi = (kind, a1 = "", a2 = "") => {
  if (!cremaApp) return;
  const { exports, writeStr, invokeWasm } = cremaApp;
  invokeWasm(() => exports.tf_ui_action(writeStr(kind), writeStr(a1), writeStr(a2)));
};

const callLab = (cmd, a1 = "", a2 = "", a3 = "", numArg = 0) => {
  if (!cremaApp) return;
  const { exports, writeStr, invokeWasm } = cremaApp;
  invokeWasm(() => exports.tf_lab_cmd(writeStr(cmd), writeStr(a1), writeStr(a2), writeStr(a3), numArg));
};

function observePortraitLoads() {
  if (!globalThis.PerformanceObserver?.supportedEntryTypes?.includes("resource")) return;
  const portraitPrefix = new URL("/portraits/", location.href).href;
  new PerformanceObserver((list) => {
    if (list.getEntries().some((e) => e.initiatorType === "img" && e.name.startsWith(portraitPrefix))) {
      requestAnimationFrame(() => callUi("portrait_loaded"));
    }
  }).observe({ type: "resource", buffered: true });
}

const syncRm = () => callUi("set_reduced_motion", reducedMotionQuery.matches ? "1" : "0", "");
const runLab = (cmd, a1, a2, a3, n, withRm = false) => {
  ensureStageProbe();
  if (withRm) syncRm();
  callLab(cmd, a1, a2, a3, n);
  pullLabState();
};
const fixturesApi = {
  ready: () => wasmReady,
  seed: (p = "female", e = "male") => runLab("seed", p, e, "", 0, true),
  submit: (actionId = "rig.fist.punch_a", result = "hit", side = "player", damage = 18) => runLab("submit", actionId, result, side, damage, true),
  demo: () => runLab("demo", "", "", "", 0, true),
  pause: (paused = true) => runLab("pause", paused ? "true" : "false", "", "", 0),
  seek: (ms) => runLab("seek", "", "", "", Number(ms) || 0, true),
  speed: (val) => runLab("speed", "", "", "", Number(val) || 1),
  weapon: (side = "player", visual = "jian") => runLab("weapon", side, visual, "", 0),
  ui: (kind, a1 = "", a2 = "") => { callUi(kind, a1, a2); pullLabState(); },
  state: () => pullLabState(),
};
window.__battleLab = globalThis.__tfHsFixtures = fixturesApi;

async function boot() {
  const [poseTxt, stgTxt, fistTxt, swordTxt, weaponsTxt, effTxt] = await Promise.all(
    ["svg-poses", "staging", "fist", "sword", "weapons", "effects"].map((f) => fetch(`/data/${f}.json`).then((r) => r.text()))
  );

  if (pageKind === "poses") {
    let poseCount = 0;
    try { poseCount = Object.keys(JSON.parse(poseTxt)?.poses || {}).length; } catch (_) {}
    const stageWrap = document.getElementById("stage-wrap");
    const syncPoseSheetHeight = () => {
      const vw = Math.max(320, document.documentElement.clientWidth || window.innerWidth || 1024);
      const minH = Math.max(1420, 110 + Math.ceil(poseCount / Math.max(2, Math.floor((vw - 40) / 176))) * 168);
      if (stageWrap) stageWrap.style.minHeight = `${minH}px`;
      canvas.style.minHeight = `${minH}px`;
    };
    syncPoseSheetHeight();
    window.addEventListener("resize", syncPoseSheetHeight);
  }

  cremaApp = await mountCremaApp({
    canvas, imeInput, wasmUrl: "/wasm/tingfeng.wasm",
    fitVisualViewport: pageKind !== "poses", captureWheel: pageKind !== "poses",
    fonts: {
      sans: '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", -apple-system, sans-serif',
      serif: '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif',
      mono: '"SF Mono", "JetBrains Mono", Menlo, Consolas, monospace',
    },
    onClearBg: drawXuanPaperOverlay,
    extraImports: ({ readStr, writeStr, invokeWasm, getExports }) => {
      const net = createTingfengNet({ writeStr, invokeWasm, getExports });
      return {
        tf_host_play_sfx: (p) => playTingfengSfx(readStr(p)),
        tf_host_save_local: (kPtr, vPtr) => {
          try { const k = readStr(kPtr), v = readStr(vPtr); v === "" ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {}
        },
        tf_host_send_net: (p) => net.sendNet(readStr(p)),
        tf_host_connect_net: (m, u, t) => net.connectNet(readStr(m), readStr(u), readStr(t)),
        tf_host_close_net: () => net.closeNet(),
      };
    },
    beforeInit: ({ exports, writeStr, invokeWasm }) => {
      invokeWasm(() => exports.tf_seed_assets(
        writeStr(pageKind), writeStr(poseTxt), writeStr(stgTxt), writeStr(fistTxt),
        writeStr(swordTxt), writeStr(weaponsTxt), writeStr(effTxt), reducedMotionQuery.matches ? 1 : 0
      ));
    },
    onAfterFrame: (rendered) => { if (rendered && stageProbe) pullLabState(); },
  });

  if (pageKind === "game") observePortraitLoads();
  wasmReady = true;
  if (stageProbe) pullLabState();
  if (resolveWasmReady) resolveWasmReady();

  reducedMotionQuery.addEventListener("change", syncRm);
  document.addEventListener("visibilitychange", () => {
    if (!cremaApp) return;
    const { exports, invokeWasm } = cremaApp;
    invokeWasm(() => exports.tf_set_hidden(document.hidden ? 1 : 0));
    if (stageProbe) pullLabState();
  });

  if (pageKind === "game") {
    let savedName = "", savedTokenUser = "", savedToken = "";
    try {
      savedName = localStorage.getItem("tingfeng.lastUsername") || "";
      savedTokenUser = localStorage.getItem("tingfeng.sessionUser") || "";
      savedToken = localStorage.getItem("tingfeng.sessionToken") || "";
    } catch (_) {}
    const params = new URLSearchParams(location.search);
    const isTest = params.get("test") === "1", urlUser = params.get("user");
    const initName = urlUser || savedTokenUser || savedName;
    if (initName) callUi("set_username", initName, "");
    if (isTest || urlUser) {
      const wantReset = isTest ? params.get("reset") !== "0" : params.get("reset") === "1";
      callUi("login_submit", urlUser || "tester", wantReset ? "reset" : "legacy");
    } else if (savedTokenUser && savedToken) {
      callUi("token_login", savedTokenUser, savedToken);
    } else {
      callUi("request_creation_cfg", "", "");
    }
  }
}

boot().catch((e) => console.error("[tingfeng-crema] Boot failed:", e));
