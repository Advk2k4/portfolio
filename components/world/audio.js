// All sound in the world is synthesized with Web Audio: no audio files.
// createAudio() returns no-op functions until start() is called from a user gesture.

export function createAudio() {
  let ctx = null
  let master = null
  let engine = null
  let muted = false
  let noiseBuf = null

  const noise = () => {
    if (noiseBuf) return noiseBuf
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    return noiseBuf
  }

  const env = (gain, t, peak, attack, release) => {
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(peak, t + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + release)
  }

  return {
    start() {
      if (ctx) {
        ctx.resume()
        return
      }
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = muted ? 0 : 0.9
      const comp = ctx.createDynamicsCompressor()
      master.connect(comp).connect(ctx.destination)

      // engine: a single-cylinder thump. A low sawtooth growl is gated by a square-wave
      // "firing" pulse whose rate follows the revs, then low-passed.
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 380
      lp.Q.value = 2.5
      const g = ctx.createGain()
      g.gain.value = 0
      const o1 = ctx.createOscillator()
      o1.type = 'sawtooth'
      o1.frequency.value = 48
      const o2 = ctx.createOscillator()
      o2.type = 'triangle'
      o2.frequency.value = 24
      const gate = ctx.createGain()
      gate.gain.value = 0.5
      const lfo = ctx.createOscillator()
      lfo.type = 'square'
      lfo.frequency.value = 5.5
      const lfoAmt = ctx.createGain()
      lfoAmt.gain.value = 0.5
      lfo.connect(lfoAmt).connect(gate.gain)
      o1.connect(gate)
      o2.connect(gate)
      gate.connect(lp).connect(g).connect(master)
      o1.start()
      o2.start()
      lfo.start()
      engine = { o1, o2, lp, g, lfo }
    },
    setMuted(m) {
      muted = m
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05)
    },
    engine(speed, throttle, boost) {
      if (!engine) return
      const t = ctx.currentTime
      const revs = Math.min(1, Math.abs(speed) / 26) + Math.max(0, throttle) * 0.12 + (boost ? 0.15 : 0)
      engine.lfo.frequency.setTargetAtTime(5.5 + revs * 26, t, 0.08) // idle "dug-dug" to a hum
      engine.o1.frequency.setTargetAtTime(44 + revs * 70, t, 0.08)
      engine.o2.frequency.setTargetAtTime(22 + revs * 35, t, 0.08)
      engine.lp.frequency.setTargetAtTime(320 + revs * 900, t, 0.1)
      engine.g.gain.setTargetAtTime(0.11 + Math.min(1, Math.abs(throttle)) * 0.08, t, 0.08)
    },
    hit(strength) {
      if (!ctx || strength < 0.5) return
      const t = ctx.currentTime
      const src = ctx.createBufferSource()
      src.buffer = noise()
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 180 + Math.random() * 220
      bp.Q.value = 0.9
      const g = ctx.createGain()
      env(g, t, Math.min(0.55, 0.06 + strength * 0.05), 0.005, 0.22)
      src.connect(bp).connect(g).connect(master)
      src.start(t, Math.random())
      src.stop(t + 0.3)
    },
    horn() {
      if (!ctx) return
      const t = ctx.currentTime
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1600
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.13, t + 0.02)
      g.gain.setValueAtTime(0.13, t + 0.32)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4)
      lp.connect(g).connect(master)
      for (const f of [392, 494]) {
        const o = ctx.createOscillator()
        o.type = 'square'
        o.frequency.value = f
        o.connect(lp)
        o.start(t)
        o.stop(t + 0.42)
      }
    },
    chime() {
      if (!ctx) return
      const t = ctx.currentTime
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const o = ctx.createOscillator()
        o.type = 'triangle'
        o.frequency.value = f
        const g = ctx.createGain()
        env(g, t + i * 0.09, 0.16, 0.01, 0.45)
        o.connect(g).connect(master)
        o.start(t + i * 0.09)
        o.stop(t + i * 0.09 + 0.5)
      })
    },
    blip(up = true) {
      if (!ctx) return
      const t = ctx.currentTime
      const o = ctx.createOscillator()
      o.type = 'square'
      o.frequency.setValueAtTime(up ? 260 : 520, t)
      o.frequency.exponentialRampToValueAtTime(up ? 620 : 240, t + 0.12)
      const g = ctx.createGain()
      env(g, t, 0.07, 0.005, 0.14)
      o.connect(g).connect(master)
      o.start(t)
      o.stop(t + 0.18)
    },
    whoosh() {
      if (!ctx) return
      const t = ctx.currentTime
      const src = ctx.createBufferSource()
      src.buffer = noise()
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.Q.value = 1.2
      bp.frequency.setValueAtTime(300, t)
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.35)
      const g = ctx.createGain()
      env(g, t, 0.12, 0.05, 0.35)
      src.connect(bp).connect(g).connect(master)
      src.start(t)
      src.stop(t + 0.45)
    },
    cheer() {
      if (!ctx) return
      const t = ctx.currentTime
      // crowd: filtered noise swelling up and away, plus a few voices
      const src = ctx.createBufferSource()
      src.buffer = noise()
      src.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 900
      bp.Q.value = 0.6
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.32, t + 0.35)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6)
      src.connect(bp).connect(g).connect(master)
      src.start(t)
      src.stop(t + 2.7)
      for (let i = 0; i < 6; i++) {
        const o = ctx.createOscillator()
        o.type = 'sawtooth'
        const f0 = 220 + Math.random() * 260
        o.frequency.setValueAtTime(f0, t)
        o.frequency.linearRampToValueAtTime(f0 * 1.25, t + 0.5)
        o.frequency.linearRampToValueAtTime(f0 * 0.9, t + 1.6)
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = 1200
        const vg = ctx.createGain()
        env(vg, t + Math.random() * 0.2, 0.025, 0.2, 1.4)
        o.connect(lp).connect(vg).connect(master)
        o.start(t)
        o.stop(t + 2)
      }
    },
    thud(strength) {
      if (!ctx) return
      const t = ctx.currentTime
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(120, t)
      o.frequency.exponentialRampToValueAtTime(45, t + 0.2)
      const g = ctx.createGain()
      env(g, t, Math.min(0.5, 0.12 + strength * 0.03), 0.005, 0.25)
      o.connect(g).connect(master)
      o.start(t)
      o.stop(t + 0.3)
    },
    dispose() {
      if (ctx) ctx.close()
      ctx = null
      engine = null
    },
  }
}
