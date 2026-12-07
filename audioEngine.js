// audioEngine.js
import { player } from './player.js';
import { walls } from './walls.js';

const AudioContext = window.AudioContext || window.webkitAudioContext;
export let audioCtx;

export let masterGain;
export let sfxGain;
export let uiGain;
export let convolverNode; 
export let reverbGain; 

export let duckingGain;     
export let fxBypassGain;    
export let criticalFilter;  
let isCriticalState = false;

const buffers = {};
let isInitialized = false;

const SOUND_FILES = {
    rifle_fire: 'assets/audio/rifle_fire.mp3',
    pistol_fire: 'assets/audio/pistol_fire.mp3',
    sniper_fire: 'assets/audio/sniper_fire.mp3',
    rifle_tail: 'assets/audio/rifle_tail.mp3', 
    sniper_tail: 'assets/audio/sniper_tail.mp3',
    hitmarker: 'assets/audio/hitmarker.mp3',
    headshot: 'assets/audio/headshot.mp3',
    footstep: 'assets/audio/footstep.mp3', 
    jump: 'assets/audio/jump.mp3',         
    land: 'assets/audio/land.mp3',         
    reload: 'assets/audio/reload.mp3',
    pistol_reload: 'assets/audio/pistol_reload.mp3', 
    sniper_reload: 'assets/audio/sniper_reload.mp3', 
    menu_ambience: 'assets/audio/menu_ambience.mp3', 
    bounce: 'assets/audio/bounce.mp3',       
    explosion: 'assets/audio/explosion.mp3', 
    smoke: 'assets/audio/smoke.mp3',
    tinnitus: 'assets/audio/tinnitus.mp3',
    casing_drop: 'assets/audio/casing_drop.mp3', 
    ads_in: 'assets/audio/ads_in.mp3',           
    impulse_response: 'assets/audio/impulse_response.wav',
    grappling_impact: 'assets/audio/grappling_impact.mp3',
    grappling_extending: 'assets/audio/grappling_extending.mp3',
    grappling_retracting: 'assets/audio/grappling_retracting.mp3',
    grappling_zip_line: 'assets/audio/grappling_zip_line.mp3',
    shield_deploy: 'assets/audio/shield_deploy.mp3',
    
    // NEU: Tür Sounds (Leises Öffnen, hartes Schließen und Kick-Bruch)
    door_open: 'assets/audio/door_open.mp3',
    door_close: 'assets/audio/door_close.mp3',
    door_kick: 'assets/audio/door_kick.mp3'
};

let activeAmbience = null;
const activeLoops = {}; 

export function startLoopingSound(id, name, volume = 0.5) {
    if (!isInitialized || !buffers[name] || activeLoops[id]) return;
    const source = audioCtx.createBufferSource();
    source.buffer = buffers[name];
    source.loop = true;
    
    const gainNode = audioCtx.createGain();
    gainNode.gain.value = volume;
    
    source.connect(gainNode);
    gainNode.connect(sfxGain); 
    source.start(0);
    
    activeLoops[id] = { source, gainNode };
}

export function stopLoopingSound(id) {
    if (activeLoops[id]) {
        const loop = activeLoops[id];
        loop.gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
        setTimeout(() => { if (loop.source) loop.source.stop(); }, 500);
        delete activeLoops[id];
    }
}

export function playAmbience(name, volume = 0.4) {
    if (!isInitialized) return;
    
    if (!buffers[name]) {
        setTimeout(() => playAmbience(name, volume), 150);
        return;
    }
    
    if (activeAmbience) stopAmbience(); 

    const source = audioCtx.createBufferSource();
    source.buffer = buffers[name];
    source.loop = true; 

    const gainNode = audioCtx.createGain();
    gainNode.gain.value = volume;

    source.connect(gainNode);
    gainNode.connect(uiGain); 
    source.start(0);
    
    activeAmbience = { source, gainNode };
}

export function stopAmbience() {
    if (activeAmbience) {
        activeAmbience.gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.5);
        setTimeout(() => {
            if (activeAmbience && activeAmbience.source) {
                activeAmbience.source.stop();
                activeAmbience = null;
            }
        }, 2000);
    }
}

export function initAudio() {
    if (isInitialized) return;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5; 
    masterGain.connect(audioCtx.destination);

    fxBypassGain = audioCtx.createGain();
    fxBypassGain.connect(masterGain);

    criticalFilter = audioCtx.createBiquadFilter();
    criticalFilter.type = 'lowpass';
    criticalFilter.frequency.value = 24000; 
    criticalFilter.connect(masterGain);

    duckingGain = audioCtx.createGain();
    duckingGain.connect(criticalFilter);

    sfxGain = audioCtx.createGain();
    sfxGain.connect(duckingGain);

    uiGain = audioCtx.createGain();
    uiGain.connect(masterGain);

    convolverNode = audioCtx.createConvolver();
    reverbGain = audioCtx.createGain();
    reverbGain.gain.value = 0.3; 
    convolverNode.connect(reverbGain);
    reverbGain.connect(duckingGain);

    for (const [name, url] of Object.entries(SOUND_FILES)) {
        loadSound(name, url);
    }

    isInitialized = true;
}

async function loadSound(name, url) {
    try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
        buffers[name] = audioBuffer;
        
        if (name === 'impulse_response') convolverNode.buffer = audioBuffer;
    } catch (e) {
        console.warn(`Audio Asset fehlt: ${url}`);
    }
}

export function setCriticalHealthState(isCritical) {
    if (!isInitialized) return;
    if (isCritical === isCriticalState) return;
    isCriticalState = isCritical;

    const now = audioCtx.currentTime;
    criticalFilter.frequency.cancelScheduledValues(now);
    
    if (isCritical) {
        criticalFilter.frequency.setTargetAtTime(350, now, 0.3);
    } else {
        criticalFilter.frequency.setTargetAtTime(24000, now, 0.3);
    }
}

export function triggerExplosionDucking(distToPlayer) {
    if (!isInitialized) return;
    
    const maxDuckingDist = 1200; 
    if (distToPlayer > maxDuckingDist) return;

    const duckRatio = distToPlayer / maxDuckingDist;
    const duckFactor = Math.max(0.01, duckRatio * duckRatio); 
    
    const now = audioCtx.currentTime;
    duckingGain.gain.cancelScheduledValues(now);
    
    duckingGain.gain.setTargetAtTime(duckFactor, now, 0.015);
    duckingGain.gain.setTargetAtTime(1.0, now + 0.3, 1.5);
}

function checkAudioOcclusion(x1, y1, x2, y2) {
    const dist = Math.hypot(y2 - y1, x2 - x1);
    const steps = Math.ceil(dist / 10);
    if (steps === 0) return false;
    const dx = (x2 - x1) / steps;
    const dy = (y2 - y1) / steps;
    let cx = x1; let cy = y1;
    
    for (let i = 0; i < steps; i++) {
        cx += dx; cy += dy;
        for (const w of walls) {
            if (!w.isLow && w.type !== 'window') { 
                if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) { return true; }
            }
        }
    }
    return false;
}

export function playSound(name, x = null, y = null, options = {}) {
    if (!isInitialized || !buffers[name]) return;

    const {
        volume = 1.0,
        pitch = 1.0,
        pitchRandomness = 0.0, 
        isUI = false,
        maxDist = 1500,
        useReverb = false,
        bypassDucking = false 
    } = options;

    const source = audioCtx.createBufferSource();
    source.buffer = buffers[name];
    
    const randomPitch = pitch + (Math.random() * pitchRandomness * 2 - pitchRandomness);
    source.playbackRate.value = randomPitch;

    const gainNode = audioCtx.createGain();
    let targetBus = isUI ? uiGain : (bypassDucking ? fxBypassGain : sfxGain);
    
    if (x !== null && y !== null) {
        const dist = Math.hypot(player.y - y, player.x - x);
        if (dist > maxDist) return;

        if (dist > 800 && (name === 'rifle_fire' || name === 'sniper_fire')) {
            const tailName = name === 'rifle_fire' ? 'rifle_tail' : 'sniper_tail';
            if (buffers[tailName]) {
                const tailSource = audioCtx.createBufferSource();
                tailSource.buffer = buffers[tailName];
                const tailGain = audioCtx.createGain();
                
                let tailVol = (dist / maxDist) * 0.8; 
                tailGain.gain.value = tailVol;
                
                const tailPanner = audioCtx.createStereoPanner();
                let panValue = dist === 0 ? 0 : ((x - player.x) / dist) * 1.5;
                tailPanner.pan.value = Math.max(-1, Math.min(1, panValue));
                
                const tailFilter = audioCtx.createBiquadFilter();
                tailFilter.type = 'lowpass';
                tailFilter.frequency.value = 350; 
                
                tailSource.connect(tailFilter);
                tailFilter.connect(tailPanner);
                tailPanner.connect(sfxGain);
                tailSource.start(0);
            }
        }

        let distVol = Math.max(0, 1.0 - (dist / maxDist));
        gainNode.gain.value = volume * distVol;

        const panner = audioCtx.createStereoPanner();
        const dx = x - player.x;
        
        let panValue = dist === 0 ? 0 : (dx / dist) * 1.5;
        panner.pan.value = Math.max(-1, Math.min(1, panValue));

        let isOccluded = false;
        if (dist > 50) { isOccluded = checkAudioOcclusion(player.x, player.y, x, y); }

        if (isOccluded) {
            const filter = audioCtx.createBiquadFilter();
            filter.type = 'lowpass'; filter.frequency.value = 600; 
            source.connect(filter); filter.connect(panner); panner.connect(gainNode);
            
            if (useReverb && convolverNode && convolverNode.buffer) {
                const revFilter = audioCtx.createBiquadFilter();
                revFilter.type = 'lowpass'; revFilter.frequency.value = 600;
                source.connect(revFilter); revFilter.connect(convolverNode);
            }
        } else {
            source.connect(panner); panner.connect(gainNode);
            if (useReverb && convolverNode && convolverNode.buffer) { source.connect(convolverNode); }
        }
    } else {
        gainNode.gain.value = volume;
        source.connect(gainNode);
    }

    gainNode.connect(targetBus);
    source.start(0);
}