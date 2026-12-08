// An original eight-bar harbor loop and short game cues, synthesized in the browser.
const melody = [
  [76,null,74,71,69,null,71,74], [76,79,78,76,74,null,71,null],
  [72,null,71,69,67,null,69,72], [74,76,74,71,69,null,67,null],
  [71,null,74,76,79,null,76,74], [72,76,79,81,79,null,76,null],
  [74,null,71,69,71,null,74,76], [74,71,69,67,67,null,null,null],
]
const harmony = [[48,55,59,64],[47,54,57,62],[45,52,55,60],[43,50,53,59],
  [43,50,55,59],[45,52,57,60],[47,54,57,62],[43,50,55,59]]
const cues = {
  roll: [[51,0,.08],[55,.11,.06],[53,.21,.08]],
  dice: [[67,0,.065],[71,.07,.09]],
  step: [[57,0,.052]],
  buy: [[67,0,.12],[71,.075,.12],[74,.15,.18]],
  build: [[48,0,.09],[53,.15,.10],[60,.28,.16],[69,.43,.18]],
  sell: [[53,0,.11],[45,.105,.16],[34,.22,.25]],
  pay: [[57,0,.12],[52,.10,.16]],
  win: [[67,0,.2],[71,.14,.2],[74,.28,.2],[79,.42,.5]],
}
export function createSound() {
  let context, bgmGain, sfxGain, enabled = true, track = false, timer, step = 0, next = 0
  function note(bus, midi, t, length, volume, type) {
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.type = type
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12)
    envelope.gain.setValueAtTime(.0001,t)
    envelope.gain.exponentialRampToValueAtTime(volume,t+.012)
    envelope.gain.exponentialRampToValueAtTime(.0001,t+length)
    oscillator.connect(envelope)
    envelope.connect(bus)
    oscillator.start(t)
    oscillator.stop(t+length+.02)
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
  }
  function schedule() {
    if (!track || !enabled || context?.state !== 'running') return
    if (next < context.currentTime) next = context.currentTime + .03
    while (next < context.currentTime + .2) {
      const bar = Math.floor(step / 8)
      const beat = step % 8
      const lead = melody[bar][beat]
      if (lead !== null) note(bgmGain,lead,next,.26,.07,'sine')
      const chord = harmony[bar]
      if (beat === 0 || beat === 4) note(bgmGain,chord[0],next,.40,.07,'triangle')
      if (beat % 2 === 1) note(bgmGain,chord[1+((beat+1)/2)%3],next,.2,.032,'sine')
      step = (step+1) % 64
      next += 60/104/2
    }
  }
  function sync() {
    if (!context) return
    clearInterval(timer)
    const shouldPlay = track && enabled
    bgmGain.gain.setTargetAtTime(shouldPlay ? .62 : .0001,context.currentTime,.06)
    sfxGain.gain.setTargetAtTime(enabled ? .55 : .0001,context.currentTime,.025)
    if (shouldPlay) {
      next = Math.max(context.currentTime+.035,next)
      timer = setInterval(schedule,85)
      schedule()
    }
  }
  function unlock() {
    try {
      const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext
      if (!Audio) return
      if (!context) {
        context = new Audio()
        bgmGain = context.createGain()
        sfxGain = context.createGain()
        bgmGain.connect(context.destination)
        sfxGain.connect(context.destination)
        sync()
      }
      if (context.state === 'suspended') context.resume().catch(()=>{})
    } catch { /* Audio is optional. */ }
  }
  return {
    unlock,
    music(value) { if (track !== value) { track = value; sync() } },
    mute(value) { if (enabled === value) { enabled = !value; sync() } },
    play(name) {
      if (!enabled || context?.state !== 'running') return
      for (const [pitch, delay, length] of cues[name] ?? []) {
        note(sfxGain,pitch,context.currentTime+.008+delay,length,name === 'step' ? .04 : .14,
          ['roll','sell','build','step'].includes(name) ? 'triangle' : 'sine')
      }
    }
  }
}
