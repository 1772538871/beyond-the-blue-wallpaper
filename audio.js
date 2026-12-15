export function createSound() {
  let context, master, environment, railPulse, railGate, trackUrl;
  let enabled = false;
  let ambient = true;
  let volume = 0.6;
  let speed = 1;
  let paused = false;
  const track = new Audio();
  track.loop = true;
  track.preload = "metadata";

  function gain() {
    return context.createGain();
  }

  function filter(type, cutoff, q = 0.7) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = cutoff;
    node.Q.value = q;
    return node;
  }

  function modulate(parameter, frequency, amplitude, type = "sine") {
    const oscillator = context.createOscillator();
    const depth = gain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    depth.gain.value = amplitude;
    oscillator.connect(depth).connect(parameter);
    oscillator.start();
    return oscillator;
  }

  function initialize() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    master = gain();
    master.gain.value = 0;
    master.connect(context.destination);
    environment = gain();
    environment.connect(master);

    const noise = context.createBuffer(1, 4 * context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let index = 0; index < data.length; index++) data[index] = 2 * Math.random() - 1;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;

    const wind = filter("lowpass", 410);
    const windGain = gain();
    windGain.gain.value = 0.28;
    source.connect(wind).connect(windGain).connect(environment);
    modulate(wind.frequency, 0.23, 145);

    const surf = filter("bandpass", 270, 0.38);
    const surfGain = gain();
    surfGain.gain.value = 0.18;
    source.connect(surf).connect(surfGain).connect(environment);
    modulate(surfGain.gain, 0.14, 0.17);

    const wheel = filter("bandpass", 138, 1);
    const wheelGain = gain();
    wheelGain.gain.value = 0.1;
    railGate = gain();
    source.connect(wheel).connect(wheelGain).connect(railGate).connect(environment);
    railPulse = modulate(wheelGain.gain, 1.8, 0.071, "triangle");
    source.start();
  }

  function syncMotion() {
    if (!context) return;
    const now = context.currentTime;
    railPulse.frequency.setTargetAtTime(paused ? 0 : 1.8 * speed, now, .1);
    railGate.gain.setTargetAtTime(paused ? 0 : 1, now, .1);
  }

  function syncVolume() {
    if (context) {
      const now = context.currentTime;
      master.gain.setTargetAtTime(enabled ? volume : 0, now, .07);
      environment.gain.setTargetAtTime(ambient ? 1 : 0, now, .08);
    }
    track.volume = volume * 0.77;
  }

  async function setEnabled(value) {
    enabled = value;
    if (enabled) {
      if (!context) initialize();
      context?.resume().catch(() => {});
    }
    syncVolume();
    syncMotion();
    if (enabled && trackUrl) await track.play();
    else track.pause();

  }

  function clearMusic() {
    if (!trackUrl) return;
    track.pause();
    track.removeAttribute("src");
    track.load();
    URL.revokeObjectURL(trackUrl);
    trackUrl = undefined;
  }

  return {
    get enabled() { return enabled; },
    setEnabled,
    setAmbient(value) {
      ambient = value;
      syncVolume();
    },
    setVolume(value) {
      volume = value;
      syncVolume();
    },
    setMotion(state) {
      speed = state.speed;
      paused = state.paused;
      syncMotion();
    },
    async setMusic(file) {
      clearMusic();
      trackUrl = URL.createObjectURL(file);
      track.src = trackUrl;
      await setEnabled(true);
    },
    clearMusic,
  };
}
