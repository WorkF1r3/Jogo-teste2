// Áudio simples e novo: cliques de interface + clima musical do lobby (sintetizado).
import type { Settings } from './store';

class GameAudio {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private settings: Settings | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private planeNodes: { stop(): void } | null = null;
  private heliNodes: { stop(): void; setLevel(level: number): void } | null = null;
  private inMatch = false; // v53: música do lobby não toca na partida
  private activeShots = 0; // v53: teto de vozes de tiro simultâneas

  /** Liga/desliga o clima do lobby conforme entra/sai da partida. */
  setInMatch(v: boolean): void {
    this.inMatch = v;
    if (v) this.stopMusic();
    else this.startMusic();
  }

  apply(s: Settings): void {
    this.settings = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxGain?.gain.setTargetAtTime(s.muted ? 0 : (s.volume / 100) * 0.5, t, 0.05);
    this.musicGain?.gain.setTargetAtTime(s.muted ? 0 : (s.music / 100) * 0.5, t, 0.2);
    // lobby sem zumbido: música ambiente só toca se o jogador deixou ligada
    if (s.muted || s.volume <= 0) { this.planeEngine(false); this.helicopterRotor(false); }
    if (s.muted || s.music <= 0 || this.inMatch) this.stopMusic();
    else this.startMusic();
  }

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -14; limiter.knee.value = 18;
      limiter.ratio.value = 12; limiter.attack.value = 0.002; limiter.release.value = 0.18;
      limiter.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(limiter);
      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(limiter);
      if (this.settings) this.apply(this.settings);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.inMatch) this.startMusic();
  }

  click(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.07);
    g.gain.setValueAtTime(0.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /** Tiro procedural: ruído curto + estalo grave, varia por arma. */
  /**
   * Tiro de verdade sintetizado (original, sem sample de jogo):
   * estalo supersônico + corpo grave + cauda/eco curto + clique mecânico.
   * Cada arma tem perfil próprio. Formato: id | id:sil | id@distancia.
   * Longe = mais baixo e mais abafado. Limitador evita estourar.
   */
  shot(kind: string): void {
    if (!this.ctx || !this.sfxGain || this.settings?.muted || (this.settings && this.settings.volume <= 0)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const [idPart, rest] = kind.split('@');
    const [distPart, panPart] = (rest ?? '').split('#');
    const dist = distPart ? Math.max(0, Number(distPart) || 0) : 0;
    const pan = Math.max(-1, Math.min(1, Number(panPart) || 0));
    // v53: tiroteio com 50 bots não vira centenas de nós/segundo:
    // tiro longe é descartado quando já há vozes demais (o seu sempre toca)
    if ((dist > 25 && this.activeShots >= 8) || (dist > 0 && this.activeShots >= 14)) return;
    this.activeShots += 1;
    window.setTimeout(() => { this.activeShots = Math.max(0, this.activeShots - 1); }, 420);
    const silenced = idPart.endsWith(':sil');
    const base = silenced ? idPart.slice(0, -4) : idPart;
    const P: Record<string, { crack: number; body: number; tail: number; vol: number; mech: number }> = {
      'mini-uzi': { crack: 3900, body: 200, tail: 0.13, vol: 0.42, mech: 0.05 },
      pistola: { crack: 4200, body: 210, tail: 0.16, vol: 0.5, mech: 0.05 },
      smg: { crack: 3600, body: 190, tail: 0.15, vol: 0.46, mech: 0.04 },
      mp5: { crack: 3100, body: 175, tail: 0.16, vol: 0.44, mech: 0.035 },
      mp40: { crack: 2400, body: 145, tail: 0.2, vol: 0.5, mech: 0.07 },
      rifle: { crack: 4800, body: 155, tail: 0.26, vol: 0.62, mech: 0.05 },
      xm8: { crack: 5200, body: 165, tail: 0.24, vol: 0.6, mech: 0.045 },
      escopeta: { crack: 1900, body: 95, tail: 0.42, vol: 0.8, mech: 0.09 },
      sniper: { crack: 5600, body: 120, tail: 0.65, vol: 0.78, mech: 0.06 },
    };
    const prof = P[base] ?? P.rifle;
    const distGain = dist <= 2 ? 1 : Math.max(0.04, 14 / (14 + dist));
    const distCut = dist <= 2 ? 1 : Math.max(0.16, 60 / (60 + dist));
    const vol = prof.vol * distGain * (silenced ? 0.3 : 1);
    const tail = prof.tail * (silenced ? 0.45 : 1) * (1 + Math.min(0.7, dist / 160));
    if (!this.noiseBuffer) {
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.16 * white) / 1.16; // levemente marrom = corpo
        d[i] = white * 0.72 + last * 1.5;
      }
    }
    // v63: direção do tiro no fone (pan) — bot à esquerda soa à esquerda
    let out: AudioNode = this.sfxGain;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan * 0.85;
      panner.connect(this.sfxGain);
      out = panner;
    }
    const noise = (dur: number, type: BiquadFilterType, freq: number, gain: number, when = 0, q = 0.7) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.value = 0.92 + Math.random() * 0.16;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = Math.max(90, freq); f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0001, gain), t + when);
      g.gain.exponentialRampToValueAtTime(0.0001, t + when + dur);
      src.connect(f).connect(g).connect(out);
      src.start(t + when, Math.random() * 0.7);
      src.stop(t + when + dur + 0.03);
    };
    // 1) estalo inicial (o "crack" que faz parecer tiro de verdade)
    noise(0.045, 'highpass', (silenced ? 900 : prof.crack * 0.55) * distCut, vol * (silenced ? 0.25 : 0.95));
    // 2) corpo/explosão do cano
    noise(tail, 'lowpass', (silenced ? 650 : prof.crack) * distCut, vol);
    // 3) eco do ambiente (mais em sniper/escopeta e tiro longe)
    if (!silenced) noise(tail * 1.7, 'bandpass', 620 * distCut + 160, vol * 0.2, 0.055 + dist / 340, 0.5);
    // 4) sub grave no peito
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(prof.body, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + Math.min(0.22, tail));
    og.gain.setValueAtTime(vol * (silenced ? 0.35 : 0.85), t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.26, tail + 0.04));
    osc.connect(og).connect(out);
    osc.start(t); osc.stop(t + 0.3);
    // 5) clique mecânico da arma ciclando
    const mechDelay = base === 'sniper' ? 0.16 : base === 'escopeta' ? 0.13
      : base === 'mp40' ? 0.07 : 0.04;
    noise(0.03, 'bandpass', 2600 * distCut, vol * prof.mech * 3.2, mechDelay, 2.2);
  }

  tone(freq: number, dur = 0.12, type: OscillatorType = 'triangle', vol = 0.4, delay = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Explosão procedural: ruído grave longo + sub-grave. */
  explosion(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dur = 0.85;
    // v53: reusa o buffer de ruído (antes alocava um novo a cada explosão)
    if (!this.noiseBuffer) {
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.16 * white) / 1.16;
        d[i] = white * 0.72 + last * 1.5;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = 0.5; // grave e longo, cara de explosão
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, t);
    filter.frequency.exponentialRampToValueAtTime(70, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(this.sfxGain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.6);
    og.gain.setValueAtTime(0.9, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(og).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.7);
  }

  hit(headshot = false): void { this.tone(headshot ? 1560 : 1180, 0.07, 'square', 0.22); }
  hurt(): void { this.tone(190, 0.16, 'sawtooth', 0.32); }
  pickup(): void { this.tone(740, 0.09, 'triangle', 0.35); this.tone(1100, 0.11, 'triangle', 0.3, 0.07); }
  reload(): void { this.tone(320, 0.06, 'square', 0.18); this.tone(520, 0.06, 'square', 0.18, 0.16); }
  warning(): void { this.tone(880, 0.14, 'square', 0.25); this.tone(880, 0.14, 'square', 0.25, 0.2); }
  victory(): void { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.42, i * 0.16)); }
  defeat(): void { [392, 330, 262].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.36, i * 0.2)); }
  /** Grunhido de infectado: serra grave descendo com vibrato. */
  zombie(): void {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    osc.type = 'sawtooth';
    const base = 82 + Math.random() * 36;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.linearRampToValueAtTime(base * 0.72, t + 0.34);
    osc.frequency.linearRampToValueAtTime(base * 0.92, t + 0.5);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(filter).connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.6);
  }
  /** Aviso grave de nova onda. */
  wave(): void {
    this.tone(98, 0.7, 'sawtooth', 0.3);
    this.tone(147, 0.7, 'triangle', 0.28, 0.12);
    this.tone(196, 0.55, 'triangle', 0.24, 0.3);
  }
  /** Rugido do chefão: sub-grave + serra longa. */
  boss(): void {
    this.tone(55, 1.1, 'sine', 0.65);
    this.tone(73, 0.95, 'sawtooth', 0.3, 0.05);
    this.tone(49, 1.2, 'triangle', 0.4, 0.18);
  }
  revive(): void { [440, 587, 880].forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.34, i * 0.13)); }
  buy(): void { this.tone(988, 0.1, 'square', 0.22); this.tone(1319, 0.16, 'square', 0.2, 0.08); }

  /** Ambiente do lobby: acordes suaves espaçados, sem zumbido contínuo.
   * Antes era um pad grave (serra 110Hz sem parar) que soava como
   * barulho/ruído no lobby — removido. Agora são notas curtas e
   * baixinhas a cada poucos segundos, e só com música ligada. */
  private startMusic(): void {
    if (this.inMatch) return; // v53
    if (!this.ctx || !this.musicGain || this.musicTimer) return;
    if (!this.settings || this.settings.muted || this.settings.music <= 0) return;
    const chords = [
      [261.6, 329.6, 392], [220, 261.6, 329.6],
      [174.6, 220, 261.6], [196, 246.9, 293.7],
    ];
    let step = 0;
    const playChord = (): void => {
      if (!this.ctx || !this.musicGain) return;
      const t = this.ctx.currentTime;
      for (const freq of chords[step % chords.length]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.05, t + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
        osc.connect(g).connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 3);
      }
      step += 1;
    };
    playChord();
    this.musicTimer = setInterval(playChord, 3400);
  }

  /** Motor do avião de salto: ruído grave filtrado + hélice, só no voo.
   * Liga ao decolar e desliga ao pular — nada de zumbido no lobby. */
  planeEngine(on: boolean): void {
    if (!on) {
      this.planeNodes?.stop();
      this.planeNodes = null;
      return;
    }
    if (!this.ctx || !this.sfxGain || this.planeNodes) return;
    if (this.settings?.muted || (this.settings && this.settings.volume <= 0)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (!this.noiseBuffer) {
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.16 * white) / 1.16;
        d[i] = white * 0.72 + last * 1.5;
      }
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 1.2);
    gain.connect(this.sfxGain);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    src.connect(filter).connect(gain);
    src.start(t);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = 82;
    const oscFilter = ctx.createBiquadFilter();
    oscFilter.type = 'lowpass'; oscFilter.frequency.value = 260;
    const oscGain = ctx.createGain(); oscGain.gain.value = 0.05;
    osc.connect(oscFilter).connect(oscGain).connect(gain);
    osc.start(t);
    this.planeNodes = {
      stop: () => {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.25);
        src.stop(now + 1); osc.stop(now + 1);
        window.setTimeout(() => { try { gain.disconnect(); } catch { /* já solto */ } }, 1200);
      },
    };
  }

  /** Rotor do helicóptero: batida grave ritmada + vento, só pilotando.
   * level 0..1 acompanha a rotação do rotor (liga/desliga suave). */
  helicopterRotor(on: boolean, level = 1): void {
    if (!on) {
      this.heliNodes?.stop();
      this.heliNodes = null;
      return;
    }
    if (this.heliNodes) { this.heliNodes.setLevel(level); return; }
    if (!this.ctx || !this.sfxGain) return;
    if (this.settings?.muted || (this.settings && this.settings.volume <= 0)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (!this.noiseBuffer) {
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.16 * white) / 1.16;
        d[i] = white * 0.72 + last * 1.5;
      }
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.connect(this.sfxGain);
    // vento do rotor (ruído filtrado) modulado pela batida das pás
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 520; filter.Q.value = 0.55;
    const chop = ctx.createGain(); chop.gain.value = 0.62;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine'; lfo.frequency.value = 11.5; // batida das pás
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.38;
    lfo.connect(lfoGain).connect(chop.gain);
    src.connect(filter).connect(chop).connect(gain);
    src.start(t); lfo.start(t);
    // motor grave por baixo
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = 68;
    const oscFilter = ctx.createBiquadFilter();
    oscFilter.type = 'lowpass'; oscFilter.frequency.value = 210;
    const oscGain = ctx.createGain(); oscGain.gain.value = 0.4;
    osc.connect(oscFilter).connect(oscGain).connect(gain);
    osc.start(t);
    const setLevel = (lv: number): void => {
      const clamped = Math.max(0, Math.min(1, lv));
      gain.gain.setTargetAtTime(0.02 + clamped * 0.15, ctx.currentTime, 0.18);
      lfo.frequency.setTargetAtTime(4 + clamped * 8.5, ctx.currentTime, 0.25);
      osc.frequency.setTargetAtTime(42 + clamped * 34, ctx.currentTime, 0.25);
    };
    setLevel(level);
    this.heliNodes = {
      setLevel,
      stop: () => {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.22);
        src.stop(now + 0.9); osc.stop(now + 0.9); lfo.stop(now + 0.9);
        window.setTimeout(() => { try { gain.disconnect(); } catch { /* já solto */ } }, 1100);
      },
    };
  }

  /** Estalo do velame abrindo + vento curto. */
  chuteOpen(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.tone(180, 0.16, 'triangle', 0.4);
    this.tone(320, 0.22, 'sine', 0.3, 0.06);
  }

  private stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}

export const audio = new GameAudio();
