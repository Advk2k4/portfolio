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

      // engine: two detuned oscillators through a low-pass filter
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 700
      const g = ctx.createGain()
      g.gain.value = 0
      const o1 = ctx.createOscillator()
      o1.type = 'sawtooth'
      const o2 = ctx.createOscillator()
      o2.type = 'square'
      o1.frequency.value = 50
      o2.frequency.value = 100
      const g2 = ctx.createGain()
      g2.gain.value = 0.35
      o1.connect(lp)
      o2.connect(g2).connect(lp)
      lp.connect(g).connect(master)
      o1.start()
      o2.start()
      engine = { o1, o2, lp, g }
    },
    setMuted(m) {
      muted = m
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05)
    },
    engine(speed, throttle, boost) {
      if (!engine) return
      const t = ctx.currentTime
      const f = 46 + Math.abs(speed) * 7 + (boost ? 18 : 0)
      engine.o1.frequency.setTargetAtTime(f, t, 0.06)
      engine.o2.frequency.setTargetAtTime(f * 2.01, t, 0.06)
      engine.lp.frequency.setTargetAtTime(500 + Math.abs(speed) * 60 + (boost ? 600 : 0), t, 0.08)
      engine.g.gain.setTargetAtTime(0.025 + Math.min(1, Math.abs(throttle)) * 0.045 + Math.min(0.03, Math.abs(speed) * 0.002), t, 0.08)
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
    dispose() {
      if (ctx) ctx.close()
      ctx = null
      engine = null
    },
  }
}
