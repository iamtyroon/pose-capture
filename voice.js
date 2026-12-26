// Spoken guidance plus a beep fallback.
//
// Why the old voice often stayed silent on Android Chrome:
//  1. speechSynthesis.cancel() immediately followed by speak() can silently drop the new line.
//  2. getVoices() is empty until 'voiceschanged' fires, so no English voice was chosen.
//  3. Chrome can garbage-collect an utterance before it plays unless a reference is kept.
//  4. Speech can get stuck "paused" after the tab is hidden; nothing called resume().
//  5. Some phones (Vivo/iQOO included) default to a text-to-speech engine with no English voice,
//     or none at all. Nothing detected this, so the app just looked silent.
// This module fixes 1-4, detects 5 (no 'start' event = no engine), and falls back to beeps.

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
const live = new Set();          // keeps utterances alive until they finish (Chrome GC bug)
let voice = null, voicesLoaded = false, voicesTried = false, works = null, enabled = true, chain = Promise.resolve(), generation = 0;
let audio = null;
const listeners = new Set();

export const voiceState = () => ({supported: !!synth, voice: voice ? voice.name : null, voicesLoaded, works, enabled});
export function onVoiceChange(fn){listeners.add(fn);fn(voiceState());}
const emit = () => listeners.forEach(fn => fn(voiceState()));
export function retryVoiceCheck(){works = null; emit();}
export function setVoiceEnabled(on){enabled = !!on; if(!on) stopSpeech(); emit();}

function pickVoice(){
  if(!synth) return null;
  const all = synth.getVoices() || [];
  if(all.length) voicesLoaded = true;
  const en = all.filter(v => /^en([-_]|$)/i.test(v.lang || ''));
  const score = v => (/google/i.test(v.name) ? 4 : 0) + (/en[-_](US|GB)/i.test(v.lang) ? 2 : 0) + (v.localService ? 1 : 0) + (v.default ? 1 : 0);
  voice = en.sort((a, b) => score(b) - score(a))[0] || null;
  emit();
  return voice;
}
if(synth){pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice);}

export function loadVoices(timeout = 2500){
  if(!synth) return Promise.resolve(null);
  if(pickVoice() || voicesTried) return Promise.resolve(voice);
  voicesTried = true;
  return new Promise(resolve => {
    const done = () => {clearInterval(poll); clearTimeout(t); resolve(pickVoice());};
    const poll = setInterval(() => {if(synth.getVoices().length) done();}, 150);
    const t = setTimeout(done, timeout);
  });
}

// Call synchronously inside a tap/click handler. Unlocks speech and audio on mobile browsers.
export function unlock(){
  try{
    if(!audio){const AC = window.AudioContext || window.webkitAudioContext; if(AC) audio = new AC();}
    audio?.resume?.();
  }catch{}
  if(!synth) return;
  try{
    synth.resume();
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0; u.lang = 'en-US';
    live.add(u); u.onend = u.onerror = () => live.delete(u);
    synth.speak(u);
  }catch{}
}

export function stopSpeech(){
  generation++;
  chain = Promise.resolve();
  try{synth?.cancel();}catch{}
}

function sayOne(text, gen){
  return new Promise(resolve => {
    if(!synth || gen !== generation){resolve(); return;}
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang || 'en-US'; if(voice) u.voice = voice; u.rate = 1; u.pitch = 1; u.volume = 1;
    let started = false, finished = false;
    const finish = () => {if(finished) return; finished = true; clearTimeout(noStart); clearTimeout(cap); live.delete(u); resolve();};
    u.onstart = () => {started = true; if(works !== true){works = true; emit();}};
    u.onend = finish;
    // An error before speech starts (e.g. 'synthesis-failed', 'voice-unavailable') means no usable engine.
    u.onerror = e => {if(!started && !['interrupted', 'canceled'].includes(e?.error) && works !== true){works = false; emit();} finish();};
    // If speech never starts, the phone has no working engine/voice: switch to beeps.
    const noStart = setTimeout(() => {if(!started){if(works !== true){works = false; emit();} try{synth.cancel();}catch{} finish();}}, 4000);
    // Android sometimes never fires onend; cap by text length.
    const cap = setTimeout(finish, 2500 + text.length * 95);
    live.add(u);
    try{synth.resume(); synth.speak(u);}catch{finish();}
  });
}

const sentences = text => String(text).match(/[^.!?]+[.!?]*/g)?.map(s => s.trim()).filter(Boolean) || [];

// speak(text) queues; speak(text, {interrupt:true}) replaces whatever is playing.
export async function speak(text, {interrupt = true} = {}){
  if(!enabled || !text) return;
  if(!synth || works === false){beep(660, .12); return;}
  if(interrupt){
    const wasBusy = synth.speaking || synth.pending;
    stopSpeech();
    // Give Chrome a moment after cancel(), otherwise the next line can be dropped.
    if(wasBusy) await new Promise(r => setTimeout(r, 120));
  }
  if(!voicesLoaded && !voicesTried) await loadVoices(1500);
  const gen = generation;
  const run = chain.then(async () => {for(const s of sentences(text)){if(gen !== generation) return; await sayOne(s, gen);}});
  chain = run.catch(() => {});
  return run;
}

export function isSpeaking(){return !!synth && (synth.speaking || synth.pending);}

export function beep(freq = 880, dur = .09, vol = .25){
  if(!enabled || !audio) return;
  try{
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur + .02);
  }catch{}
}
export const shutter = () => {beep(1400, .05, .3); setTimeout(() => beep(900, .08, .25), 70);};

// Keep Chrome's speech from staying paused after the tab was hidden.
document.addEventListener('visibilitychange', () => {if(!document.hidden){try{synth?.resume(); audio?.resume?.();}catch{}}});
