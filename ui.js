import { createSound } from "./audio.js";

const get = id => document.getElementById(id);
const shell = get("interface");
const restore = get("restore");
const pause = get("pause-button");
const auto = get("auto");
const sound = get("sound");
const settings = get("settings-panel");
const settingsButton = get("settings-button");
if (settings) settings.tabIndex = -1;
const view = get("view");
const speed = get("speed");
const quality = get("quality");
const music = get("music");
const notice = get("notice");
const audio = createSound();
const views = Array.from(view.options, option => option.value);
const caption = shell.querySelector(".caption");
const query = new URLSearchParams(location.search);
const clean = query.get("clean") === "1";
const still = query.get("still") === "1";
const wallpaper = query.get("wallpaper") === "1";
const clockEl = get("clock");
const clockToggle = get("clock-toggle");
const timeMode = get("time-mode");
const timeHour = get("time-hour");
if (wallpaper) document.body.classList.add("wallpaper");

const CLOCK_KEY = "btb-clock-visible";
const SETTINGS_KEY = "btb-settings";
let clockVisible = true;
try { clockVisible = localStorage.getItem(CLOCK_KEY) !== "0"; } catch {}
if (query.get("clock") === "0") clockVisible = false;
else if (query.get("clock") === "1") clockVisible = true;
function paintClock() {
  if (!clockEl) return;
  const now = new Date();
  clockEl.textContent = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
}
function applyClockVisible() {
  if (clockEl) clockEl.classList.toggle("clock-hidden", !clockVisible);
  if (clockToggle) clockToggle.checked = clockVisible;
}
paintClock();
setInterval(paintClock, 1000);
applyClockVisible();
function saveSettings() {
  if (!window.journey) return;
  const s = window.journey.getState();
  const data = { quality: s.quality, wind: s.wind, sky: s.sky, view: s.view, timeMode: s.timeMode, period: s.period, manualHour: s.manualHour, grass: window.journey.getGrass?.() };
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(data)); } catch {}
}
let settingsRestored = false;
function restoreSettings() {
  if (settingsRestored || !window.journey) return;
  settingsRestored = true;
  let data = null;
  try { data = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null"); } catch {}
  if (!data) return;
  const j = window.journey;
  if (data.quality && !query.has("quality")) j.setQuality(data.quality);
  if (typeof data.wind === "number" && !query.has("wind")) j.setWind(data.wind);
  if (data.sky && !query.has("sky")) j.setSky(data.sky);
  if (data.timeMode && !query.has("time") && !query.has("hour") && !query.has("period")) {
    if (data.timeMode === "manual") {
      if (data.period && data.period !== "custom") j.setTimePreset(data.period);
      else if (typeof data.manualHour === "number") j.setManualHour(data.manualHour);
    } else j.setTimeMode(data.timeMode);
  }
  if (typeof data.grass === "number" && !query.has("grass")) j.setGrass(data.grass);
}
window.addEventListener("journeyready", restoreSettings);
let openingTime = 4200;
let openingStart;
let openingTimeout;
let restoreTimeout;
let previousView;
let noticeTimeout;
let settingsReturnFocus;

function notify(message, duration = 2200) {
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  notice.className = "notice";
  if (duration) noticeTimeout = setTimeout(() => { notice.className = "sr-only"; }, duration);
}

function updateIcon(button, icon, label, shortcut = "") {
  button.querySelector("use").setAttribute("href", "#" + icon);
  button.setAttribute("aria-label", label);
  button.title = shortcut ? label + " (" + shortcut + ")" : label;
}

function updateSound() {
  updateIcon(sound, audio.enabled ? "volume" : "mute", audio.enabled ? "关闭声音" : "开启声音");
}

function dismissCaption() {
  clearTimeout(openingTimeout);
  openingStart = undefined;
  caption.classList.add("caption-dismissed");
}

function updateOpening(paused) {
  if (clean || still || caption.classList.contains("caption-dismissed")) return;
  const now = performance.now();
  if (openingStart !== undefined) openingTime -= now - openingStart;
  openingStart = undefined;
  clearTimeout(openingTimeout);
  if (openingTime <= 0) {
    dismissCaption();
  } else if (!paused && !document.hidden) {
    openingStart = now;
    openingTimeout = setTimeout(dismissCaption, openingTime);
  }
}

function revealRestore() {
  if (restore.hidden) return;
  restore.classList.add("restore-active");
  clearTimeout(restoreTimeout);
  restoreTimeout = setTimeout(() => restore.classList.remove("restore-active"), 1800);
}

function update(state) {
  if (!state) return;
  if (previousView !== undefined && previousView !== state.view && !state.auto) dismissCaption();
  previousView = state.view;
  updateOpening(state.paused);
  view.value = state.view;
  speed.value = String(state.speed);
  quality.value = state.quality;
  get('sky').value=state.sky;
  updateIcon(pause, state.paused ? "play" : "pause", state.paused ? "继续旅行" : "暂停列车", "空格");
  auto.setAttribute("aria-pressed", String(state.auto));
  get("camera-tip").hidden = state.view !== "free";
  const flying=state.view==='flight';
  get('flight-guide').hidden = !flying;
  get('explore').setAttribute('aria-pressed',String(flying));
  get('explore').querySelector('span').textContent=flying?'回到列车':'自由飞行';
  get('explore').title = (flying?'回到列车':'自由飞行')+' (F)';
  get('twilight').setAttribute('aria-pressed',String(!!state.dusk));
  get('twilight').title=state.dusk?'切换至盛夏 (T)':'切换至落日 (T)';
  get('twilight').setAttribute('aria-label',get('twilight').title);
  get('wind').value=String(Math.round(state.wind*100));
  if (timeMode) timeMode.value = state.timeMode === 'manual' ? (state.period || 'custom') : (state.timeMode || 'live');
  if (timeHour) timeHour.value = String(Math.round((state.manualHour ?? 12) * 60));
  if (timeHour && timeHour.parentElement) timeHour.parentElement.classList.toggle('visible', state.timeMode === 'manual' && (state.period || 'custom') === 'custom');
  audio.setMotion(state);
  if(state.view==='stroll')updateIcon(pause,state.paused?'play':'pause',state.paused?'继续漫步':'暂停漫步','空格');
}

function showSettings(open, returnFocus = true) {
  if (open) {
    settingsReturnFocus = document.activeElement;
    settings.tabIndex = -1;
  }
  settings.hidden = !open;
  settingsButton.setAttribute("aria-expanded", String(open));
  // Focus the dialog itself (tabindex=-1) rather than a control inside it, so
  // opening the panel never swallows F/T/C/digit shortcuts.
  if (open) settings.focus({ preventScroll: true });
  else if (returnFocus && settingsReturnFocus) settingsReturnFocus.focus();
}

function setHidden(hidden, moveFocus = true) {
  if (hidden && !settings.hidden) showSettings(false, false);
  shell.hidden = hidden;
  restore.hidden = !hidden || clean;
  if (hidden) revealRestore();
  else if (moveFocus) get("hide-button").focus();
}

let returnView='coast';
function toggleFlight(){
  if(!window.journey)return;
  const mode=window.journey.getState().view;
  if(mode!=='flight')returnView=['free','harbor','islet','stroll'].includes(mode)?'coast':mode;
  chooseView(mode==='flight'?returnView:'flight');
  document.activeElement?.blur();
}
function toggleDay(){
  if(window.journey)window.journey.setDusk(!window.journey.getState().dusk);
}
get('explore').addEventListener('click',toggleFlight);
get('twilight').addEventListener('click',toggleDay);
get('wind').addEventListener('input',e=>window.journey?.setWind(+e.target.value/100));
document.querySelectorAll('[data-warp]').forEach(el=>el.addEventListener('click',()=>{window.journey?.warp(el.dataset.warp);el.blur()}));
function chooseView(value) {
  const journey = window.journey;
  if (!journey) return;
  dismissCaption();
  journey.setAuto(false);
  journey.setView(value);
  view.blur();
}

async function takePhoto() {
  if (!window.journey) return;
  try {
    const saved = await window.journey.photo();
    notify(saved === false ? "拍照失败，请重试" : "照片已下载");
  } catch {
    notify("拍照失败，请重试");
  }
}

async function toggleAudio() {
  try {
    await audio.setEnabled(!audio.enabled);
  } catch {
    notify("音频暂时无法播放");
  }
  updateSound();
}

function clearMusic() {
  audio.clearMusic();
  music.value = "";
  get("music-info").hidden = true;
  get("music-name").textContent = "";
}

window.addEventListener("journeychange", event => { update(event.detail); saveSettings(); });
// Selects, checkboxes and file pickers release focus as soon as they change, so
// the global shortcuts (F/T/C/G/H/Space...) keep working afterwards. Range
// inputs must keep keyboard focus for arrow-key tuning, so they blur only
// after a pointer interaction finishes.
document.addEventListener("change", event => {
  const el = event.target;
  if (el instanceof Element && el.matches('select, input[type="checkbox"], input[type="file"]')) el.blur();
}, true);
function blurAfterPointer(el) {
  if (!el) return;
  let dragging = false;
  el.addEventListener("pointerdown", () => { dragging = true; });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    if (document.activeElement === el) el.blur();
  };
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", release, true);
  el.addEventListener("change", release);
}
blurAfterPointer(get("wind"));
blurAfterPointer(timeHour);
blurAfterPointer(get("volume-input"));
timeMode?.addEventListener("change", () => { window.journey?.setTimePreset(timeMode.value); timeMode.blur(); });
timeHour?.addEventListener("input", () => window.journey?.setManualHour(Number(timeHour.value) / 60));
clockToggle?.addEventListener("change", () => { clockVisible = clockToggle.checked; applyClockVisible(); clockToggle.blur(); try { localStorage.setItem(CLOCK_KEY, clockVisible ? "1" : "0"); } catch {} });
function clearBoarding(){get("boarding")?.remove()}
window.addEventListener("journeyready",clearBoarding)
window.addEventListener("journeyerror", event => {
  clearBoarding()
  if (!clean) notify(event.detail?.message || "无法渲染旅行风景，请检查浏览器的 WebGL 支持。", 0);
});
update(window.journey?.getState());

document.addEventListener("visibilitychange", () => updateOpening(window.journey?.getState().paused ?? true));
window.addEventListener("pointermove", revealRestore, { passive: true });
window.addEventListener("pointerdown", revealRestore, { passive: true });

get("hide-button").addEventListener("click", () => setHidden(true));
restore.addEventListener("click", () => setHidden(false));
get("photo").addEventListener("click", takePhoto);
sound.addEventListener("click", toggleAudio);
settingsButton.addEventListener("click", () => showSettings(settings.hidden));
get("close-settings").addEventListener("click", () => showSettings(false));
document.addEventListener("pointerdown", event => {
  if (!settings.hidden && !settings.contains(event.target) && !settingsButton.contains(event.target)) {
    showSettings(false, false);
  }
});
pause.addEventListener("click", () => {
  const journey = window.journey;
  if (journey) journey.setPaused(!journey.getState().paused);
});
auto.addEventListener("click", () => {
  const journey = window.journey;
  if (journey) journey.setAuto(!journey.getState().auto);
});
speed.addEventListener("change", () => { window.journey?.setSpeed(Number(speed.value)); speed.blur(); });
get('sky').addEventListener('change',e=>{window.journey?.setSky(e.target.value);e.target.blur()});
const grassPicker=get('grass')
grassPicker.value=String(window.journey?.getGrass?.()??3)
window.addEventListener('journeyready',()=>{grassPicker.value=String(window.journey.getGrass())})
grassPicker.addEventListener('change',()=>{window.journey?.setGrass(+grassPicker.value);grassPicker.blur()})
quality.addEventListener("change", () => { window.journey?.setQuality(quality.value); quality.blur(); });
view.addEventListener("change", () => chooseView(view.value));
get("ambient").addEventListener("change", event => { audio.setAmbient(event.target.checked); event.target.blur(); });
get("volume-input").addEventListener("input", event => audio.setVolume(Number(event.target.value) / 100));
get("clear-music").addEventListener("click", clearMusic);
music.addEventListener("change", async () => {
  const file = music.files[0];
  music.blur();
  if (!file) return;
  try {
    await audio.setMusic(file);
    get("music-name").textContent = file.name;
    get("music-info").hidden = false;
  } catch {
    clearMusic();
    notify("无法播放此音频文件");
  }
  updateSound();
});

window.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (event.key === "Escape" && !settings.hidden) {
    showSettings(false);
    return;
  }
  // Text fields and selects keep their native keys entirely. Checkboxes,
  // ranges and file inputs only keep their own native keys (Space/Enter,
  // arrows/Home/End); global shortcuts like F/T/C/digits still pass through.
  const target = event.target instanceof Element ? event.target : null;
  const textual = target && (target.closest("textarea, [contenteditable]") ||
    (target.matches("input") && !["checkbox", "radio", "range", "button", "file", "submit", "reset"].includes(target.type)));
  if (textual) return;
  const select = target && target.closest("select");
  if (select) {
    // Native select keys stay native; anything else (F/T/C/G/H/P/[ ]/Y/…) passes through,
    // so a select left focused after Esc-cancel or Tab never swallows global shortcuts.
    const nativeSelectKey = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Enter", "Escape", "Space", "Tab"].includes(event.code);
    if (nativeSelectKey) return;
    const ch = event.key.length === 1 ? event.key.toLowerCase() : "";
    if (ch && Array.from(select.options).some(o => (o.textContent || "").trim().toLowerCase().startsWith(ch))) return;
  }
  const nativeKey = target && target.matches("input") && (
    (target.type === "checkbox" && (event.code === "Space" || event.key === "Enter")) ||
    (target.type === "range" && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.code))
  );
  if (nativeKey) return;
  const key = event.key.toLowerCase();
  if (key === 'g'&&window.journey){
    const next=(window.journey.getGrass()+1)%4
    window.journey.setGrass(next)
    notify('草地　'+grassPicker.selectedOptions[0].textContent+'　·　G 切换',1250)
    return
  }
  if (key === 'f') {toggleFlight();return}
  if (key === 't') {toggleDay();return}
  if (key === 'c') {window.journey?.setSky(window.journey.getState().sky==='volume'?'painted':'volume');return}
  if(window.journey?.getState().view==='flight'){
    const dst=Array.from(document.querySelectorAll('[data-warp]')).find(el=>el.dataset.key===key);
    if(dst){ window.journey.warp(dst.dataset.warp); return; }
  }
  if (key === "h") {
    setHidden(!shell.hidden);
    return;
  }
  const journey = window.journey;
  if (!journey) return;
  if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    journey.setPaused(!journey.getState().paused);
  } else if (key === "p") {
    takePhoto();
  } else if (key === "[" || key === "]") {
    const index = views.indexOf(journey.getState().view);
    const direction = key === "[" ? -1 : 1;
    chooseView(views[(index + direction + views.length) % views.length]);
  }
});

if (clean || still) dismissCaption();
if (clean) setHidden(true, false);

// Clear the frame after a moment of uninterrupted viewing.
let idle;
function wake(){
  shell.classList.remove('quiet');
  clearTimeout(idle);
  idle=setTimeout(()=>{
    if(!settings.hidden || shell.querySelector('button:hover,select:hover') || window.journey?.getState().view==='flight')return;
    shell.classList.add('quiet');
  },5500);
}
for (const event of ['pointermove','pointerdown','keydown','journeyready'])window.addEventListener(event,wake);
wake();


import("./src/main.js").catch(error => {
  clearBoarding();
  console.error(error);
  if (!clean) notify("无法启动旅行风景，请确认浏览器支持 WebGL。", 0);
});