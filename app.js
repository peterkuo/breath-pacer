'use strict';

const el = id => document.getElementById(id);
const STORAGE_PREFIX = 'breath-pacer.';
const LANG_KEY = STORAGE_PREFIX + 'language';
const PREFS_KEY = STORAGE_PREFIX + 'prefs.v1';
const LOGS_KEY = STORAGE_PREFIX + 'logs.v1';
const SCHEMA_VERSION = 1;
const RING_CIRCUMFERENCE = 2 * Math.PI * 106; // ~666.02

const DEFAULT_PRESETS = Object.freeze({
  '478': { inhale: 4, holdIn: 7, exhale: 8, holdOut: 0, rounds: 4 },
  box: { inhale: 4, holdIn: 4, exhale: 4, holdOut: 4, rounds: 6 },
  coherent: { inhale: 5.5, holdIn: 0, exhale: 5.5, holdOut: 0, rounds: 10 },
  wimhof: { breaths: 30, breathPace: 2.2, recoveryHold: 15, rounds: 3 }
});

const MODE_ORDER = ['478', 'box', 'coherent', 'wimhof'];

const defaultPrefs = () => ({
  schemaVersion: SCHEMA_VERSION,
  mode: '478',
  soundStyle: 'bowl', // 'bowl' | 'tone' | 'off'
  muted: false,
  haptics: true,
  wakeLock: true,
  theme: 'light', // 'light' | 'dark' | 'system'
  startup: 'last', // 'last' | 'default'
  presets: {
    '478': { ...DEFAULT_PRESETS['478'] },
    box: { ...DEFAULT_PRESETS.box },
    coherent: { ...DEFAULT_PRESETS.coherent },
    wimhof: { ...DEFAULT_PRESETS.wimhof }
  }
});

// Safe persistent storage wrappers (never throw in restricted/private Safari modes).
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function clampNum(value, min, max, fallback, allowHalf = false) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  return allowHalf ? Math.round(clamped * 2) / 2 : Math.round(clamped);
}

function sanitizePrefs(raw) {
  const base = defaultPrefs();
  if (!raw || typeof raw !== 'object') return base;
  if (MODE_ORDER.includes(raw.mode)) base.mode = raw.mode;
  if (['bowl', 'tone', 'off'].includes(raw.soundStyle)) base.soundStyle = raw.soundStyle;
  base.muted = Boolean(raw.muted);
  if (typeof raw.haptics === 'boolean') base.haptics = raw.haptics;
  if (typeof raw.wakeLock === 'boolean') base.wakeLock = raw.wakeLock;
  if (['light', 'dark', 'system'].includes(raw.theme)) base.theme = raw.theme;
  if (['last', 'default'].includes(raw.startup)) base.startup = raw.startup;
  const p = raw.presets && typeof raw.presets === 'object' ? raw.presets : {};
  for (const mode of ['478', 'box', 'coherent']) {
    const saved = p[mode];
    const def = DEFAULT_PRESETS[mode];
    if (saved && typeof saved === 'object') {
      base.presets[mode] = {
        inhale: clampNum(saved.inhale, 1, 20, def.inhale, true),
        holdIn: clampNum(saved.holdIn, 0, 20, def.holdIn, true),
        exhale: clampNum(saved.exhale, 1, 20, def.exhale, true),
        holdOut: clampNum(saved.holdOut, 0, 20, def.holdOut, true),
        rounds: clampNum(saved.rounds, 1, 20, def.rounds, false)
      };
    }
  }
  if (p.wimhof && typeof p.wimhof === 'object') {
    const def = DEFAULT_PRESETS.wimhof;
    base.presets.wimhof = {
      breaths: clampNum(p.wimhof.breaths, 10, 40, def.breaths, false),
      breathPace: clampNum(p.wimhof.breathPace, 1.6, 3.6, def.breathPace, true),
      recoveryHold: clampNum(p.wimhof.recoveryHold, 10, 30, def.recoveryHold, false),
      rounds: clampNum(p.wimhof.rounds, 1, 5, def.rounds, false)
    };
  }
  return base;
}

function sanitizeLogs(raw) {
  if (!raw || typeof raw !== 'object') return [];
  const items = Array.isArray(raw.entries) ? raw.entries : (Array.isArray(raw) ? raw : []);
  const clean = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const mode = MODE_ORDER.includes(item.mode) ? item.mode : null;
    const ts = Number(item.ts);
    const seconds = clampNum(item.seconds, 1, 7200, 0, false);
    const rounds = clampNum(item.rounds, 1, 50, 0, false);
    if (!mode || !Number.isFinite(ts) || ts <= 0 || seconds <= 0 || rounds <= 0) continue;
    clean.push({
      id: typeof item.id === 'string' && item.id ? item.id.slice(0, 40) : String(ts) + '-' + clean.length,
      ts,
      mode,
      rounds,
      seconds,
      pattern: typeof item.pattern === 'string' ? item.pattern.slice(0, 24) : ''
    });
  }
  clean.sort((a, b) => b.ts - a.ts);
  return clean.slice(0, 300);
}

// Parse optional URL hash preset (#mode=box&rounds=6&inhale=4...). Never auto-plays sound.
function parseHashPreset() {
  try {
    const hash = location.hash ? location.hash.slice(1) : '';
    if (!hash) return null;
    const params = new URLSearchParams(hash);
    const mode = params.get('mode');
    if (!mode || !MODE_ORDER.includes(mode)) return null;
    const out = { mode };
    const rounds = params.get('rounds');
    if (rounds !== null) out.rounds = clampNum(rounds, 1, mode === 'wimhof' ? 5 : 20, DEFAULT_PRESETS[mode].rounds, false);
    if (mode !== 'wimhof') {
      for (const k of ['inhale', 'holdIn', 'exhale', 'holdOut']) {
        if (params.get(k) !== null) {
          const min = (k === 'inhale' || k === 'exhale') ? 1 : 0;
          out[k] = clampNum(params.get(k), min, 20, DEFAULT_PRESETS[mode][k], true);
        }
      }
    }
    return out;
  } catch {
    return null;
  }
}

// Application state
const savedPrefsRaw = readJson(PREFS_KEY, null);
let prefs = sanitizePrefs(savedPrefsRaw);
if (prefs.startup === 'default') {
  prefs.mode = '478';
}
let logs = sanitizeLogs(readJson(LOGS_KEY, { schemaVersion: SCHEMA_VERSION, entries: [] }));
let activeHashOverride = parseHashPreset();
let currentMode = activeHashOverride?.mode || prefs.mode;
let activeCustom = activeHashOverride ? { ...prefs.presets[currentMode], ...activeHashOverride } : null;

// Session state machine (exposed cleanly via isSessionActive for site.js update guard)
const session = {
  status: 'idle', // 'idle' | 'running' | 'paused' | 'complete'
  mode: currentMode,
  steps: [],
  stepIndex: 0,
  stepElapsedMs: 0,
  round: 1,
  totalRounds: 4,
  totalElapsedMs: 0,
  lastTickMs: 0,
  rafId: 0,
  retentionElapsedMs: 0,
  breathIndex: 1,
  breathCount: 30,
  breathSubPhase: 'inhale',
  lastCueKey: '',
  wimhofPhase: 'breathing', // 'breathing' | 'retention' | 'recovery'
  wimhofHoldLog: []
};

function isSessionActive() {
  return session.status === 'running' || session.status === 'paused';
}
window.__breathPacerBusy = isSessionActive;

// DOM references
const language = el('language');
const dialog = el('helpDialog');
const toast = el('toast');
const toastText = el('toastText');
const toastUndo = el('toastUndo');
const pacerArea = el('pacerArea');
const ringArc = el('ringArc');
const phaseLabel = el('phaseLabel');
const phaseValue = el('phaseValue');
const phaseHint = el('phaseHint');
const modeSubtitle = el('modeSubtitle');
const sessionProgress = el('sessionProgress');
const sessionMeta = el('sessionMeta');
const safetyNote = el('safetyNote');
const primaryAction = el('primaryAction');
const resetBtn = el('resetBtn');
const soundToggle = el('soundToggle');
const iconSoundOn = el('iconSoundOn');
const iconSoundOff = el('iconSoundOff');
const statusLine = el('statusLine');
const errorBanner = el('errorBanner');

// Toast / Undo (Top Layer popover="manual", R098 + R099)
let toastTimer = 0;
let undoHandler = null;
function hideToast() {
  clearTimeout(toastTimer);
  undoHandler = null;
  toastUndo.hidden = true;
  toast.classList.remove('show');
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
}

function showToast(message, options = {}) {
  const durationMs = options.durationMs || (options.onUndo ? 4500 : 1800);
  clearTimeout(toastTimer);
  toastText.textContent = String(message ?? '');
  if (typeof options.onUndo === 'function') {
    undoHandler = options.onUndo;
    toastUndo.hidden = false;
  } else {
    undoHandler = null;
    toastUndo.hidden = true;
  }
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(hideToast, durationMs);
}

toastUndo.onclick = () => {
  const fn = undoHandler;
  hideToast();
  if (fn) fn();
};

// Localization helpers
let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { langChoice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

function currentLang() {
  return langChoice || detectLanguage(navigator.languages, navigator.language);
}

function tr(key, vars) {
  const code = currentLang();
  const dict = messages[code] || messages.en;
  let text = dict[key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll('{' + k + '}', String(v));
    }
  }
  return text;
}

// Render **bold** safely with DOM nodes (no innerHTML).
function setRichText(node, raw) {
  if (!node) return;
  const parts = String(raw || '').split(/(\*\*[^*]+\*\*)/g);
  node.replaceChildren();
  for (const part of parts) {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const strong = document.createElement('strong');
      strong.textContent = part.slice(2, -2);
      node.append(strong);
    } else if (part) {
      node.append(document.createTextNode(part));
    }
  }
}

// Audio engine (pure Web Audio synthesis; zero silent keep-alive audio!).
let audioCtx = null;
function ensureAudio() {
  if (prefs.muted || prefs.soundStyle === 'off') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(freq, durationSec, peakGain, harmonics = []) {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + 0.005;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(peakGain, now + 0.035);
    master.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    master.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(master);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);

    for (const [ratio, gainRatio] of harmonics) {
      const hOsc = ctx.createOscillator();
      const hGain = ctx.createGain();
      hOsc.type = 'sine';
      hOsc.frequency.setValueAtTime(freq * ratio, now);
      hGain.gain.setValueAtTime(gainRatio, now);
      hOsc.connect(hGain);
      hGain.connect(master);
      hOsc.start(now);
      hOsc.stop(now + durationSec + 0.05);
    }
  } catch { /* Audio blocked or unavailable on device */ }
}

function playCue(kind) {
  // Haptics (Android Chrome etc.; safely no-op on iOS Safari)
  if (prefs.haptics && navigator.vibrate) {
    try {
      if (kind === 'inhale') navigator.vibrate(24);
      else if (kind === 'hold' || kind === 'holdOut' || kind === 'retention') navigator.vibrate([16, 55, 16]);
      else if (kind === 'exhale') navigator.vibrate(36);
      else if (kind === 'recovery') navigator.vibrate([26, 50, 26]);
      else if (kind === 'complete') navigator.vibrate([30, 80, 30, 80, 50]);
    } catch {}
  }

  if (prefs.muted || prefs.soundStyle === 'off') return;
  if (prefs.soundStyle === 'bowl') {
    if (kind === 'inhale') playTone(264, 1.35, 0.14, [[2.0, 0.18], [2.76, 0.07]]);
    else if (kind === 'hold' || kind === 'retention') playTone(352, 0.9, 0.09, [[2.0, 0.12]]);
    else if (kind === 'exhale') playTone(198, 1.5, 0.13, [[2.0, 0.12]]);
    else if (kind === 'holdOut') playTone(176, 0.85, 0.08, [[2.0, 0.1]]);
    else if (kind === 'recovery') playTone(330, 1.6, 0.14, [[2.0, 0.18]]);
    else if (kind === 'complete') {
      playTone(264, 2.1, 0.12, [[1.5, 0.25], [2.0, 0.15]]);
      setTimeout(() => playTone(396, 1.9, 0.09, [[2.0, 0.1]]), 220);
    } else if (kind === 'breathPulse') {
      playTone(220, 0.36, 0.06);
    }
  } else {
    if (kind === 'inhale') playTone(392, 0.45, 0.11);
    else if (kind === 'hold' || kind === 'retention') playTone(440, 0.3, 0.07);
    else if (kind === 'exhale') playTone(330, 0.5, 0.1);
    else if (kind === 'holdOut') playTone(293.66, 0.32, 0.065);
    else if (kind === 'recovery') playTone(493.88, 0.65, 0.1);
    else if (kind === 'complete') {
      playTone(392, 0.6, 0.1);
      setTimeout(() => playTone(523.25, 0.9, 0.09), 180);
    } else if (kind === 'breathPulse') {
      playTone(330, 0.2, 0.045);
    }
  }
}

// Wake Lock (never uses silent audio fallback!)
let wakeLockSentinel = null;
async function requestWakeLock() {
  if (!prefs.wakeLock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  if (wakeLockSentinel && !wakeLockSentinel.released) return;
  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
  } catch { /* Unsupported or rejected by battery saver */ }
}

function releaseWakeLock() {
  if (wakeLockSentinel) {
    try { wakeLockSentinel.release().catch(() => {}); } catch {}
    wakeLockSentinel = null;
  }
}

// Preset helpers
function getPreset(mode = currentMode) {
  if (activeCustom && activeCustom.mode === mode) return activeCustom;
  return prefs.presets[mode] || DEFAULT_PRESETS[mode];
}

function buildSteps(preset) {
  const steps = [];
  if (preset.inhale > 0) steps.push({ phase: 'inhale', duration: preset.inhale });
  if (preset.holdIn > 0) steps.push({ phase: 'hold', duration: preset.holdIn });
  if (preset.exhale > 0) steps.push({ phase: 'exhale', duration: preset.exhale });
  if (preset.holdOut > 0) steps.push({ phase: 'holdOut', duration: preset.holdOut });
  return steps;
}

function formatSec(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

function formatPatternText(mode, preset) {
  if (mode === 'wimhof') {
    return `${preset.breaths}× · ${tr('retentionShort')} · ${preset.recoveryHold}s`;
  }
  return `${formatSec(preset.inhale)} · ${formatSec(preset.holdIn)} · ${formatSec(preset.exhale)} · ${formatSec(preset.holdOut)}`;
}

function formatDuration(totalSec) {
  const s = Math.max(0, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return tr('durSec', { s });
  if (r === 0) return tr('durMin', { m });
  return tr('durMinSec', { m, s: r });
}

function formatClock(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function estimateTotalSeconds(mode, preset) {
  if (mode === 'wimhof') {
    return Math.round(preset.rounds * (preset.breaths * preset.breathPace + 45 + preset.recoveryHold));
  }
  const perRound = preset.inhale + preset.holdIn + preset.exhale + preset.holdOut;
  return Math.round(perRound * preset.rounds);
}

// Visual rendering
function setRingVisual(phase, progress01, scale01) {
  pacerArea.dataset.phase = phase;
  const clampedProg = Math.max(0, Math.min(1, progress01));
  ringArc.style.strokeDashoffset = String((RING_CIRCUMFERENCE * (1 - clampedProg)).toFixed(2));
  const scale = 0.72 + Math.max(0, Math.min(1, scale01)) * 0.32;
  const glowScale = 0.66 + Math.max(0, Math.min(1, scale01)) * 0.42;
  pacerArea.style.setProperty('--scale', scale.toFixed(3));
  pacerArea.style.setProperty('--glow-scale', glowScale.toFixed(3));
}

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * Math.max(0, Math.min(1, t))) - 1) / 2;
}

function renderSessionUI() {
  const mode = session.mode;
  const preset = getPreset(mode);

  // Mode tabs
  for (const btn of document.querySelectorAll('.mode-tab')) {
    btn.setAttribute('aria-selected', btn.dataset.mode === currentMode ? 'true' : 'false');
  }

  // Subtitle and Wim Hof safety note
  const subtitleMap = {
    '478': 'mode478Desc',
    box: 'modeBoxDesc',
    coherent: 'modeCoherentDesc',
    wimhof: 'modeWimhofDesc'
  };
  modeSubtitle.textContent = tr(subtitleMap[currentMode]);
  safetyNote.hidden = currentMode !== 'wimhof';

  // Sound toggle state
  const isMuted = prefs.muted || prefs.soundStyle === 'off';
  soundToggle.setAttribute('aria-pressed', isMuted ? 'false' : 'true');
  soundToggle.setAttribute('aria-label', tr(isMuted ? 'soundOffLabel' : 'soundOnLabel'));
  iconSoundOn.hidden = isMuted;
  iconSoundOff.hidden = !isMuted;

  // Controls
  resetBtn.disabled = session.status === 'idle' && session.totalElapsedMs === 0;
  if (session.status === 'idle') {
    primaryAction.textContent = tr('start');
    pacerArea.setAttribute('aria-label', tr('start'));
    const patText = formatPatternText(currentMode, preset);
    phaseLabel.textContent = tr('phaseReady');
    phaseValue.textContent = currentMode === 'wimhof' ? String(preset.breaths) : formatSec(preset.inhale);
    phaseHint.textContent = patText;
    sessionProgress.textContent = tr('roundStatus', { cur: 0, total: preset.rounds });
    sessionMeta.textContent = (currentMode === 'wimhof' ? '~' : '') + formatDuration(estimateTotalSeconds(currentMode, preset));
    setRingVisual('idle', 0, 0.16);
    statusLine.textContent = '';
    return;
  }

  if (session.status === 'complete') {
    primaryAction.textContent = tr('restartSession');
    pacerArea.setAttribute('aria-label', tr('restartSession'));
    phaseLabel.textContent = tr('phaseComplete');
    phaseValue.textContent = formatClock(session.totalElapsedMs);
    phaseHint.textContent = tr('roundDoneHint', { total: session.totalRounds });
    sessionProgress.textContent = tr('roundStatus', { cur: session.totalRounds, total: session.totalRounds });
    sessionMeta.textContent = tr('savedLocally');
    setRingVisual('complete', 1, 0.55);
    statusLine.textContent = tr('completeMessage');
    return;
  }

  // Running or paused
  if (session.mode === 'wimhof' && session.wimhofPhase === 'retention' && session.status === 'running') {
    primaryAction.textContent = tr('finishHold');
    pacerArea.setAttribute('aria-label', tr('finishHold'));
  } else if (session.status === 'running') {
    primaryAction.textContent = tr('pause');
    pacerArea.setAttribute('aria-label', tr('pause'));
  } else {
    primaryAction.textContent = tr('resume');
    pacerArea.setAttribute('aria-label', tr('resume'));
  }

  sessionProgress.textContent = tr('roundStatus', { cur: session.round, total: session.totalRounds });
  sessionMeta.textContent = formatClock(session.totalElapsedMs);

  if (session.mode === 'wimhof') {
    if (session.wimhofPhase === 'breathing') {
      const halfMs = (preset.breathPace * 1000) / 2;
      const inCycleMs = session.stepElapsedMs % (preset.breathPace * 1000);
      const isInhale = inCycleMs < halfMs;
      const t = isInhale ? inCycleMs / halfMs : (inCycleMs - halfMs) / halfMs;
      const scale01 = isInhale ? easeInOutSine(t) : 1 - easeInOutSine(t);
      const prog = Math.min(1, (session.breathIndex - 1 + inCycleMs / (preset.breathPace * 1000)) / session.breathCount);
      phaseLabel.textContent = tr(isInhale ? 'phasePowerIn' : 'phasePowerOut');
      phaseValue.textContent = `${session.breathIndex}/${session.breathCount}`;
      phaseHint.textContent = tr('wimhofHintBreathing');
      setRingVisual(isInhale ? 'inhale' : 'exhale', prog, scale01);
    } else if (session.wimhofPhase === 'retention') {
      phaseLabel.textContent = tr('phaseRetention');
      phaseValue.textContent = formatClock(session.retentionElapsedMs);
      phaseHint.textContent = tr('wimhofHintRetention');
      const pulse = 0.08 + 0.06 * Math.sin(session.retentionElapsedMs / 1000);
      setRingVisual('retention', Math.min(1, session.retentionElapsedMs / 120000), pulse);
    } else {
      const totalMs = preset.recoveryHold * 1000;
      const rem = Math.max(0, (totalMs - session.stepElapsedMs) / 1000);
      const prog = Math.min(1, session.stepElapsedMs / totalMs);
      phaseLabel.textContent = tr('phaseRecovery');
      phaseValue.textContent = String(Math.ceil(rem));
      phaseHint.textContent = tr('wimhofHintRecovery');
      setRingVisual('recovery', prog, 0.92);
    }
  } else {
    const step = session.steps[session.stepIndex];
    if (!step) return;
    const totalMs = step.duration * 1000;
    const prog = Math.min(1, session.stepElapsedMs / totalMs);
    const remSec = Math.max(0, (totalMs - session.stepElapsedMs) / 1000);
    const phaseTextMap = {
      inhale: 'phaseInhale',
      hold: 'phaseHold',
      exhale: 'phaseExhale',
      holdOut: 'phaseHoldOut'
    };
    let scale01 = 0.2;
    if (step.phase === 'inhale') scale01 = easeInOutSine(prog);
    else if (step.phase === 'hold') scale01 = 1;
    else if (step.phase === 'exhale') scale01 = 1 - easeInOutSine(prog);
    else scale01 = 0.08;
    phaseLabel.textContent = tr(phaseTextMap[step.phase]);
    phaseValue.textContent = remSec < 1 && remSec > 0 ? remSec.toFixed(1) : String(Math.max(1, Math.ceil(remSec)));
    phaseHint.textContent = formatPatternText(mode, preset);
    setRingVisual(step.phase, prog, scale01);
  }
}

// Core timing loop (paused cleanly when hidden or paused -> zero wasted CPU)
function stopLoop() {
  if (session.rafId) {
    cancelAnimationFrame(session.rafId);
    session.rafId = 0;
  }
}

function finishSession() {
  stopLoop();
  releaseWakeLock();
  session.status = 'complete';
  playCue('complete');

  const preset = getPreset(session.mode);
  const seconds = Math.max(1, Math.round(session.totalElapsedMs / 1000));
  const entry = {
    id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    ts: Date.now(),
    mode: session.mode,
    rounds: session.totalRounds,
    seconds,
    pattern: formatPatternText(session.mode, preset)
  };
  logs.unshift(entry);
  logs = logs.slice(0, 300);
  writeJson(LOGS_KEY, { schemaVersion: SCHEMA_VERSION, entries: logs });
  renderLogs();
  renderSessionUI();
}

function advanceTimedStep(deltaMs) {
  session.stepElapsedMs += deltaMs;
  while (session.status === 'running') {
    const step = session.steps[session.stepIndex];
    if (!step) { finishSession(); return; }
    const totalMs = step.duration * 1000;
    if (session.stepElapsedMs < totalMs) break;
    session.stepElapsedMs -= totalMs;
    session.stepIndex += 1;
    if (session.stepIndex >= session.steps.length) {
      if (session.round >= session.totalRounds) {
        finishSession();
        return;
      }
      session.round += 1;
      session.stepIndex = 0;
    }
    const nextStep = session.steps[session.stepIndex];
    if (nextStep) playCue(nextStep.phase);
  }
}

function advanceWimHof(deltaMs) {
  const preset = getPreset('wimhof');
  if (session.wimhofPhase === 'breathing') {
    session.stepElapsedMs += deltaMs;
    const cycleMs = preset.breathPace * 1000;
    const completedCycles = Math.floor(session.stepElapsedMs / cycleMs);
    const nextIdx = completedCycles + 1;
    if (nextIdx > session.breathCount) {
      session.wimhofPhase = 'retention';
      session.retentionElapsedMs = 0;
      session.stepElapsedMs = 0;
      playCue('retention');
      return;
    }
    const inCycleMs = session.stepElapsedMs % cycleMs;
    const sub = inCycleMs < cycleMs / 2 ? 'inhale' : 'exhale';
    const cueKey = nextIdx + ':' + sub;
    if (nextIdx !== session.breathIndex || sub !== session.breathSubPhase) {
      session.breathIndex = nextIdx;
      session.breathSubPhase = sub;
      if (cueKey !== session.lastCueKey && sub === 'inhale') {
        session.lastCueKey = cueKey;
        playCue('breathPulse');
      }
    }
  } else if (session.wimhofPhase === 'retention') {
    session.retentionElapsedMs += deltaMs;
  } else {
    session.stepElapsedMs += deltaMs;
    if (session.stepElapsedMs >= preset.recoveryHold * 1000) {
      session.stepElapsedMs = 0;
      if (session.round >= session.totalRounds) {
        finishSession();
        return;
      }
      session.round += 1;
      session.wimhofPhase = 'breathing';
      session.breathIndex = 1;
      session.breathSubPhase = 'inhale';
      session.lastCueKey = '1:inhale';
      playCue('inhale');
    }
  }
}

function tick(now) {
  if (session.status !== 'running') { session.rafId = 0; return; }
  const delta = Math.max(0, Math.min(250, now - session.lastTickMs));
  session.lastTickMs = now;
  session.totalElapsedMs += delta;

  if (session.mode === 'wimhof') advanceWimHof(delta);
  else advanceTimedStep(delta);

  if (session.status === 'running') {
    renderSessionUI();
    session.rafId = requestAnimationFrame(tick);
  }
}

function startSession() {
  ensureAudio();
  const preset = getPreset(currentMode);
  session.mode = currentMode;
  session.round = 1;
  session.totalRounds = preset.rounds;
  session.totalElapsedMs = 0;
  session.stepElapsedMs = 0;
  session.retentionElapsedMs = 0;
  session.wimhofHoldLog = [];
  session.status = 'running';
  session.lastTickMs = performance.now();
  statusLine.textContent = '';

  if (currentMode === 'wimhof') {
    session.wimhofPhase = 'breathing';
    session.breathIndex = 1;
    session.breathCount = preset.breaths;
    session.breathSubPhase = 'inhale';
    session.lastCueKey = '1:inhale';
    playCue('inhale');
  } else {
    session.steps = buildSteps(preset);
    session.stepIndex = 0;
    playCue(session.steps[0]?.phase || 'inhale');
  }

  requestWakeLock();
  renderSessionUI();
  stopLoop();
  session.rafId = requestAnimationFrame(tick);
}

function pauseSession(reasonKey) {
  if (session.status !== 'running') return;
  stopLoop();
  releaseWakeLock();
  session.status = 'paused';
  renderSessionUI();
  if (reasonKey) statusLine.textContent = tr(reasonKey);
}

function resumeSession() {
  if (session.status !== 'paused') return;
  ensureAudio();
  session.status = 'running';
  session.lastTickMs = performance.now();
  statusLine.textContent = '';
  requestWakeLock();
  renderSessionUI();
  stopLoop();
  session.rafId = requestAnimationFrame(tick);
}

function endWimHofRetention() {
  if (session.mode !== 'wimhof' || session.wimhofPhase !== 'retention') return;
  session.wimhofHoldLog.push(Math.round(session.retentionElapsedMs / 1000));
  session.wimhofPhase = 'recovery';
  session.stepElapsedMs = 0;
  playCue('recovery');
  renderSessionUI();
}

function handlePrimaryAction() {
  if (session.status === 'idle' || session.status === 'complete') {
    startSession();
  } else if (session.status === 'running') {
    if (session.mode === 'wimhof' && session.wimhofPhase === 'retention') endWimHofRetention();
    else pauseSession('pausedHint');
  } else if (session.status === 'paused') {
    resumeSession();
  }
}

function resetSession(withUndo = false) {
  const snapshot = isSessionActive() ? {
    status: 'paused',
    mode: session.mode,
    steps: session.steps.slice(),
    stepIndex: session.stepIndex,
    stepElapsedMs: session.stepElapsedMs,
    round: session.round,
    totalRounds: session.totalRounds,
    totalElapsedMs: session.totalElapsedMs,
    retentionElapsedMs: session.retentionElapsedMs,
    breathIndex: session.breathIndex,
    breathCount: session.breathCount,
    breathSubPhase: session.breathSubPhase,
    wimhofPhase: session.wimhofPhase,
    wimhofHoldLog: session.wimhofHoldLog.slice()
  } : null;

  stopLoop();
  releaseWakeLock();
  session.status = 'idle';
  session.mode = currentMode;
  session.stepIndex = 0;
  session.stepElapsedMs = 0;
  session.round = 1;
  session.totalElapsedMs = 0;
  session.retentionElapsedMs = 0;
  statusLine.textContent = '';
  renderSessionUI();

  if (withUndo && snapshot && snapshot.totalElapsedMs > 1200) {
    showToast(tr('resetDoneToast'), {
      onUndo: () => {
        Object.assign(session, snapshot);
        currentMode = snapshot.mode;
        renderSessionUI();
      }
    });
  }
}

function switchMode(newMode) {
  if (!MODE_ORDER.includes(newMode) || newMode === currentMode) return;
  if (isSessionActive()) {
    resetSession(true);
  } else if (session.status === 'complete') {
    session.status = 'idle';
    session.totalElapsedMs = 0;
  }
  currentMode = newMode;
  activeCustom = null;
  prefs.mode = newMode;
  savePrefs();
  syncPrefInputs();
  renderSessionUI();
}

// Theme & Preferences
function applyTheme() {
  document.documentElement.dataset.theme = prefs.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const isDark = prefs.theme === 'dark' ||
      (prefs.theme === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    meta.setAttribute('content', isDark ? '#131917' : '#f4f3ed');
  }
}

function savePrefs() {
  prefs.schemaVersion = SCHEMA_VERSION;
  writeJson(PREFS_KEY, prefs);
}

function syncPrefInputs() {
  const preset = getPreset(currentMode);
  const roundsEl = el('roundsInput');
  roundsEl.max = currentMode === 'wimhof' ? '5' : '20';
  roundsEl.value = String(preset.rounds);
  el('soundStyle').value = prefs.soundStyle;
  el('hapticsToggle').checked = prefs.haptics;
  el('wakeLockToggle').checked = prefs.wakeLock;
  el('themeSelect').value = prefs.theme;
  el('startupMode').value = prefs.startup;

  const customBox = el('customPatternBox');
  customBox.hidden = currentMode === 'wimhof';
  if (currentMode !== 'wimhof') {
    el('inhaleInput').value = String(preset.inhale);
    el('holdInInput').value = String(preset.holdIn);
    el('exhaleInput').value = String(preset.exhale);
    el('holdOutInput').value = String(preset.holdOut);
  }
}

// Stats & Logs
function dayStamp(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function computeStats() {
  const today = dayStamp(Date.now());
  let todayCount = 0;
  let totalSec = 0;
  const days = new Set();
  for (const item of logs) {
    const ds = dayStamp(item.ts);
    days.add(ds);
    if (ds === today) todayCount += 1;
    totalSec += item.seconds;
  }
  let streak = 0;
  const cursor = new Date();
  if (!days.has(dayStamp(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayStamp(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return {
    today: todayCount,
    total: logs.length,
    minutes: Math.round(totalSec / 60),
    streak
  };
}

function modeShortLabel(mode) {
  const map = { '478': 'mode478Short', box: 'modeBoxShort', coherent: 'modeCoherentShort', wimhof: 'modeWimhofShort' };
  return tr(map[mode] || 'mode478Short');
}

function renderLogs() {
  const stats = computeStats();
  el('statToday').textContent = String(stats.today);
  el('statTotal').textContent = String(stats.total);
  el('statMinutes').textContent = String(stats.minutes);
  el('statStreak').textContent = String(stats.streak);

  const list = el('recentLog');
  list.replaceChildren();
  if (!logs.length) {
    const li = document.createElement('li');
    li.textContent = tr('noLogsYet');
    list.append(li);
    return;
  }
  for (const item of logs.slice(0, 5)) {
    const li = document.createElement('li');
    const left = document.createElement('strong');
    left.textContent = `${modeShortLabel(item.mode)} · ${item.rounds}×`;
    const right = document.createElement('span');
    right.dir = 'ltr';
    const d = new Date(item.ts);
    const datePart = `${d.getMonth() + 1}/${d.getDate()}`;
    right.textContent = `${datePart} · ${formatDuration(item.seconds)}`;
    li.append(left, right);
    list.append(li);
  }
}

// Export / Import JSON Backup
function exportBackup() {
  const payload = {
    app: 'breath-pacer',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    prefs,
    entries: logs
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.download = `breath-pacer-backup-${dayStamp(Date.now())}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(tr('backupExported'));
}

function importBackupFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ''));
      if (!data || typeof data !== 'object' || (!Array.isArray(data.entries) && !data.prefs)) {
        showToast(tr('backupInvalid'));
        return;
      }
      const prevLogs = logs.slice();
      const prevPrefs = sanitizePrefs(prefs);
      if (data.prefs) {
        prefs = sanitizePrefs(data.prefs);
        savePrefs();
        applyTheme();
        syncPrefInputs();
      }
      if (Array.isArray(data.entries)) {
        const merged = sanitizeLogs({ entries: [...data.entries, ...logs] });
        const seen = new Set();
        logs = merged.filter(e => {
          if (seen.has(e.id)) return false;
          seen.add(e.id);
          return true;
        }).slice(0, 300);
        writeJson(LOGS_KEY, { schemaVersion: SCHEMA_VERSION, entries: logs });
      }
      renderLogs();
      renderSessionUI();
      showToast(tr('backupImported'), {
        onUndo: () => {
          logs = prevLogs;
          prefs = prevPrefs;
          savePrefs();
          writeJson(LOGS_KEY, { schemaVersion: SCHEMA_VERSION, entries: logs });
          applyTheme();
          syncPrefInputs();
          renderLogs();
          renderSessionUI();
        }
      });
    } catch {
      showToast(tr('backupInvalid'));
    }
  };
  reader.readAsText(file);
}

// Share preset link (R053: inside Help dialog for personal instant tool)
function buildShareUrl() {
  const preset = getPreset(currentMode);
  const hash = new URLSearchParams();
  hash.set('mode', currentMode);
  hash.set('rounds', String(preset.rounds));
  if (currentMode !== 'wimhof') {
    hash.set('inhale', formatSec(preset.inhale));
    hash.set('holdIn', formatSec(preset.holdIn));
    hash.set('exhale', formatSec(preset.exhale));
    hash.set('holdOut', formatSec(preset.holdOut));
  }
  const base = location.protocol === 'file:' ? 'https://peterkuo.github.io/breath-pacer/' : location.origin + location.pathname;
  return `${base}#${hash.toString()}`;
}

async function sharePreset() {
  const preset = getPreset(currentMode);
  const url = buildShareUrl();
  const summary = tr('shareSummary', {
    app: tr('appName'),
    mode: modeShortLabel(currentMode),
    pattern: formatPatternText(currentMode, preset),
    rounds: preset.rounds
  });
  const text = `${summary}\n${url}`;

  if (navigator.share) {
    try {
      await navigator.share({ title: tr('appName'), text: summary, url });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(tr('shareCopied'));
      return;
    } catch {}
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    showToast(tr('shareCopied'));
  } catch {
    showToast(url, { durationMs: 4200 });
  }
}

// Language setup & translation pass
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  language.add(new Option(text.name, code));
}

function translate() {
  const code = currentLang();
  const t = messages[code] || messages.en;
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appName;
  language.options[0].textContent = t.auto;
  language.value = langChoice || 'auto';

  el('language').setAttribute('aria-label', t.language);
  el('help').setAttribute('aria-label', t.help);
  el('help').setAttribute('title', t.help + ' (?)');
  el('close').setAttribute('aria-label', t.close);
  el('resetBtn').setAttribute('aria-label', t.resetLabel);
  el('modeTabs').setAttribute('aria-label', t.patternsAria);
  el('moreApps').setAttribute('aria-label', t.moreAppsAria);

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    const value = t[key] ?? messages.en[key];
    if (value === undefined) continue;
    if (value.includes('**')) setRichText(node, value);
    else node.textContent = value;
  }

  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'breath-pacer', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }

  renderLogs();
  renderSessionUI();
}

// Event wiring
language.onchange = () => {
  langChoice = matchLanguage(language.value);
  try {
    if (langChoice) localStorage.setItem(LANG_KEY, langChoice);
    else localStorage.removeItem(LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  hideToast();
  translate();
};
window.addEventListener('languagechange', () => { if (!langChoice) translate(); });

el('help').onclick = () => { syncPrefInputs(); renderLogs(); dialog.showModal(); };
el('shareBtn').onclick = () => { sharePreset(); };

const MODE_BUTTONS = {
  '478': el('mode478'),
  box: el('modeBox'),
  coherent: el('modeCoherent'),
  wimhof: el('modeWimhof')
};
for (const [mode, btn] of Object.entries(MODE_BUTTONS)) {
  if (btn) btn.onclick = () => switchMode(mode);
}

primaryAction.onclick = handlePrimaryAction;
pacerArea.onclick = handlePrimaryAction;
pacerArea.onkeydown = e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    handlePrimaryAction();
  }
};

resetBtn.onclick = () => resetSession(true);

soundToggle.onclick = () => {
  if (prefs.soundStyle === 'off') {
    prefs.soundStyle = 'bowl';
    prefs.muted = false;
  } else {
    prefs.muted = !prefs.muted;
  }
  savePrefs();
  syncPrefInputs();
  renderSessionUI();
  showToast(tr(prefs.muted ? 'toastMuted' : 'toastSoundOn'), { durationMs: 1200 });
};

el('roundsInput').onchange = () => {
  const max = currentMode === 'wimhof' ? 5 : 20;
  const val = clampNum(el('roundsInput').value, 1, max, DEFAULT_PRESETS[currentMode].rounds, false);
  el('roundsInput').value = String(val);
  prefs.presets[currentMode].rounds = val;
  activeCustom = null;
  savePrefs();
  if (!isSessionActive()) renderSessionUI();
};

el('soundStyle').onchange = () => {
  const val = el('soundStyle').value;
  if (['bowl', 'tone', 'off'].includes(val)) {
    prefs.soundStyle = val;
    prefs.muted = val === 'off';
    savePrefs();
    renderSessionUI();
  }
};

el('hapticsToggle').onchange = () => {
  prefs.haptics = el('hapticsToggle').checked;
  savePrefs();
};

el('wakeLockToggle').onchange = () => {
  prefs.wakeLock = el('wakeLockToggle').checked;
  savePrefs();
  if (!prefs.wakeLock) releaseWakeLock();
  else if (session.status === 'running') requestWakeLock();
};

el('themeSelect').onchange = () => {
  const val = el('themeSelect').value;
  if (['light', 'dark', 'system'].includes(val)) {
    prefs.theme = val;
    savePrefs();
    applyTheme();
  }
};

el('startupMode').onchange = () => {
  const val = el('startupMode').value;
  if (['last', 'default'].includes(val)) {
    prefs.startup = val;
    savePrefs();
  }
};

el('applyCustomBtn').onclick = () => {
  if (currentMode === 'wimhof') return;
  const def = DEFAULT_PRESETS[currentMode];
  prefs.presets[currentMode] = {
    ...prefs.presets[currentMode],
    inhale: clampNum(el('inhaleInput').value, 1, 20, def.inhale, true),
    holdIn: clampNum(el('holdInInput').value, 0, 20, def.holdIn, true),
    exhale: clampNum(el('exhaleInput').value, 1, 20, def.exhale, true),
    holdOut: clampNum(el('holdOutInput').value, 0, 20, def.holdOut, true)
  };
  activeCustom = null;
  savePrefs();
  syncPrefInputs();
  renderSessionUI();
  showToast(tr('customApplied'));
};

el('resetPresetBtn').onclick = () => {
  prefs.presets[currentMode] = { ...DEFAULT_PRESETS[currentMode] };
  activeCustom = null;
  savePrefs();
  syncPrefInputs();
  renderSessionUI();
  showToast(tr('presetRestored'));
};

el('exportJsonBtn').onclick = exportBackup;
el('importJsonInput').onchange = e => {
  const file = e.target.files?.[0];
  importBackupFile(file);
  e.target.value = '';
};

el('clearLogBtn').onclick = () => {
  if (!logs.length) {
    showToast(tr('noLogsYet'), { durationMs: 1400 });
    return;
  }
  const backup = logs.slice();
  logs = [];
  writeJson(LOGS_KEY, { schemaVersion: SCHEMA_VERSION, entries: logs });
  renderLogs();
  showToast(tr('logCleared'), {
    onUndo: () => {
      logs = backup;
      writeJson(LOGS_KEY, { schemaVersion: SCHEMA_VERSION, entries: logs });
      renderLogs();
    }
  });
};

// Error escape hatch (zero dead screen!)
el('errorReset').onclick = () => {
  try {
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(LANG_KEY);
  } catch {}
  prefs = defaultPrefs();
  langChoice = undefined;
  errorBanner.hidden = true;
  applyTheme();
  syncPrefInputs();
  translate();
};

window.addEventListener('error', () => {
  if (errorBanner) errorBanner.hidden = false;
});
window.addEventListener('unhandledrejection', () => {
  if (errorBanner) errorBanner.hidden = false;
});

// Clean auto-pause on tab switch or screen lock
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && session.status === 'running') {
    pauseSession('pausedBgHint');
  }
});

// Keyboard shortcuts (do not intercept Ctrl/Meta+S which download.js handles)
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target?.tagName;
  const inField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
  if (e.key === '?' && !inField) {
    e.preventDefault();
    if (dialog.open) dialog.close();
    else { syncPrefInputs(); renderLogs(); dialog.showModal(); }
    return;
  }
  if (dialog.open || inField) return;
  if (e.key === ' ' && tag !== 'BUTTON' && e.target !== pacerArea) {
    e.preventDefault();
    handlePrimaryAction();
  } else if (e.key.toLowerCase() === 'r') {
    if (isSessionActive() || session.totalElapsedMs > 0) resetSession(true);
  } else if (e.key.toLowerCase() === 'm') {
    soundToggle.click();
  } else if (['1', '2', '3', '4'].includes(e.key)) {
    switchMode(MODE_ORDER[Number(e.key) - 1]);
  }
});

// System theme change listener
if (window.matchMedia) {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', () => { if (prefs.theme === 'system') applyTheme(); });
}

// Initial paint
applyTheme();
syncPrefInputs();
translate();
