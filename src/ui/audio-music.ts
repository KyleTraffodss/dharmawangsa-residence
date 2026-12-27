import type { SoundScene } from './types';

// Original, unmetered ambient harmony. No samples, external assets or
// recognizable melody: a slow, drifting three-note texture generated live.
const VOICINGS: readonly (readonly number[])[] = [
  [130.81, 195.998, 293.665],
  [146.832, 220.0, 329.628],
  [116.541, 174.614, 277.183],
  [138.591, 207.652, 311.127],
];
const DWELL = [11, 13, 10, 14] as const;

export function createMusicAudio(c: AudioContext, out: AudioNode): {
  update(s: SoundScene): void;
  dispose(): void;
} {
  let bus: GainNode | undefined;
  let voices: OscillatorNode[] = [];
  let trims: GainNode[] = [];
  let enabled = false;
  let disposed = false;
  let chord = 0;
  let next = Infinity;

  function start(now: number): void {
    bus = c.createGain();
    bus.gain.value = 0;
    bus.connect(out);
    // Low voice count; a single bank is reused through all mute/toggle cycles.
    voices = VOICINGS[0].map((hz, i) => {
      const voice = c.createOscillator();
      const trim = c.createGain();
      voice.type = i === 0 ? 'triangle' : 'sine';
      voice.frequency.value = hz;
      trim.gain.value = [0.038, 0.032, 0.018][i];
      voice.connect(trim);
      trim.connect(bus!);
      trims.push(trim);
      voice.start(now);
      return voice;
    });
  }

  return {
    update(s: SoundScene): void {
      if (disposed || c.state === 'closed') return;
      const wanted = s.settings.music === true && !s.settings.muted;
      const now = c.currentTime;
      // No oscillators are created until the user explicitly enables music
      // and the parent has already unlocked the audio context by gesture.
      if (!bus && wanted) start(now);
      if (!bus) return;
      if (wanted !== enabled) {
        enabled = wanted;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(wanted ? 0.32 : 0, now, 0.3);
        next = wanted ? now + DWELL[chord] : Infinity;
      }
      if (!enabled || c.state !== 'running' || now < next) return;
      chord = (chord + 1) % VOICINGS.length;
      // Slow continuous glissandi avoid phase resets and loop-boundary clicks.
      voices.forEach((voice, i) => {
        voice.frequency.cancelScheduledValues(now);
        voice.frequency.setTargetAtTime(VOICINGS[chord][i], now, 1.5);
      });
      next = now + DWELL[chord];
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      const now = c.currentTime;
      if (bus && c.state !== 'closed') {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(0, now, 0.025);
      }
      const ownedBus = bus;
      const ownedVoices = voices;
      const ownedTrims = trims;
      let remaining = ownedVoices.length;
      const finish = () => { ownedBus?.disconnect(); };
      ownedVoices.forEach((voice, i) => {
        const release = () => {
          voice.disconnect();
          ownedTrims[i].disconnect();
          if (--remaining === 0) finish();
        };
        if (c.state === 'closed') release();
        else {
          voice.onended = release;
          voice.stop(now + 0.16);
        }
      });
      if (remaining === 0) finish();
      bus = undefined;
      voices = [];
      trims = [];
    },
  };
}