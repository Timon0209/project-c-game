// main.js
import { setupInput, mouse, keyMap, keys, isActionPressed, clearKeys } from './input.js';
import { updateCamera, camera } from './camera.js';
import { updatePlayer, player, resetPlayer } from './player.js';
import { drawPlayer, drawOtherPlayer, drawGrappleRope, drawZipline } from './playerRenderer.js';
import { drawMap, drawOverhead } from './map.js';
import { shoot, updateProjectiles, drawProjectiles, reload, cancelReload, getAmmo, getIsReloading, getReloadProgress, resetAmmo, addForeignTracer, getCurrentSpread, hitmarkers, wallHoles, getBarrelPosition, clearProjectiles } from './projectiles.js';
import { throwGrenade, updateGrenades, drawGrenades, resetGrenades, throwForeignGrenade, explosions, smokeClouds, fireZones } from './grenades.js';
import { meleeAttack, updateMelee, drawMelee, resetMelee, addForeignSlash, PUNCH_DURATION } from './melee.js';
import { shield, drawShield } from './shield.js';
import { drawVision } from './vision.js';
import { state } from './state.js';
import { assets, loadAssets } from './assets.js';
import { initUI, setTerminalPrompt, updateTerminalHUD, showDeathScreen } from './ui.js';
import { GAME_CONFIG, WEAPONS } from './config.js';
import { distToSegment, pointInPolygon } from './utils.js';
import { MAPS } from './maps.js';
import { drawWalls, drawParallaxBars, drawParallaxWalls, drawParallaxLowWalls, drawParallaxDoors, walls, loadMap, currentMapWidth, currentMapHeight, interactables, drawInteractables, damageWall, drawElevations, elevations, hackZones, drawBomb } from './walls.js';
import { initAudio, playSound, setCriticalHealthState, startLoopingSound, stopLoopingSound } from './audioEngine.js';
// Oben in main.js ersetzen:
import { drawHUD, drawOverlays, drawMinimap } from './hud.js';

if (!keyMap.sprint) keyMap.sprint = ['control'];
loadAssets();

const socket = io();
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scopeCanvas = document.createElement("canvas");
const scopeCtx = scopeCanvas.getContext("2d");

ctx.imageSmoothingEnabled = false; scopeCtx.imageSmoothingEnabled = false;

player.muzzleFlash = 0;
let ignoreDeathSyncUntil = 0;
let damageIndicators = [];
const C4_SCALE = 2;
const BLOOD_ANGLE_OFFSET = 0;
const MAX_BLOOD_DECALS = 80;
const BLOOD_LIFETIME = 20;
const BLOOD_FADE_DURATION = 2;
const BLOOD_AIR_DURATION = 0.2;

let bloodDecals = [];
let lastShotHit = {};
let pendingBlood = {};
let lastLocalBlood = {};

function isTargetDead(id) {
    if (!id) return true;
    if (id === socket.id) return state.isDead;
    return !state.serverPlayers[id] || state.serverPlayers[id].isDead;
}

function spawnBlood(x, y, angle = null, count = 2, targetId = null) {
    const directional = angle !== null && angle !== undefined;
    for (let i = 0; i < count; i++) {
        const sprayAngle = directional
            ? angle + (Math.random() - 0.5) * 0.45
            : Math.random() * Math.PI * 2;
        const speed = directional ? (160 + Math.random() * 190) : (40 + Math.random() * 70);
        const startOffset = directional ? (4 + Math.random() * 6) : (Math.random() * 6);

        bloodDecals.push({
            x: x + Math.cos(sprayAngle) * startOffset,
            y: y + Math.sin(sprayAngle) * startOffset,
            vx: Math.cos(sprayAngle) * speed,
            vy: Math.sin(sprayAngle) * speed,
            angle: sprayAngle + BLOOD_ANGLE_OFFSET,
            scale: 1.5 + Math.random() * 0.8,
            variant: Math.floor(Math.random() * 3),
            alpha: 0.78 + Math.random() * 0.2,
            age: 0,
            airDuration: BLOOD_AIR_DURATION,
            targetId
        });
        if (bloodDecals.length > MAX_BLOOD_DECALS) bloodDecals.shift();
    }
}

function updateBlood() {
    const dt = TICK_INTERVAL / 1000;
    const damp = Math.pow(0.0008, dt);
    for (let i = bloodDecals.length - 1; i >= 0; i--) {
        const b = bloodDecals[i];
        b.age += dt;
        if (b.age >= BLOOD_LIFETIME) {
            bloodDecals.splice(i, 1);
            continue;
        }

        if (Math.abs(b.vx) > 2 || Math.abs(b.vy) > 2) {
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.vx *= damp;
            b.vy *= damp;
        } else {
            b.vx = 0;
            b.vy = 0;
        }
    }

    const now = Date.now();
    for (const id in pendingBlood) {
        if (now - pendingBlood[id].time > 90) {
            const pb = pendingBlood[id];
            spawnBlood(pb.x, pb.y, null, pb.count, id);
            delete pendingBlood[id];
        }
    }
}

function drawAirborneBlood(ctx, targetId, px, py, playerScale) {
    if (!assets || assets.loaded !== assets.total || bloodDecals.length === 0) return;
    const bloodImages = [assets.images.blood1, assets.images.blood2, assets.images.blood3];

    for (const b of bloodDecals) {
        if (b.targetId !== targetId || b.age >= b.airDuration) continue;

        const img = bloodImages[b.variant];
        if (!img) continue;

        const progress = b.age / b.airDuration;
        const curScale = b.scale * (0.75 + 0.25 * progress);
        const w = Math.round(img.width * curScale);
        const h = Math.round(img.height * curScale);

        ctx.save();
        ctx.scale(1 / playerScale, 1 / playerScale);
        ctx.globalAlpha = b.alpha;
        ctx.translate(Math.round(b.x - px), Math.round(b.y - py));
        ctx.rotate(b.angle);
        ctx.drawImage(img, Math.round(-w / 2), Math.round(-h / 2), w, h);
        ctx.restore();
    }
}

function drawBlood(ctx) {
    if (!assets || assets.loaded !== assets.total || bloodDecals.length === 0) return;
    const bloodImages = [assets.images.blood1, assets.images.blood2, assets.images.blood3];

    for (const b of bloodDecals) {
        if (b.age < b.airDuration && b.targetId && !isTargetDead(b.targetId)) continue;

        if (b.x + 80 < camera.x || b.x - 80 > camera.x + canvas.width ||
            b.y + 80 < camera.y || b.y - 80 > camera.y + canvas.height) continue;

        const img = bloodImages[b.variant];
        if (!img) continue;
        const fade = b.age > (BLOOD_LIFETIME - BLOOD_FADE_DURATION)
            ? Math.max(0, (BLOOD_LIFETIME - b.age) / BLOOD_FADE_DURATION)
            : 1;
        const w = Math.round(img.width * b.scale);
        const h = Math.round(img.height * b.scale);

        ctx.save();
        ctx.globalAlpha = b.alpha * fade;
        ctx.translate(Math.round(b.x), Math.round(b.y));
        ctx.rotate(b.angle);
        ctx.drawImage(img, Math.round(-w / 2), Math.round(-h / 2), w, h);
        ctx.restore();
    }
}

function resizeCanvas() { 
    canvas.width = window.innerWidth; canvas.height = window.innerHeight; 
    scopeCanvas.width = window.innerWidth; scopeCanvas.height = window.innerHeight; 
    ctx.imageSmoothingEnabled = false; scopeCtx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resizeCanvas); resizeCanvas(); setupInput(canvas);

document.addEventListener('mousedown', () => {
    initAudio();
    if (!state.gameStarted || state.terminalActive) {
        import('./audioEngine.js').then(module => module.playAmbience('menu_ambience', 0.4));
    }
}, { once: true });

socket.on('newZipline', (zip) => { state.zipLines = state.zipLines.filter(z => z.id !== zip.id && z.ownerId !== zip.ownerId); state.zipLines.push(zip); });
setInterval(() => { socket.emit('pingServer', Date.now()); }, 1000);
socket.on('pongClient', (clientTimestamp) => { player.ping = Date.now() - clientTimestamp; socket.emit('reportPing', player.ping); });

socket.on('connect', () => { 
    console.log("Verbunden! Meine ID:", socket.id); 
    state.myId = socket.id; 
});
socket.on('init', (data) => { player.name = data.name; setTerminalPrompt(player.name); });

socket.on('gameState', (playersFromServer) => { 
    const now = Date.now();
    for (const id in playersFromServer) {
        const curr = playersFromServer[id];
        const prev = state.serverPlayers[id];
        if (prev && curr.hp < prev.hp && !prev.isDead) {
            if (now - (lastLocalBlood[id] || 0) < 150) continue;

            const count = (curr.isDead || curr.hp <= 0) ? 4 : 2;
            const shot = lastShotHit[id];
            if (shot && now - shot.time < 250) {
                spawnBlood(shot.x, shot.y, shot.angle, count, id);
                delete lastShotHit[id];
            } else {
                const bx = (id === socket.id) ? player.x : curr.x;
                const by = (id === socket.id) ? player.y : curr.y;
                pendingBlood[id] = { x: bx, y: by, count, time: now };
            }
        }
    }

    state.serverPlayers = playersFromServer; 
    if (state.terminalActive) updateTerminalHUD(); 
    if (state.serverPlayers[socket.id]) {
        const myData = state.serverPlayers[socket.id];
        player.hp = myData.hp; player.kills = myData.kills; player.deaths = myData.deaths; player.name = myData.name; 
        shield.hp = myData.shieldHp; shield.isBroken = myData.shieldBroken;
        if (shield.isBroken) { shield.isEquipped = false; shield.isToggling = false; shield.isDeployed = false; shield.brokenStartTime = myData.shieldBrokenTime; }
        
        if (myData.isDead && !state.isDead && Date.now() > ignoreDeathSyncUntil) {
            state.isDead = true; 
        }
    }
});

socket.on('joinedTeam', (data) => { 
    bloodDecals = [];
    pendingBlood = {};
    lastShotHit = {};
    lastLocalBlood = {};
    state.myTeam = data.team; 
    state.roomMode = data.mode; 
    state.selectedRoom = data.id; 
    state.currentMapName = data.map; 
    loadMap(data.map); 
    
    state.doors = {};
    if (MAPS[data.map] && MAPS[data.map].doors) {
        MAPS[data.map].doors.forEach(d => {
            state.doors[d.id] = { ...d, currentAngle: d.closedAngle, openDirection: d.openAngle || (d.closedAngle - Math.PI/2) };
            if (data.doors && data.doors[d.id]) {
                state.doors[d.id].isOpen = data.doors[d.id].isOpen;
                state.doors[d.id].isKicked = data.doors[d.id].isKicked;
                state.doors[d.id].openDirection = data.doors[d.id].openDirection || state.doors[d.id].openDirection;
                state.doors[d.id].currentAngle = data.doors[d.id].isOpen ? state.doors[d.id].openDirection : d.closedAngle;
            }
        });
    }
});

socket.on('doorUpdated', (data) => {
    if (state.doors[data.id]) {
        state.doors[data.id].isOpen = data.isOpen;
        state.doors[data.id].isKicked = data.isKicked;
        if (data.direction !== undefined) state.doors[data.id].openDirection = data.direction;
        
        if (data.isOpen) {
            import('./audioEngine.js').then(module => {
                module.playSound(data.isKicked ? 'door_kick' : 'door_open', data.x, data.y, { volume: 0.9, maxDist: 1500, useReverb: true });
            });
        } else {
            import('./audioEngine.js').then(module => {
                module.playSound('door_close', data.x, data.y, { volume: 0.8, maxDist: 1000 });
            });
        }
    }
});

socket.on('resetDoors', () => {
    for (const id in state.doors) {
        state.doors[id].isOpen = false;
        state.doors[id].isKicked = false;
    }
});

socket.on('enemyShot', (data) => { 
    addForeignTracer(data); 
    const sId = data.senderId || data.id;
    if(sId && state.serverPlayers[sId]) state.serverPlayers[sId].muzzleFlash = 3; 
    
    let soundName = 'rifle_fire';
    if (data.weapon === 'pistol') soundName = 'pistol_fire';
    if (data.weapon === 'sniper' || data.weapon === 'shotgun') soundName = 'sniper_fire';
    
    playSound(soundName, data.startX, data.startY, { 
        volume: 0.7, 
        pitch: data.weapon === 'shotgun' ? 0.8 : 1.0,
        pitchRandomness: 0.06, 
        useReverb: true 
    });
    
    setTimeout(() => {
        const perp = data.finalAngle + Math.PI / 2;
        const dropX = data.startX + Math.cos(perp) * 15;
        const dropY = data.startY + Math.sin(perp) * 15;
        import('./audioEngine.js').then(module => {
            module.playSound('casing_drop', dropX, dropY, { volume: 0.12, pitchRandomness: 0.2, maxDist: 600 });
        });
    }, 70 + Math.random() * 30);

    const rays = Array.isArray(data.pellets) ? data.pellets : [{ finalAngle: data.finalAngle, maxDist: data.maxDist }];
    if (!state.isDead) {
        for (const r of rays) {
            const endX = data.startX + Math.cos(r.finalAngle) * (r.maxDist || 2000);
            const endY = data.startY + Math.sin(r.finalAngle) * (r.maxDist || 2000);
            if (distToSegment(player.x, player.y, data.startX, data.startY, endX, endY) <= player.radius + 15) {
                const angleFromAttacker = Math.atan2(data.startY - player.y, data.startX - player.x);
                damageIndicators.push({ angle: angleFromAttacker, life: 90, maxLife: 90 });
                break;
            }
        }
    }

    if (data.maxDist && data.maxDist < 2000) {
        const hitX = data.startX + Math.cos(data.finalAngle) * data.maxDist;
        const hitY = data.startY + Math.sin(data.finalAngle) * data.maxDist;

        let hitId = null;
        let bestD = 40;

        if (!state.isDead && sId !== socket.id) {
            const d = Math.hypot(player.x - hitX, player.y - hitY);
            if (d < bestD) {
                bestD = d;
                hitId = socket.id;
            }
        }
        for (const id in state.serverPlayers) {
            if (id === sId || id === socket.id) continue;
            const sp = state.serverPlayers[id];
            if (sp.isDead) continue;
            const d = Math.hypot(sp.x - hitX, sp.y - hitY);
            if (d < bestD) {
                bestD = d;
                hitId = id;
            }
        }

        if (hitId) {
            if (pendingBlood[hitId]) {
                spawnBlood(hitX, hitY, data.finalAngle, pendingBlood[hitId].count, hitId);
                delete pendingBlood[hitId];
            } else {
                lastShotHit[hitId] = { x: hitX, y: hitY, angle: data.finalAngle, time: Date.now() };
            }
        }
    }
});

socket.on('enemyReload', (data) => {
    let rSound = 'reload';
    if (data.weapon === 'pistol') rSound = 'pistol_reload';
    if (data.weapon === 'sniper') rSound = 'sniper_reload';
    playSound(rSound, data.x, data.y, { volume: 0.8, pitchRandomness: 0.05, maxDist: 1000 });
});

socket.on('enemyGrenade', (data) => { throwForeignGrenade(data); });
socket.on('enemyMelee', (data) => {
    addForeignSlash(data);
    if (data.senderId && state.serverPlayers[data.senderId]) {
        state.serverPlayers[data.senderId].punchTimer = PUNCH_DURATION;
    }
    playSound(data.hit ? 'door_kick' : 'jump', data.x, data.y, {
        volume: data.hit ? 0.65 : 0.35,
        pitch: data.hit ? 1.25 : 1.5,
        pitchRandomness: 0.1,
        maxDist: 900
    });
});
socket.on('wallDamaged', (data) => { damageWall(data.index, data.damage); });

const handleFlashbang = (x, y, team, senderId) => { socket.emit('flashbangDetonated', { x, y, team, senderId }); };

socket.on('flashbangDetonated', (data) => {
    state.flashbangVisuals.push({ x: data.x, y: data.y, life: 20, maxLife: 20 });
    if (data.senderId === socket.id) return;
    if (state.myTeam !== 'none' && state.myTeam === data.team) return;
    const dist = Math.hypot(data.y - player.y, data.x - player.x); if (dist > 1500) return; 
    let hitWall = false; const steps = dist / 10; const dx = (data.x - player.x) / steps; const dy = (data.y - player.y) / steps; let cx = player.x; let cy = player.y;
    for (let i = 0; i < steps; i++) {
        cx += dx; cy += dy;
        for (const w of walls) {
            if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) {
                if (w.isLow && (isActionPressed('sneak') || player.isSliding)) { hitWall = true; break; } else if (!w.isLow) { hitWall = true; break; }
            }
        }
        if (hitWall) break;
    }
    if (!hitWall) {
        const angleToFlash = Math.atan2(data.y - player.y, data.x - player.x);
        let angleDiff = Math.abs(angleToFlash - player.angle); while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI; angleDiff = Math.abs(angleDiff);
        
        if (angleDiff <= Math.PI / 2) {
            player.flashEndTime = Date.now() + 2000; 
            playSound('tinnitus', null, null, { volume: 0.6, isUI: true });
        }
    }
});

socket.on('matchUpdate', (matchData) => { state.match = matchData; });

socket.on('forceRespawn', () => { 
    ignoreDeathSyncUntil = Date.now() + 1000;
    bloodDecals = [];
    pendingBlood = {};
    lastShotHit = {};
    lastLocalBlood = {};
    if (state.currentMapName) loadMap(state.currentMapName); 
    resetPlayer(); 
    resetAmmo(player.loadout.primary); 
    resetGrenades(); 
    resetMelee(); 
    clearProjectiles(); 
    shield.isEquipped = false; shield.isToggling = false; shield.isDeployed = false; 
    shield.hp = 200; shield.isBroken = false;
    state.zipLines = []; state.activeFlashbangs = []; state.flashbangVisuals = []; player.flashEndTime = 0;
    socket.emit('respawn', { x: player.x, y: player.y }); 
    state.isDead = false; 
});

initUI(socket, () => { 
    ignoreDeathSyncUntil = Date.now() + 1000;
    bloodDecals = [];
    pendingBlood = {};
    lastShotHit = {};
    lastLocalBlood = {};
    if (state.currentMapName) loadMap(state.currentMapName);
    resetPlayer(); resetAmmo(player.loadout.primary); resetGrenades(); resetMelee(); clearProjectiles();
    shield.isEquipped = false; shield.isToggling = false; shield.isDeployed = false; shield.hp = 200; shield.isBroken = false;
    state.zipLines = []; state.activeFlashbangs = []; state.flashbangVisuals = []; player.flashEndTime = 0;
    socket.emit('respawn', { x: player.x, y: player.y }); 
    import('./audioEngine.js').then(module => module.stopAmbience());
});

const onHitPlayer = (targetId, dmg) => socket.emit('playerHit', targetId, dmg);
const onHitShield = (targetId, dmg) => socket.emit('shieldHit', targetId, dmg);
const onHitWall = (wIndex, dmg) => socket.emit('damageWall', wIndex, dmg);

function hasLineOfSight(x1, y1, x2, y2, targetIsSneaking) {
    const dist = Math.hypot(y2 - y1, x2 - x1);
    const steps = Math.ceil(dist / 30); 
    if (steps === 0) return true;
    const dx = (x2 - x1) / steps; const dy = (y2 - y1) / steps;
    let cx = x1; let cy = y1;
    for (let i = 0; i < steps; i++) {
        cx += dx; cy += dy;
        for (const w of walls) {
            if (!w.isLow && w.type !== 'window' && w.type !== 'metal_bars') {
                if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) return false;
            } 
            else if (w.isLow && targetIsSneaking && player.elevation <= (w.elevation || 0)) {
                if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) {
                    let remainingDist = Math.hypot(x2 - cx, y2 - cy);
                    if (remainingDist <= GAME_CONFIG.COVER_SAFE_DISTANCE + 10) return false; 
                }
            }
        }
    }
    return true;
}

function isSightBlockedBySmoke(x1, y1, x2, y2) {
    for (const s of smokeClouds) {
        if (s.life <= 0) continue; 
        let minX = Math.min(...s.polygon.map(p=>p.x)); let maxX = Math.max(...s.polygon.map(p=>p.x)); let minY = Math.min(...s.polygon.map(p=>p.y)); let maxY = Math.max(...s.polygon.map(p=>p.y));
        if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) continue;
        const steps = 15; const dx = (x2 - x1) / steps; const dy = (y2 - y1) / steps;
        for(let i=1; i<steps; i++) { if (pointInPolygon(x1 + dx*i, y1 + dy*i, s.polygon)) return true; }
    } return false;
}

function isPlayerInSmoke(px, py) { 
    for (const s of smokeClouds) { 
        if (s.life <= 0) continue; 
        if(pointInPolygon(px, py, s.polygon)) return true; 
    } 
    return false; 
}

function isOnLowWall(x, y) { 
    for (const w of walls) { if (w.isLow && x >= w.x && x <= w.x + w.width && y >= w.y && y <= w.y + w.height) return true; } 
    for (const e of elevations) { if (x >= e.x && x <= e.x + e.width && y >= e.y && y <= e.y + e.height) return true; }
    return false; 
}

let lastSlot1 = false; let lastSlot2 = false; let lastSlot3 = false; let lastTac = false; let lastSys = false; let lastEState = false; let lastLeftClickState = false; let lastRightClickState = false; let lastReloadState = false; let lastSwapState = false; let lastQState = false; let lastScopingState = false;
let lastMeleeState = false; let wasZiplining = false;

function getGrappleOrigin(p, isOtherPlayer = false) {
    let scale = 1; 
    let isSneak = isOtherPlayer ? p.isSneaking : isActionPressed('sneak');
    if (p.z > 0) scale = 1 + (p.z / 20) * 0.1; 
    else if (p.isSliding || isSneak) scale = 0.85;
    let sideMult = p.shoulderSide || 1;
    
    const GRAPPLE_FWD = 55;  
    const GRAPPLE_SIDE = 21; 
    
    let originX = p.x + Math.cos(p.angle) * (GRAPPLE_FWD * scale) - Math.sin(p.angle) * (GRAPPLE_SIDE * sideMult * scale);
    let originY = p.y + Math.sin(p.angle) * (GRAPPLE_FWD * scale) + Math.cos(p.angle) * (GRAPPLE_SIDE * sideMult * scale);
    
    return { x: originX, y: originY };
}

function update() {
    if (!state.gameStarted) return; 
    
    const isFrozen = (state.roomMode === 'tdm' || state.roomMode === 'knockout' || state.roomMode === 'sabotage') && state.match && state.match.state === 'starting';

    if (state.terminalActive || Date.now() < player.flashEndTime || isFrozen) { 
        clearKeys(); 
        for (let k in keys) keys[k] = false;
        player.grapple.state = 'idle'; player.isGrappling = false; 
        mouse.leftDown = false; mouse.rightDown = false; 
    }

    if (player.muzzleFlash > 0) player.muzzleFlash--;
    for (const id in state.serverPlayers) { if (state.serverPlayers[id].muzzleFlash > 0) state.serverPlayers[id].muzzleFlash--; }
    if (player.punchTimer > 0) player.punchTimer--;
    for (const id in state.serverPlayers) { if (state.serverPlayers[id].punchTimer > 0) state.serverPlayers[id].punchTimer--; }
    
    const combinedWallsForGrenades = [...walls];
    for (const e of elevations) { combinedWallsForGrenades.push({ x: e.x, y: e.y, width: e.width, height: e.height, isLow: true, elevation: 1 }); }

    updateBlood();
    updateProjectiles(shield, player.weapon); 
    updateGrenades(combinedWallsForGrenades, player, state.myTeam, state.serverPlayers, socket.id, onHitPlayer, handleFlashbang); 
    updateMelee();  

    if (state.gameStarted && !state.isDead) setCriticalHealthState(player.hp <= 25 && player.hp > 0);
    else setCriticalHealthState(false); 

    if (state.isDead) {
        stopLoopingSound('zipline'); 
        if (Date.now() > ignoreDeathSyncUntil) socket.emit('updatePlayer', { isDead: true });
        const canRespawn = (state.roomMode !== 'knockout' && state.roomMode !== 'sabotage') || (state.match && state.match.state === 'waiting');
        if (canRespawn && mouse.leftDown && !state.terminalActive && document.activeElement.tagName !== 'INPUT') { 
            mouse.leftDown = false; ignoreDeathSyncUntil = Date.now() + 1000;
            resetPlayer(); resetAmmo(player.loadout.primary); resetGrenades(); resetMelee(); 
            shield.isEquipped = false; shield.isToggling = false; shield.isDeployed = false; 
            socket.emit('respawn', { x: player.x, y: player.y }); state.isDead = false;
        } return; 
    }
    if (state.terminalActive) return; 

    // TÜR ANIMATION
    for (const id in state.doors) {
        const d = state.doors[id];
        const targetAngle = d.isOpen ? d.openDirection : d.closedAngle;
        const speed = d.isKicked ? 0.3 : 0.08; 
        d.currentAngle += (targetAngle - d.currentAngle) * speed;
    }

    const interact = isActionPressed('interact');
    let isInteractingWithBomb = false;
    let actionText = '';
    let interactedWithDoor = false;

    // TÜR INTERAKTION & KICK (Mit korrigierter Richtung!)
    for (const id in state.doors) {
        const d = state.doors[id];
        const endX = d.x + Math.cos(d.currentAngle) * d.width;
        const endY = d.y + Math.sin(d.currentAngle) * d.width;
        const dist = distToSegment(player.x, player.y, d.x, d.y, endX, endY);
        
        if (dist < 50) {
            const perp = d.closedAngle + Math.PI / 2;
            const dot = (player.x - d.x) * Math.cos(perp) + (player.y - d.y) * Math.sin(perp);
            // FIX: Tür öffnet sich von uns weg (Vorzeichen getauscht!)
            const openDir = dot > 0 ? (d.closedAngle - Math.PI/2) : (d.closedAngle + Math.PI/2);

            if (player.isSprinting && !d.isOpen && dist < 35 && !d.isLocked) {
                socket.emit('doorAction', { id: id, isOpen: true, isKicked: true, direction: openDir, x: d.x, y: d.y });
                player.isSprinting = false; player.x -= player.sprintDx * 20; player.y -= player.sprintDy * 20;
            }
            else if (interact && !lastEState && player.grapple.state === 'idle' && !state.isPlanting && !d.isLocked) {
                socket.emit('doorAction', { id: id, isOpen: !d.isOpen, isKicked: false, direction: openDir, x: d.x, y: d.y });
                interactedWithDoor = true; break;
            }
        }
    }

    if (state.roomMode === 'sabotage' && state.match.state === 'playing' && !state.isDead && player.z === 0) {
        if (interact && player.grapple.state === 'idle' && !interactedWithDoor) {
            let inZone = -1;
            for (let i = 0; i < hackZones.length; i++) {
                const z = hackZones[i];
                if (player.x >= z.x && player.x <= z.x + z.width && player.y >= z.y && player.y <= z.y + z.height) { inZone = i; break; }
            }
            if (inZone !== -1) {
                const isAttacker = (state.myTeam === 'red'); const isDefender = (state.myTeam === 'blue');
                if (isAttacker && !state.match.isSabotageActive && state.match.bomb && state.match.bomb.carrierId === socket.id) {
                    isInteractingWithBomb = true; actionText = 'PLANTING C4';
                } else if (isDefender && state.match.isSabotageActive && state.match.activeZoneIndex === inZone) {
                    isInteractingWithBomb = true; actionText = 'DEFUSING C4';
                }
            }
        }
    }

    if (isInteractingWithBomb) {
        state.isPlanting = true; state.plantProgress += TICK_INTERVAL; state.plantActionText = actionText; 
        keys['w'] = false; keys['a'] = false; keys['s'] = false; keys['d'] = false;
        keys['arrowup'] = false; keys['arrowleft'] = false; keys['arrowdown'] = false; keys['arrowright'] = false;
        keys['space'] = false; mouse.leftDown = false; mouse.rightDown = false;

        const requiredTime = (state.myTeam === 'red') ? 4000 : 6000; 
        if (state.plantProgress >= requiredTime) {
            const actionType = (state.myTeam === 'red') ? 'plant' : 'defuse';
            let inZone = -1;
            for (let i = 0; i < hackZones.length; i++) {
                const z = hackZones[i];
                if (player.x >= z.x && player.x <= z.x + z.width && player.y >= z.y && player.y <= z.y + z.height) { inZone = i; break; }
            }
            socket.emit('sabotageAction', { type: actionType, zoneIndex: inZone });
            state.plantProgress = 0; state.isPlanting = false;
        }
    } else {
        state.isPlanting = false; state.plantProgress = 0;
        
        if (interact && !lastEState && player.grapple.state === 'idle' && !interactedWithDoor) {
            let interacted = false;
            for (let item of interactables) { if (Math.hypot(player.y - item.y, player.x - item.x) < item.radius + 40) { socket.emit('interactObject', item.id); interacted = true; break; } }
            if (!interacted) {
                let nearestDist = 50; let targetZip = null;
                for (let zip of state.zipLines) { let dist = distToSegment(player.x, player.y, zip.startX, zip.startY, zip.endX, zip.endY); if (dist < nearestDist) { nearestDist = dist; targetZip = zip; } }
                if (targetZip) {
                    player.grapple.state = 'ziplining'; player.weapon = player.loadout.secondary; 
                    let zipDx = targetZip.endX - targetZip.startX; let zipDy = targetZip.endY - targetZip.startY; let dot = (Math.cos(player.angle) * zipDx) + (Math.sin(player.angle) * zipDy);
                    player.grapple.zipTargetX = dot > 0 ? targetZip.endX : targetZip.startX; player.grapple.zipTargetY = dot > 0 ? targetZip.endY : targetZip.startY;
                }
            }
        }
    }
    lastEState = interact;

    if (shield.isBroken && Date.now() - shield.brokenStartTime >= shield.BROKEN_DURATION) { shield.isBroken = false; shield.hp = shield.maxHp; }
    player.isScoping = (WEAPONS[player.weapon] && !shield.isEquipped && !shield.isToggling && mouse.rightDown && player.weapon !== 'grapple' && player.weapon !== 'tactical' && !state.isPlanting);

    if (player.isScoping && !lastScopingState) { import('./audioEngine.js').then(module => { module.playSound('ads_in', null, null, { volume: 0.5, pitchRandomness: 0.05, isUI: true }); }); }
    lastScopingState = player.isScoping;
    
    updatePlayer(); updateCamera(canvas, player);
    player.shoulderSide = player.shoulderSide || 1; 

    let isZiplining = (player.grapple.state === 'ziplining');
    if (isZiplining && !wasZiplining) startLoopingSound('zipline', 'grappling_zip_line', 0.5);
    else if (!isZiplining && wasZiplining) stopLoopingSound('zipline');
    wasZiplining = isZiplining;

    socket.emit('updatePlayer', {
        x: player.x, y: player.y, angle: player.angle, baseAngle: player.baseAngle, weapon: player.weapon, isSneaking: isActionPressed('sneak'),
        shieldDeployed: shield.isDeployed, shieldEquipped: shield.isEquipped, shieldX: shield.centerX, shieldY: shield.centerY, shieldAngle: shield.angle, 
        shieldLength: shield.length, shieldThickness: shield.thickness, isScoping: player.isScoping, isSliding: player.isSliding, grappleState: player.grapple.state, grappleX: player.grapple.x, grappleY: player.grapple.y,
        z: player.z, walkCycle: player.walkCycle, walkStrength: player.walkStrength, moveDir: player.moveDir, isMoving: player.isMoving, isSprinting: player.isSprinting,
        elevation: player.elevation, shoulderSide: player.shoulderSide 
    });

    const swap = isActionPressed('swap_shoulder'); if (swap && !lastSwapState) { player.shoulderSide = (player.shoulderSide === 1) ? -1 : 1; } lastSwapState = swap;
    
    const reloadPressed = isActionPressed('reload'); 
    if (reloadPressed && !lastReloadState && !state.isPlanting) { 
        if (getIsReloading()) cancelReload(); 
        else if (WEAPONS[player.weapon]) { reload(shield, player.weapon); socket.emit('playerReload', { x: player.x, y: player.y, weapon: player.weapon }); }
    } 
    lastReloadState = reloadPressed;
    
    if (isActionPressed('slot1') && !lastSlot1) { if(getIsReloading()) cancelReload(); shield.isToggling = false; if(!shield.isEquipped) player.weapon = player.loadout.primary; } lastSlot1 = isActionPressed('slot1');
    if (isActionPressed('slot2') && !lastSlot2) { if(getIsReloading()) cancelReload(); shield.isToggling = false; player.weapon = player.loadout.secondary; } lastSlot2 = isActionPressed('slot2');
    if (isActionPressed('slot3') && !lastSlot3) { if(getIsReloading()) cancelReload(); shield.isToggling = false; player.weapon = player.loadout.melee; } lastSlot3 = isActionPressed('slot3');
    if (isActionPressed('tactical') && !lastTac) { if(getIsReloading()) cancelReload(); shield.isToggling = false; player.weapon = 'tactical'; } lastTac = isActionPressed('tactical');
    
    const qPressed = keys['q'] || keys['Q'];
    if (qPressed && !lastQState) { if (shield.isToggling) { shield.isToggling = false; player.weapon = player.loadout.primary; } }
    lastQState = qPressed;

    const meleePressed = isActionPressed('melee_attack');
    if (meleePressed && !lastMeleeState && !shield.isEquipped && !shield.isToggling && player.grapple.state === 'idle' && !state.isPlanting) {
        const meleeData = meleeAttack(player, state.serverPlayers, socket.id, onHitPlayer, state.myTeam); 
        if (meleeData) socket.emit('swingMelee', meleeData);
    }
    lastMeleeState = meleePressed;

    const sys = isActionPressed('system');
    if (sys && !lastSys && !state.isPlanting) {
        if(getIsReloading()) cancelReload();
        if (player.loadout.system === 'shield' && !shield.isBroken) {
            if (!shield.isToggling) {
                if (shield.isDeployed) { const dx = shield.centerX - player.x; const dy = shield.centerY - player.y; if (Math.hypot(dx, dy) <= 100) { shield.isToggling = true; shield.toggleStartTime = Date.now(); shield.toggleDuration = 1500; shield.targetState = 'pickup'; }
                } else if (shield.isEquipped) { shield.isToggling = true; shield.toggleStartTime = Date.now(); shield.toggleDuration = 1500; shield.targetState = 'stow'; 
                } else { shield.isToggling = true; shield.toggleStartTime = Date.now(); shield.toggleDuration = 1500; shield.targetState = 'equip'; player.weapon = player.loadout.secondary; }
            }
        } 
        else if (player.loadout.system === 'grapple') { player.weapon = player.weapon === 'grapple' ? player.loadout.primary : 'grapple'; }
    }
    lastSys = sys;

    if (shield.isEquipped && isActionPressed('sneak') && mouse.rightDown && !lastRightClickState) { if (!shield.isToggling) { shield.isToggling = true; shield.toggleStartTime = Date.now(); shield.toggleDuration = 2000; shield.targetState = 'deploy_ground'; } }
    if (player.weapon !== 'grapple' && ['shooting_short', 'shooting_zip', 'anchoring_zip'].includes(player.grapple.state)) { player.grapple.state = 'idle'; }

    if (player.weapon === 'grapple' && !state.isPlanting) {
        const canGrapple = (Date.now() - state.lastSystemTime >= 4000);
        if (mouse.leftDown && !lastLeftClickState && player.grapple.state === 'idle' && canGrapple) {
            const origin = getGrappleOrigin(player, false);
            player.grapple.state = 'shooting_short'; state.lastSystemTime = Date.now(); 
            player.grapple.x = origin.x; player.grapple.y = origin.y; player.grapple.angle = Math.atan2((mouse.y + camera.y) - origin.y, (mouse.x + camera.x) - origin.x); player.grapple.length = 0;
            playSound('grappling_extending', player.x, player.y, { volume: 0.6 });
        } else if (mouse.rightDown && !lastRightClickState && player.grapple.state === 'idle' && canGrapple) {
            const origin = getGrappleOrigin(player, false);
            player.grapple.state = 'shooting_zip'; state.lastSystemTime = Date.now(); 
            player.grapple.x = origin.x; player.grapple.y = origin.y; player.grapple.startX = origin.x; player.grapple.startY = origin.y; player.grapple.angle = Math.atan2((mouse.y + camera.y) - origin.y, (mouse.x + camera.x) - origin.x); player.grapple.length = 0;
            playSound('grappling_extending', player.x, player.y, { volume: 0.6 });
        }
    }

    if (player.grapple.state === 'shooting_short') {
        const origin = getGrappleOrigin(player, false);
        player.grapple.length += 15; player.grapple.x = origin.x + Math.cos(player.grapple.angle) * player.grapple.length; player.grapple.y = origin.y + Math.sin(player.grapple.angle) * player.grapple.length;
        let hitWall = false; for (const w of walls) { if (player.grapple.x >= w.x && player.grapple.x <= w.x + w.width && player.grapple.y >= w.y && player.grapple.y <= w.y + w.height) { hitWall = true; break; } }
        if (hitWall) { player.grapple.state = 'pulling'; player.weapon = player.loadout.secondary; playSound('grappling_impact', player.grapple.x, player.grapple.y, { volume: 0.8, pitchRandomness: 0.1 });
        } else if (player.grapple.length >= 500) { player.grapple.state = 'idle'; playSound('grappling_retracting', player.x, player.y, { volume: 0.7, pitchRandomness: 0.1 }); }
    } else if (player.grapple.state === 'shooting_zip') {
        player.grapple.length += 15; player.grapple.x = player.grapple.startX + Math.cos(player.grapple.angle) * player.grapple.length; player.grapple.y = player.grapple.startY + Math.sin(player.grapple.angle) * player.grapple.length;
        let hitWall = false; for (const w of walls) { if (player.grapple.x >= w.x && player.grapple.x <= w.x + w.width && player.grapple.y >= w.y && player.grapple.y <= w.y + w.height) { hitWall = true; break; } }
        if (hitWall) { player.grapple.state = 'anchoring_zip'; player.grapple.anchorStartTime = Date.now(); player.grapple.pendingZip = { id: Math.random().toString(36), ownerId: socket.id, startX: player.grapple.startX, startY: player.grapple.startY, endX: player.grapple.x, endY: player.grapple.y }; playSound('grappling_impact', player.grapple.x, player.grapple.y, { volume: 0.8, pitchRandomness: 0.1 });
        } else if (player.grapple.length >= 800) { player.grapple.state = 'idle'; playSound('grappling_retracting', player.x, player.y, { volume: 0.7, pitchRandomness: 0.1 }); }
    } else if (player.grapple.state === 'anchoring_zip' && Date.now() - player.grapple.anchorStartTime >= 3000) {
        state.zipLines = state.zipLines.filter(z => z.ownerId !== socket.id); const zip = player.grapple.pendingZip; state.zipLines.push(zip); socket.emit('createZipline', zip); player.grapple.state = 'idle'; 
    }

    if (shield.isToggling && Date.now() - shield.toggleStartTime >= shield.toggleDuration) {
        shield.isToggling = false; 
        if (shield.targetState === 'equip') shield.isEquipped = true; else if (shield.targetState === 'stow') shield.isEquipped = false;
        else if (shield.targetState === 'deploy_ground') { shield.isEquipped = false; shield.isDeployed = true; import('./audioEngine.js').then(module => { module.playSound('shield_deploy', shield.centerX, shield.centerY, { volume: 0.9, pitchRandomness: 0.1, maxDist: 1000 }); });
        } else if (shield.targetState === 'pickup') { shield.isDeployed = false; shield.isEquipped = true; }
    }

    if (!shield.isToggling || (shield.targetState !== 'deploy_ground' && shield.targetState !== 'pickup')) {
        if (shield.isEquipped || (shield.isToggling && (shield.targetState === 'equip' || shield.targetState === 'stow'))) {
            if (isActionPressed('sneak')) { const offset = 30; shield.centerX = player.x + Math.cos(player.angle) * offset; shield.centerY = player.y + Math.sin(player.angle) * offset; shield.angle = player.angle; shield.length = 80; shield.thickness = 8;
            } else { const offset = 22; const sideMult = player.shoulderSide || 1; const sideAngle = player.angle - (Math.PI / 2) * sideMult; shield.centerX = player.x + Math.cos(sideAngle) * offset; shield.centerY = player.y + Math.sin(sideAngle) * offset; shield.angle = sideAngle; shield.length = 40; shield.thickness = 6; }
        } else if (!shield.isDeployed && !shield.isToggling) shield.centerX = -1000;
    }
    
    if (!(shield.isToggling || (shield.isEquipped && isActionPressed('sneak'))) && player.weapon !== 'grapple' && !state.isPlanting) {
        const wpn = WEAPONS[player.weapon];
        const canFireDuringReload = !getIsReloading() || (wpn && wpn.shellReload && getAmmo(player.weapon) > 0);
        if (wpn && player.punchTimer <= 0 && (wpn.semiAuto ? (mouse.leftDown && !lastLeftClickState) : mouse.leftDown) && canFireDuringReload) {
            const onHitWall = (wIndex, dmg) => socket.emit('damageWall', wIndex, dmg);
            const shotData = shoot(player, state.serverPlayers, socket.id, walls, shield, onHitPlayer, onHitShield, onHitWall, state.myTeam);
            if (shotData) {
                if (shotData.hitInfo) {
                    const hi = shotData.hitInfo;
                    spawnBlood(hi.x, hi.y, hi.angle, hi.isHeadshot ? 3 : 2, hi.targetId);
                    lastLocalBlood[hi.targetId] = Date.now();
                }
                socket.emit('fireShot', shotData);
                player.muzzleFlash = 3;
            }
        } else if (player.weapon === 'hands' && mouse.leftDown && !lastLeftClickState && player.grapple.state === 'idle') {
            const meleeData = meleeAttack(player, state.serverPlayers, socket.id, onHitPlayer, state.myTeam);
            if (meleeData) socket.emit('swingMelee', meleeData);
        } else if (player.weapon === 'tactical') { 
            const inv = player.grenadeInventory;
            let scale = 1; if (player.z > 0) scale = 1 + (player.z / 20) * 0.1; else if (player.isSliding || isActionPressed('sneak')) scale = 0.85;
            let sideMult = player.shoulderSide || 1;
            const SPAWN_FWD = 26; const SPAWN_SIDE = -20; 
            let spawnForward = SPAWN_FWD * scale; let spawnSide = SPAWN_SIDE * sideMult * scale;
            let spawnX = player.x + Math.cos(player.angle) * spawnForward - Math.sin(player.angle) * spawnSide; let spawnY = player.y + Math.sin(player.angle) * spawnForward + Math.cos(player.angle) * spawnSide;

            if (mouse.leftDown && !lastLeftClickState && inv.primary.count > 0 && inv.primary.type) {
                let grenData = throwGrenade(player, inv.primary.type, mouse.x, mouse.y, camera.x, camera.y, state.myTeam, spawnX, spawnY);
                if (grenData) { socket.emit('throwGrenade', grenData); inv.primary.count--; player.weapon = shield.isEquipped ? player.loadout.secondary : player.loadout.primary; }
            } else if (mouse.rightDown && !lastRightClickState && inv.secondary.count > 0 && inv.secondary.type) {
                let grenData = throwGrenade(player, inv.secondary.type, mouse.x, mouse.y, camera.x, camera.y, state.myTeam, spawnX, spawnY);
                if (grenData) { socket.emit('throwGrenade', grenData); inv.secondary.count--; player.weapon = shield.isEquipped ? player.loadout.secondary : player.loadout.primary; }
            }
        }
    }
    
    for (const id in state.serverPlayers) {
        if (id === socket.id) continue;
        const sp = state.serverPlayers[id];
        if (sp.isDead || sp.z > 0) continue; 
        if (sp.oldWalkCycle === undefined) sp.oldWalkCycle = sp.walkCycle || 0;

        let crossed = false; const currentCycle = sp.walkCycle || 0; const old = sp.oldWalkCycle;
        if (sp.isMoving && currentCycle !== old) {
            const t1 = Math.PI / 2; const t2 = 3 * Math.PI / 2;
            if (old < t1 && currentCycle >= t1) crossed = true;
            if (old < t2 && currentCycle >= t2) crossed = true;
            if (old > Math.PI && currentCycle < Math.PI) crossed = true; 
            if (crossed) {
                let vol = 0.3; if (sp.isSprinting) vol = 0.8; else if (sp.isSneaking) vol = 0.03; 
                playSound('footstep', sp.x, sp.y, { volume: vol, pitchRandomness: 0.15, maxDist: 1200 });
            }
        }
        sp.oldWalkCycle = currentCycle;
    }
    lastLeftClickState = mouse.leftDown; lastRightClickState = mouse.rightDown;
}


function drawScoreboard(ctx) {
    const padding = 20; const rowHeight = 40; 
    const playerIds = Object.keys(state.serverPlayers).filter(id => !state.serverPlayers[id].isDummy);
    const totalPlayers = 1 + playerIds.length - (playerIds.includes(socket.id) ? 1 : 0);
    const w = 700; const h = 100 + totalPlayers * rowHeight; const startX = canvas.width / 2 - w / 2; const startY = canvas.height / 2 - h / 2;
    
    ctx.fillStyle = "rgba(10, 10, 10, 0.95)"; ctx.fillRect(startX, startY, w, h); ctx.strokeStyle = "#fd1a00"; ctx.lineWidth = 2; ctx.strokeRect(startX, startY, w, h);
    ctx.fillStyle = "#fd1a00"; ctx.font = "bold 32px 'VT323', monospace"; ctx.textAlign = "center"; ctx.fillText("TACTICAL OVERVIEW", canvas.width / 2, startY + 40);
    ctx.beginPath(); ctx.moveTo(startX + padding, startY + 60); ctx.lineTo(startX + w - padding, startY + 60); ctx.stroke();
    
    ctx.font = "24px 'VT323', monospace"; ctx.fillStyle = "#881100"; ctx.textAlign = "left"; ctx.fillText("UNIT", startX + padding * 2, startY + 85);
    ctx.textAlign = "center"; ctx.fillText("KILLS", startX + w * 0.45, startY + 85); ctx.fillText("DEATHS", startX + w * 0.6, startY + 85); ctx.fillText("RATIO", startX + w * 0.75, startY + 85);
    ctx.textAlign = "right"; ctx.fillText("PING", startX + w - padding * 2, startY + 85);

    let currentY = startY + 120;
    const drawRow = (id, p, isMe) => {
        let text = p.name || `WCU_ERROR`; if (isMe) text += " (YOU)";
        ctx.fillStyle = p.team === 'blue' ? "#3498db" : (p.team === 'red' ? "#e74c3c" : "#fd1a00");
        ctx.textAlign = "left"; ctx.fillText(text, startX + padding * 2, currentY); ctx.textAlign = "center";
        const kills = p.kills || 0; const deaths = p.deaths || 0; let kd = deaths === 0 ? kills : (kills / deaths);
        ctx.fillText(kills, startX + w * 0.45, currentY); ctx.fillText(deaths, startX + w * 0.6, currentY); ctx.fillText(kd.toFixed(2), startX + w * 0.75, currentY);
        ctx.textAlign = "right"; ctx.fillText(`${p.ping || 0} MS`, startX + w - padding * 2, currentY); currentY += rowHeight;
    };
    
    drawRow(socket.id, player, true);
    const otherPlayers = []; for(let id in state.serverPlayers) if (id !== socket.id && !state.serverPlayers[id].isDummy) otherPlayers.push({ id: id, data: state.serverPlayers[id] });
    otherPlayers.sort((a, b) => (b.data.kills || 0) - (a.data.kills || 0));
    for (let pObj of otherPlayers) drawRow(pObj.id, pObj.data, false);
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.save(); 
    if (!state.gameStarted) { camera.x = (currentMapWidth / 2) - (canvas.width / 2); camera.y = (currentMapHeight / 2) - (canvas.height / 2); }
    ctx.translate(-camera.x, -camera.y);

    drawMap(ctx); drawElevations(ctx); drawInteractables(ctx); drawBlood(ctx);

    ctx.lineWidth = 1; ctx.setLineDash([8, 8]); ctx.fillStyle = "rgba(255, 255, 255, 0.02)"; ctx.strokeStyle = "rgba(253, 26, 0, 0.15)"; 
    for (const w of walls) {
        if (w.isLow) {
            const sd = GAME_CONFIG.COVER_SAFE_DISTANCE;
            ctx.fillRect(w.x - sd, w.y - sd, w.width + sd * 2, w.height + sd * 2);
            ctx.strokeRect(w.x - sd, w.y - sd, w.width + sd * 2, w.height + sd * 2);
        }
    }
    
    const drawShieldSafezone = (sX, sY, sAngle, sLen, sThick) => {
        const sd = GAME_CONFIG.COVER_SAFE_DISTANCE; ctx.save(); ctx.translate(sX, sY); ctx.rotate(sAngle);
        ctx.fillRect(-sThick/2 - sd, -sLen/2 - sd, sThick + sd*2, sLen + sd*2); ctx.strokeRect(-sThick/2 - sd, -sLen/2 - sd, sThick + sd*2, sLen + sd*2); ctx.restore();
    };

    if (shield.isDeployed && !shield.isBroken && shield.hp > 0) drawShieldSafezone(shield.centerX, shield.centerY, shield.angle, shield.length, shield.thickness);
    for (const id in state.serverPlayers) {
        const sp = state.serverPlayers[id];
        if (sp.shieldDeployed && !sp.shieldBroken && sp.shieldHp > 0) drawShieldSafezone(sp.shieldX, sp.shieldY, sp.shieldAngle, sp.shieldLength || 80, sp.shieldThickness || 8);
    }
    ctx.setLineDash([]);
    
    drawMelee(ctx);
    
    for (const id in state.serverPlayers) { 
        const sp = state.serverPlayers[id];
        if (id !== socket.id && sp.z === 0 && (sp.isSneaking || sp.isSliding) && !isPlayerInSmoke(sp.x, sp.y) && !isSightBlockedBySmoke(player.x, player.y, sp.x, sp.y)) { 
            if (!hasLineOfSight(player.x, player.y, sp.x, sp.y, true)) continue;
            ctx.save(); if (sp.elevation === 1) { ctx.translate(sp.x, sp.y); ctx.scale(1.1, 1.1); ctx.translate(-sp.x, -sp.y); }
            drawOtherPlayer(ctx, sp, state.myTeam, (c, sc) => drawAirborneBlood(c, id, sp.x, sp.y, sc)); ctx.restore();
        }
    }
    if (state.gameStarted && !state.isDead && player.z === 0 && (isActionPressed('sneak') || player.isSliding)) {
        ctx.save(); if (player.elevation === 1) { ctx.translate(player.x, player.y); ctx.scale(1.1, 1.1); ctx.translate(-player.x, -player.y); }
        drawPlayer(ctx, state.myTeam, (c, sc) => drawAirborneBlood(c, socket.id, player.x, player.y, sc)); ctx.restore();
    }
    
    drawGrenades(ctx, false, isOnLowWall); 

    let shadowWalls = [];
    for (const id in state.doors) {
        const d = state.doors[id]; if (d.currentAngle === undefined) continue;
        shadowWalls.push({ isDoor: true, door: d, dist: Math.hypot(player.x - d.x, player.y - d.y) });
    }

    // FIX: Fog of War Sprung Fix (Wände bleiben auch wenn player.z > 0)
    for (const w of walls) {
        if (!w.isLow && w.type !== 'window' && w.type !== 'metal_bars') continue;
        if ((player.elevation || 0) > (w.elevation || 0)) continue; 
        if (w.x > camera.x + canvas.width || w.x + w.width < camera.x || w.y > camera.y + canvas.height || w.y + w.height < camera.y) continue;
        
        let cx = w.x + w.width / 2; let cy = w.y + w.height / 2;
        shadowWalls.push({ isShield: false, wall: w, dist: Math.hypot(player.x - cx, player.y - cy) });
    }
    
    if (shield.isDeployed && !shield.isBroken && shield.hp > 0 && player.z === 0) {
        const dx = player.x - shield.centerX; const dy = player.y - shield.centerY; const dot = dx * Math.cos(shield.angle) + dy * Math.sin(shield.angle);
        if (dot > 0) shadowWalls.push({ isShield: true, cx: shield.centerX, cy: shield.centerY, angle: shield.angle, length: shield.length, thickness: shield.thickness, dist: Math.hypot(dx, dy) });
    }
    for (const id in state.serverPlayers) {
        const sp = state.serverPlayers[id];
        if (sp.shieldDeployed && !sp.shieldBroken && sp.shieldHp > 0 && player.z === 0) {
            const dx = player.x - sp.shieldX; const dy = player.y - sp.shieldY; const dot = dx * Math.cos(sp.shieldAngle) + dy * Math.sin(sp.shieldAngle);
            if (dot > 0) shadowWalls.push({ isShield: true, cx: sp.shieldX, cy: sp.shieldY, angle: sp.shieldAngle, length: sp.shieldLength || 80, thickness: sp.shieldThickness || 8, dist: Math.hypot(dx, dy) });
        }
    }
    
    shadowWalls.sort((a, b) => b.dist - a.dist);

    const crossProduct = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const getConvexHull = (points) => {
        points.sort((a, b) => a.x === b.x ? a.y - b.y : a.x - b.x);
        const lower = []; for (let pt of points) { while (lower.length >= 2 && crossProduct(lower[lower.length - 2], lower[lower.length - 1], pt) <= 0) lower.pop(); lower.push(pt); }
        const upper = []; for (let i = points.length - 1; i >= 0; i--) { let pt = points[i]; while (upper.length >= 2 && crossProduct(upper[upper.length - 2], upper[upper.length - 1], pt) <= 0) upper.pop(); upper.push(pt); }
        upper.pop(); lower.pop(); return lower.concat(upper);
    };

    for (const item of shadowWalls) {
        let pts = [];
        if (item.isDoor) {
            const d = item.door; const perp = d.currentAngle + Math.PI / 2;
            const lX = Math.cos(d.currentAngle) * d.width; const lY = Math.sin(d.currentAngle) * d.width;
            const tX = Math.cos(perp) * (d.thickness / 2); const tY = Math.sin(perp) * (d.thickness / 2);
            pts = [ {x: d.x + tX, y: d.y + tY}, {x: d.x - tX, y: d.y - tY}, {x: d.x + lX - tX, y: d.y + lY - tY}, {x: d.x + lX + tX, y: d.y + lY + tY} ];
        } else if (item.isShield) {
            const pX = item.cx; const pY = item.cy; const lX = Math.cos(item.angle + Math.PI/2) * (item.length/2); const lY = Math.sin(item.angle + Math.PI/2) * (item.length/2);
            const tX = Math.cos(item.angle) * (item.thickness/2); const tY = Math.sin(item.angle) * (item.thickness/2);
            pts = [ {x: pX + lX + tX, y: pY + lY + tY}, {x: pX - lX + tX, y: pY - lY + tY}, {x: pX - lX - tX, y: pY - lY - tY}, {x: pX + lX - tX, y: pY + lY - tY} ];
        } else {
            const w = item.wall; pts = [ {x: w.x, y: w.y}, {x: w.x + w.width, y: w.y}, {x: w.x + w.width, y: w.y + w.height}, {x: w.x, y: w.y + w.height} ];
        }

        let currentShadowLen = 75;
        if (player.z > 0 && !item.isDoor && (item.isShield || (item.wall && item.wall.isLow))) {
            let zFactor = Math.min(player.z, 20) / 20; currentShadowLen = 75 - (zFactor * 65); 
        }

        let allPts = [];
        for (let pt of pts) {
            let dx = pt.x - player.x; let dy = pt.y - player.y; let len = Math.hypot(dx, dy);
            if (len > 0) { allPts.push({ x: pt.x, y: pt.y, isOrg: true }); allPts.push({ x: pt.x + (dx/len) * currentShadowLen, y: pt.y + (dy/len) * currentShadowLen, isOrg: false }); }
        }
        
        let hull = getConvexHull(allPts);
        ctx.beginPath(); if(hull.length > 0) ctx.moveTo(hull[0].x, hull[0].y);
        for (let i = 1; i < hull.length; i++) ctx.lineTo(hull[i].x, hull[i].y);
        ctx.closePath(); ctx.fillStyle = "#211919"; ctx.fill(); ctx.strokeStyle = "#1a1414"; ctx.lineWidth = 3; ctx.lineJoin = "round";
        
        for (let i = 0; i < hull.length; i++) {
            let p1 = hull[i]; let p2 = hull[(i + 1) % hull.length];
            if (p1.isOrg && p2.isOrg) continue;
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
    }

    drawWalls(ctx);
    drawParallaxLowWalls(ctx, camera, canvas, player);
    drawBomb(ctx);

    if (state.roomMode === 'sabotage' && state.match && state.match.isSabotageActive && state.match.activeZoneIndex !== -1) {
        const z = hackZones[state.match.activeZoneIndex];
        const bx = z.x + z.width / 2;
        const by = z.y + z.height / 2;
        const c4Img = assets.images.c4;

        if (c4Img && c4Img.complete && c4Img.naturalWidth > 0) {
            const w = Math.round(c4Img.width * C4_SCALE);
            const h = Math.round(c4Img.height * C4_SCALE);
            ctx.drawImage(c4Img, Math.round(bx - w / 2), Math.round(by - h / 2), w, h);
        } else {
            ctx.fillStyle = "#2c3e50";
            ctx.fillRect(bx - 15, by - 10, 30, 20);
            ctx.fillStyle = "#e74c3c";
            ctx.fillRect(bx - 10, by - 5, 20, 10);
        }
    }

    const doorImg = assets.images.door;
    const hasDoorAsset = doorImg && doorImg.complete && doorImg.naturalWidth > 0;
    for (const id in state.doors) {
        const d = state.doors[id]; ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.currentAngle);
        if (hasDoorAsset) {
            ctx.fillStyle = "rgba(0, 0, 0, 0.35)"; ctx.fillRect(0, -d.thickness / 2, d.width, d.thickness);
        } else {
            ctx.fillStyle = "#3e2723"; ctx.fillRect(0, -d.thickness / 2, d.width, d.thickness);
            ctx.strokeStyle = "#1b100e"; ctx.lineWidth = 2; ctx.strokeRect(0, -d.thickness / 2, d.width, d.thickness);
            ctx.fillStyle = "#bdc3c7"; ctx.beginPath(); ctx.arc(d.width - 15, 0, 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    }

    if (state.gameStarted && !state.isDead && shield.isDeployed) drawShield(ctx);

    for (const zip of state.zipLines) drawZipline(ctx, zip);
    for (const id in state.serverPlayers) {
        const sp = state.serverPlayers[id];
        if (id !== socket.id && (sp.grappleState === 'shooting_short' || sp.grappleState === 'pulling' || sp.grappleState === 'shooting_zip' || sp.grappleState === 'anchoring_zip')) {
            const origin = getGrappleOrigin(sp, true); drawGrappleRope(ctx, origin.x, origin.y, sp.grappleX, sp.grappleY, sp.grappleState);
        }
    }
    if (state.gameStarted && !state.isDead && (player.grapple.state === 'shooting_short' || player.grapple.state === 'pulling' || player.grapple.state === 'shooting_zip' || player.grapple.state === 'anchoring_zip')) {
        const origin = getGrappleOrigin(player, false); drawGrappleRope(ctx, origin.x, origin.y, player.grapple.x, player.grapple.y, player.grapple.state);
    }

    for (const id in state.serverPlayers) { 
        const sp = state.serverPlayers[id];
        if (id !== socket.id && (sp.z > 0 || (!sp.isSneaking && !sp.isSliding)) && !isPlayerInSmoke(sp.x, sp.y) && !isSightBlockedBySmoke(player.x, player.y, sp.x, sp.y)) { 
            if (!hasLineOfSight(player.x, player.y, sp.x, sp.y, false)) continue;
            ctx.save(); if (sp.elevation === 1) { ctx.translate(sp.x, sp.y); ctx.scale(1.1, 1.1); ctx.translate(-sp.x, -sp.y); }
            drawOtherPlayer(ctx, sp, state.myTeam, (c, sc) => drawAirborneBlood(c, id, sp.x, sp.y, sc)); ctx.restore();
        }
    }
    
    if (state.gameStarted && !state.isDead && (player.z > 0 || (!isActionPressed('sneak') && !player.isSliding))) {
        ctx.save(); if (player.elevation === 1) { ctx.translate(player.x, player.y); ctx.scale(1.1, 1.1); ctx.translate(-player.x, -player.y); }
        drawPlayer(ctx, state.myTeam, (c, sc) => drawAirborneBlood(c, socket.id, player.x, player.y, sc)); ctx.restore(); 
    }
    
    const localFlashImg = (player.weapon === 'shotgun' && assets.images.muzzle_flash_shotgun) ? assets.images.muzzle_flash_shotgun : assets.images.muzzle_flash;
    if (player.muzzleFlash > 0 && localFlashImg && WEAPONS[player.weapon]) {
        const bp = getBarrelPosition(player); const mImg = localFlashImg; const mScale = 1.28 + Math.random() * 0.32;
        ctx.save(); ctx.translate(bp.x, bp.y); ctx.rotate(player.angle); ctx.globalAlpha = player.muzzleFlash / 3;
        ctx.drawImage(mImg, 0, -mImg.height * mScale / 2, mImg.width * mScale, mImg.height * mScale); ctx.restore();
    }

    for (const id in state.serverPlayers) {
        const sp = state.serverPlayers[id];
        const otherFlashImg = (sp.weapon === 'shotgun' && assets.images.muzzle_flash_shotgun) ? assets.images.muzzle_flash_shotgun : assets.images.muzzle_flash;
        if (sp.muzzleFlash > 0 && otherFlashImg) {
            const bp = getBarrelPosition(sp); const mImg = otherFlashImg; const mScale = 1.28 + Math.random() * 0.32;
            ctx.save(); ctx.translate(bp.x, bp.y); ctx.rotate(sp.angle); ctx.globalAlpha = sp.muzzleFlash / 3;
            ctx.drawImage(mImg, 0, -mImg.height * mScale / 2, mImg.width * mScale, mImg.height * mScale); ctx.restore();
        }
    }

    drawGrenades(ctx, true, isOnLowWall); 
    if (state.gameStarted && !state.isDead && !shield.isDeployed) drawShield(ctx); 

    drawParallaxBars(ctx, camera, canvas, player);

    if (state.gameStarted && !state.isDead) {
        let visionObstacles = walls.filter(w => !w.isLow);
        for (const s of smokeClouds) {
            if (s.life <= 0) continue; 
            let minX = Math.min(...s.polygon.map(p=>p.x)); let maxX = Math.max(...s.polygon.map(p=>p.x)); let minY = Math.min(...s.polygon.map(p=>p.y)); let maxY = Math.max(...s.polygon.map(p=>p.y));
            let w = maxX - minX; let h = maxY - minY; let cx = minX + w/2; let cy = minY + h/2;
            visionObstacles.push({ x: cx - (w*0.4), y: cy - (h*0.15), width: w*0.8, height: h*0.3, isLow: false });
            visionObstacles.push({ x: cx - (w*0.15), y: cy - (h*0.4), width: w*0.3, height: h*0.8, isLow: false });
        }
        drawVision(ctx, player, visionObstacles, camera, canvas); 
        drawParallaxWalls(ctx, camera, canvas, player);
        drawParallaxDoors(ctx, camera, canvas, player);
    }
    
    for (const s of smokeClouds) {
        if (assets && assets.loaded === assets.total && assets.images.grenade_smoke) {
            const img = assets.images.grenade_smoke; const fw = 128; const fh = 128; const SCALE = 4.5; const OFFSET_X = -15; const OFFSET_Y = -7;
            ctx.save(); ctx.translate(s.x + OFFSET_X, s.y + OFFSET_Y); ctx.globalAlpha = 1.0; 
            ctx.drawImage(img, s.frame * fw, 0, fw, fh, -(fw * SCALE)/2, -(fh * SCALE)/2, fw * SCALE, fh * SCALE); ctx.restore();
        } else {
            if (s.life <= 0) continue; 
            ctx.fillStyle = `rgba(100, 110, 105, 1.0)`; ctx.beginPath();
            let pts = s.polygon; let xc0 = (pts[0].x + pts[pts.length - 1].x) / 2; let yc0 = (pts[0].y + pts[pts.length - 1].y) / 2; ctx.moveTo(xc0, yc0);
            for (let j = 0; j < pts.length - 1; j++) { let xc = (pts[j].x + pts[j + 1].x) / 2; let yc = (pts[j].y + pts[j + 1].y) / 2; ctx.quadraticCurveTo(pts[j].x, pts[j].y, xc, yc); }
            ctx.quadraticCurveTo(pts[pts.length - 1].x, pts[pts.length - 1].y, xc0, yc0); ctx.fill();
        }
    }

    for (let i = state.activeFlashbangs.length - 1; i >= 0; i--) {
        const fb = state.activeFlashbangs[i]; const elapsed = Date.now() - fb.startTime;
        if (elapsed > 500) { state.activeFlashbangs.splice(i, 1); continue; }
        const isBlink = Math.floor(elapsed / 100) % 2 === 0; 
        ctx.fillStyle = isBlink ? "#ffffff" : "#fd1a00"; ctx.beginPath(); ctx.arc(fb.x, fb.y, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = isBlink ? "rgba(253, 26, 0, 0.9)" : "rgba(255, 255, 255, 0.9)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(fb.x, fb.y, 12 + (elapsed / 500) * 15, 0, Math.PI * 2); ctx.stroke();
    }

    for (let i = state.flashbangVisuals.length - 1; i >= 0; i--) {
        const f = state.flashbangVisuals[i]; f.life--;
        if (f.life <= 0) state.flashbangVisuals.splice(i, 1); else { const alpha = f.life / f.maxLife; ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`; ctx.beginPath(); ctx.arc(f.x, f.y, 250 * (1 - alpha), 0, Math.PI * 2); ctx.fill(); }
    }

    drawProjectiles(ctx);

    for (const h of wallHoles) {
        const alpha = h.life / h.maxLife; ctx.strokeStyle = `rgba(253, 26, 0, ${alpha * 0.7})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(h.startX, h.startY); ctx.lineTo(h.endX, h.endY); ctx.stroke();
        ctx.fillStyle = `rgba(253, 26, 0, ${alpha})`; ctx.beginPath(); ctx.arc(h.endX, h.endY, 3, 0, Math.PI * 2); ctx.fill();
    }

    drawOverhead(ctx, canvas);

    ctx.restore();

    // ==============================================
    // SCREEN SPACE RENDERING (UI, Scopes, HUD)
    // ==============================================
    if (!state.gameStarted || state.terminalActive) return;
    
    // Wir packen die benötigten Daten für die Minimap zusammen
    const mapData = { currentMapWidth, currentMapHeight, elevations, walls, smokeClouds, fireZones };
    const helpers = { hasLineOfSight, isSightBlockedBySmoke, isPlayerInSmoke };

    drawMinimap(ctx, canvas, player, state, camera, socket.id, mapData, helpers);

    if (keys['tab'] && state.gameStarted && !state.terminalActive) {
        drawScoreboard(ctx);
    }

    drawHUD(ctx, canvas, player, state, mouse, camera, hitmarkers, damageIndicators, interactables, hackZones, shield);
    drawOverlays(ctx, canvas, state, player);
}

let lastTime = performance.now();
let accumulator = 0;
const TICK_RATE = 144; 
const TICK_INTERVAL = 1000 / TICK_RATE;

function gameLoop(currentTime) {
    requestAnimationFrame(gameLoop);
    let frameTime = currentTime - lastTime;
    lastTime = currentTime;
    if (frameTime > 250) frameTime = 250; 
    accumulator += frameTime;
    while (accumulator >= TICK_INTERVAL) {
        update(); 
        accumulator -= TICK_INTERVAL;
    }
    draw();
}
requestAnimationFrame(gameLoop);