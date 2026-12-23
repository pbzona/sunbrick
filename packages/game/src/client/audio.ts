import type { WeatherKind } from '../economy';

const MUTE_STORE = 'sunbrick-audio-muted';

export class DesertAudio {
 private ctx: AudioContext | null = null;
 private master: GainNode | null = null;
 private windGain: GainNode | null = null;
 private windFilter: BiquadFilterNode | null = null;
 private waterGain: GainNode | null = null;
 private muted = false;

 constructor(private readonly disableStorage = false) {
  if (!disableStorage) {
   try {
    this.muted = localStorage.getItem(MUTE_STORE) === '1';
   } catch {
    /* optional storage */
   }
  }
 }

 isMuted() {
  return this.muted;
 }

 setMuted(next: boolean) {
  this.muted = next;
  if (!this.disableStorage) {
   try {
    localStorage.setItem(MUTE_STORE, next ? '1' : '0');
   } catch {
    /* optional storage */
   }
  }
  if (this.master && this.ctx) {
   this.master.gain.setTargetAtTime(next ? 0 : 0.7, this.ctx.currentTime, 0.06);
  }
 }

 toggleMute() {
  this.setMuted(!this.muted);
  if (!this.muted) this.unlock();
  return this.muted;
 }

 unlock() {
  if (this.muted || typeof window === 'undefined') return;
  const Ctor =
   window.AudioContext ||
   (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  try {
   if (!this.ctx) {
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.7;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    this.setupAmbience(ctx, master);
   }
   if (this.ctx.state === 'suspended') {
    void this.ctx.resume().catch(() => {});
   }
  } catch {
   /* headless or blocked audio */
  }
 }

 private setupAmbience(ctx: AudioContext, master: GainNode) {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Pink-ish noise for warm, non-fatiguing desert air and distant water.
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
   const w = Math.random() * 2 - 1;
   b0 = 0.997 * b0 + w * 0.029;
   b1 = 0.985 * b1 + w * 0.032;
   b2 = 0.95 * b2 + w * 0.048;
   data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.015) * 1.4));
  }

  const windSrc = ctx.createBufferSource();
  windSrc.buffer = buf;
  windSrc.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 260;
  windFilter.Q.value = 1.4;
  const windGain = ctx.createGain();
  windGain.gain.value = 0;
  windSrc.connect(windFilter).connect(windGain).connect(master);
  windSrc.start();
  this.windFilter = windFilter;
  this.windGain = windGain;

  const waterSrc = ctx.createBufferSource();
  waterSrc.buffer = buf;
  waterSrc.loop = true;
  const waterFilter = ctx.createBiquadFilter();
  waterFilter.type = 'bandpass';
  waterFilter.frequency.value = 920;
  waterFilter.Q.value = 2.6;
  const waterGain = ctx.createGain();
  waterGain.gain.value = 0;
  waterSrc.connect(waterFilter).connect(waterGain).connect(master);
  waterSrc.start();
  this.waterGain = waterGain;
 }

 updateAmbience(active: boolean, weather: WeatherKind, riverFlowing: boolean) {
  if (!this.ctx || !this.windGain || !this.windFilter || !this.waterGain) return;
  const now = this.ctx.currentTime;
  const on = active && !this.muted;
  const windVol = !on ? 0 : weather === 'sandstorm' ? 0.065 : weather === 'cold' ? 0.035 : 0.022;
  const windFreq = weather === 'sandstorm' ? 430 : weather === 'cold' ? 320 : 240;
  const waterVol = !on || !riverFlowing ? 0 : 0.018;
  this.windGain.gain.setTargetAtTime(windVol, now, 0.35);
  this.windFilter.frequency.setTargetAtTime(windFreq, now, 0.45);
  this.waterGain.gain.setTargetAtTime(waterVol, now, 0.35);
 }

 playPlace() {
  if (this.muted) return;
  this.unlock();
  if (!this.ctx || !this.master) return;
  const now = this.ctx.currentTime;
  const osc = this.ctx.createOscillator();
  const gain = this.ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(155, now);
  osc.frequency.exponentialRampToValueAtTime(72, now + 0.085);
  gain.gain.setValueAtTime(0.11, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
  osc.connect(gain).connect(this.master);
  osc.start(now);
  osc.stop(now + 0.1);
 }

 playPath() {
  if (this.muted) return;
  this.unlock();
  if (!this.ctx || !this.master) return;
  const now = this.ctx.currentTime;
  const osc = this.ctx.createOscillator();
  const gain = this.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(270 + Math.random() * 35, now);
  osc.frequency.exponentialRampToValueAtTime(150, now + 0.045);
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.05);
  osc.connect(gain).connect(this.master);
  osc.start(now);
  osc.stop(now + 0.055);
 }

 playRemove() {
  if (this.muted) return;
  this.unlock();
  if (!this.ctx || !this.master) return;
  const now = this.ctx.currentTime;
  const osc = this.ctx.createOscillator();
  const gain = this.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(185, now);
  osc.frequency.exponentialRampToValueAtTime(92, now + 0.075);
  gain.gain.setValueAtTime(0.075, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);
  osc.connect(gain).connect(this.master);
  osc.start(now);
  osc.stop(now + 0.085);
 }

 playComplete() {
  if (this.muted) return;
  this.unlock();
  if (!this.ctx || !this.master) return;
  const now = this.ctx.currentTime;
  for (const [i, freq] of [392, 523.25].entries()) {
   const t = now + i * 0.075;
   const osc = this.ctx.createOscillator();
   const gain = this.ctx.createGain();
   osc.type = 'triangle';
   osc.frequency.setValueAtTime(freq, t);
   gain.gain.setValueAtTime(0.055, t);
   gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
   osc.connect(gain).connect(this.master);
   osc.start(t);
   osc.stop(t + 0.17);
  }
 }
}
