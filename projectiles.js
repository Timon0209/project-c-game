// projectiles.js
import { getShieldSegment } from './shield.js';
import { isActionPressed, mouse } from './input.js'; 
import { camera, triggerShake } from './camera.js';
import { GAME_CONFIG, WEAPONS } from './config.js';
import { distToSegment } from './utils.js';
import { playSound } from './audioEngine.js';
import { state } from './state.js'; // NEU: Damit die Kugeln die Türen aus dem Speicher lesen können

export { WEAPONS }; 

export let projectiles = [];
export let foreignTracers = [];
export let wallHoles = [];
export let hitmarkers = [];

let lastShotTime = 0; 
let isReloading = false; 
let reloadStartTime = 0; 
let reloadTimeoutId = null; 
let currentWeapon = 'rifle';

export let weaponAmmo = {};
export let weaponReloadProgress = {}; 

const RELOAD_CHECKPOINTS = [0.0, 0.3, 0.6];
export function getAmmo(weaponName) {
    if (weaponAmmo[weaponName] === undefined && WEAPONS[weaponName]) {
        weaponAmmo[weaponName] = WEAPONS[weaponName].maxAmmo;
    }
    return weaponAmmo[weaponName] || 0;
}

export function getIsReloading() { return isReloading; }

export function getBarrelPosition(player) {
    let scale = 1;
    if (player.z > 0) scale = 1 + (player.z / 20) * 0.1; 
    else if (player.isSliding || isActionPressed('sneak')) scale = 0.85;
    let baseForward = 85; let baseSide = 12;
    if (player.weapon === 'pistol') { baseForward = 50; baseSide = 10; } 
    else if (player.weapon === 'sniper') { baseForward = 100; baseSide = 12; }
    else if (player.weapon === 'shotgun') { baseForward = 78; baseSide = 12; }
    if (player.z > 0) { baseForward -= 15; baseSide += 5; }
    const actualForward = baseForward * scale; 
    const actualSide = baseSide * scale * (player.shoulderSide || 1); 
    return {
        x: player.x + Math.cos(player.angle) * actualForward - Math.sin(player.angle) * actualSide,
        y: player.y + Math.sin(player.angle) * actualForward + Math.cos(player.angle) * actualSide,
        actualForward: actualForward 
    };
}

export function resetAmmo() { 
    for (const wName in WEAPONS) {
        weaponAmmo[wName] = WEAPONS[wName].maxAmmo;
        weaponReloadProgress[wName] = 0; 
    }
    isReloading = false; 
    if (reloadTimeoutId) clearTimeout(reloadTimeoutId); 
}

export function getReloadProgress() { 
    if (!isReloading || !WEAPONS[currentWeapon]) return weaponReloadProgress[currentWeapon] || 0; 
    const elapsed = Date.now() - reloadStartTime; 
    return Math.min(elapsed / WEAPONS[currentWeapon].reloadTime, 1); 
}

function scheduleNextShell(wpn, weaponName) {
    reloadStartTime = Date.now();
    reloadTimeoutId = setTimeout(() => {
        if (!isReloading || currentWeapon !== weaponName) return;
        weaponAmmo[weaponName] = Math.min(wpn.maxAmmo, getAmmo(weaponName) + 1);
        if (weaponAmmo[weaponName] < wpn.maxAmmo) {
            playSound('reload', null, null, { volume: 0.7, pitch: 1.15, pitchRandomness: 0.05, isUI: true });
            scheduleNextShell(wpn, weaponName);
        } else {
            isReloading = false;
        }
    }, wpn.reloadTime);
}

export function reload(shield, weaponName) {
    const wpn = WEAPONS[weaponName];
    if (!wpn || isReloading || getAmmo(weaponName) === wpn.maxAmmo) return;

    currentWeapon = weaponName;
    isReloading = true;

    let reloadSound = 'reload';
    if (weaponName === 'pistol') reloadSound = 'pistol_reload';
    if (weaponName === 'sniper') reloadSound = 'sniper_reload';

    playSound(reloadSound, null, null, { volume: 0.8, pitch: wpn.shellReload ? 1.15 : 1.0, pitchRandomness: 0.05, isUI: true });

    if (wpn.shellReload) {
        weaponReloadProgress[weaponName] = 0;
        scheduleNextShell(wpn, weaponName);
        return;
    }

    let savedProgress = weaponReloadProgress[weaponName] || 0;
    let timeAlreadySpent = savedProgress * wpn.reloadTime;
    reloadStartTime = Date.now() - timeAlreadySpent;

    reloadTimeoutId = setTimeout(() => {
        if (isReloading) {
            weaponAmmo[currentWeapon] = wpn.maxAmmo;
            weaponReloadProgress[currentWeapon] = 0;
            isReloading = false;
        }
    }, wpn.reloadTime - timeAlreadySpent);
}

export function cancelReload() {
    if (isReloading) {
        if (reloadTimeoutId) clearTimeout(reloadTimeoutId);
        isReloading = false;

        const wpn = WEAPONS[currentWeapon];
        if (wpn) {
            if (wpn.shellReload) {
                weaponReloadProgress[currentWeapon] = 0;
                return;
            }
            let exactProgress = (Date.now() - reloadStartTime) / wpn.reloadTime;
            let snappedProgress = 0;
            for (let cp of RELOAD_CHECKPOINTS) {
                if (exactProgress >= cp) snappedProgress = cp;
            }
            weaponReloadProgress[currentWeapon] = snappedProgress;
        }
    }
}

export function getCurrentSpread(player) {
    let baseSpread = WEAPONS[player.weapon].spread;
    if (player.weapon === 'shotgun') {
        if (player.isScoping) baseSpread *= 0.75;
        if (player.isJumping) baseSpread *= 1.5;
        else if (player.isSprinting) baseSpread *= 1.35;
        else if (player.isSliding) baseSpread *= 1.15;
        else if (isActionPressed('sneak')) baseSpread *= 0.9;
        return baseSpread;
    }
    if (player.weapon === 'sniper') baseSpread = player.isScoping ? 0.001 : 0.4;
    else if (player.isScoping) baseSpread *= 0.3;
    if (player.isJumping) baseSpread *= 4.0;
    else if (player.isSprinting) baseSpread *= 3.0;
    else if (player.isSliding) baseSpread *= 1.5;
    else if (isActionPressed('sneak')) baseSpread *= 0.5;
    return baseSpread;
}

function castPelletRay(startX, startY, finalAngle, maxDist, wpn, player, serverPlayers, socketId, walls, shieldObj, allShields, shooterIsLow, shooterElev, myTeam) {
    const cosA = Math.cos(finalAngle);
    const sinA = Math.sin(finalAngle);
    let bestDist = maxDist;
    let wallHit = null;
    let shieldHit = null;
    let playerHitResult = null;
    let pixelsInWall = 0;
    let wallEnterX = null;
    let wallEnterY = null;
    let penetratedAnyWall = false;
    const crossedLowWalls = new Set();
    const crossedShields = new Set();

    for (let i = 0; i < maxDist; i += 5) {
        let cx = startX + cosA * i;
        let cy = startY + sinA * i;
        let hitW = false;
        let hitWallIndex = -1;

        for (const sh of allShields) {
            const perp = sh.s.angle + Math.PI / 2;
            const x1 = sh.s.centerX + Math.cos(perp) * (sh.s.length / 2);
            const y1 = sh.s.centerY + Math.sin(perp) * (sh.s.length / 2);
            const x2 = sh.s.centerX - Math.cos(perp) * (sh.s.length / 2);
            const y2 = sh.s.centerY - Math.sin(perp) * (sh.s.length / 2);
            if (distToSegment(cx, cy, x1, y1, x2, y2) <= 10) crossedShields.add(sh.id);
        }

        for (const id in state.doors) {
            const d = state.doors[id];
            if (d.currentAngle === undefined) continue;
            const endX = d.x + Math.cos(d.currentAngle) * d.width;
            const endY = d.y + Math.sin(d.currentAngle) * d.width;
            if (distToSegment(cx, cy, d.x, d.y, endX, endY) <= (d.thickness / 2) + 2) {
                hitW = true;
                break;
            }
        }

        if (!hitW) {
            for (let wIndex = 0; wIndex < walls.length; wIndex++) {
                const w = walls[wIndex];
                if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) {
                    if (w.type === 'metal_bars' || (w.type === 'window' && w.isBroken)) continue;
                    if (w.isLow) {
                        let wallElev = w.elevation || 0;
                        if (shooterElev > wallElev) { crossedLowWalls.add(wIndex); continue; }
                        if (shooterIsLow && player.z === 0) { hitW = true; hitWallIndex = wIndex; break; }
                        const dxToWall = Math.max(0, w.x - player.x, player.x - (w.x + w.width));
                        const dyToWall = Math.max(0, w.y - player.y, player.y - (w.y + w.height));
                        if (Math.sqrt(dxToWall * dxToWall + dyToWall * dyToWall) <= GAME_CONFIG.COVER_SAFE_DISTANCE || player.z > 0) {
                            crossedLowWalls.add(wIndex);
                            continue;
                        }
                    }
                    hitW = true;
                    hitWallIndex = wIndex;
                    break;
                }
            }
        }

        if (hitW) {
            if (hitWallIndex !== -1) {
                const w = walls[hitWallIndex];
                if (w.type === 'window' && !w.isBroken) {
                    bestDist = i;
                    wallHit = { index: hitWallIndex, dmg: wpn.damage };
                    wallHoles.push({ startX: cx - cosA * 5, startY: cy - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
                    break;
                }
            }
            if (wallEnterX === null) { wallEnterX = cx; wallEnterY = cy; }
            pixelsInWall += 5;
            penetratedAnyWall = true;
            if (pixelsInWall > wpn.penetration) {
                bestDist = i;
                wallHoles.push({ startX: wallEnterX - cosA * 5, startY: wallEnterY - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
                break;
            }
        } else if (wallEnterX !== null) {
            wallHoles.push({ startX: wallEnterX - cosA * 5, startY: wallEnterY - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
            wallEnterX = null;
        }

        let hitTarget = false;
        for (const id in serverPlayers) {
            const target = serverPlayers[id];
            if (!target || target.isDead) continue;
            if (myTeam !== 'none' && myTeam === target.team && id !== socketId) continue;

            let targetProtectedByWall = false;
            if (target.isSneaking && shooterElev !== 1) {
                for (const wIndex of crossedLowWalls) {
                    const w = walls[wIndex];
                    if (target.x >= w.x - GAME_CONFIG.COVER_SAFE_DISTANCE && target.x <= w.x + w.width + GAME_CONFIG.COVER_SAFE_DISTANCE &&
                        target.y >= w.y - GAME_CONFIG.COVER_SAFE_DISTANCE && target.y <= w.y + w.height + GAME_CONFIG.COVER_SAFE_DISTANCE) {
                        targetProtectedByWall = true;
                        break;
                    }
                }
                if (!targetProtectedByWall) {
                    for (const sid of crossedShields) {
                        let s = sid === socketId ? shieldObj : (serverPlayers[sid] ? { centerX: serverPlayers[sid].shieldX, centerY: serverPlayers[sid].shieldY, angle: serverPlayers[sid].shieldAngle, length: serverPlayers[sid].shieldLength || 80 } : null);
                        if (s) {
                            const perp = s.angle + Math.PI / 2;
                            const x1 = s.centerX + Math.cos(perp) * (s.length / 2);
                            const y1 = s.centerY + Math.sin(perp) * (s.length / 2);
                            const x2 = s.centerX - Math.cos(perp) * (s.length / 2);
                            const y2 = s.centerY - Math.sin(perp) * (s.length / 2);
                            if (distToSegment(target.x, target.y, x1, y1, x2, y2) <= GAME_CONFIG.COVER_SAFE_DISTANCE + 10) {
                                targetProtectedByWall = true;
                                break;
                            }
                        }
                    }
                }
            }
            if (targetProtectedByWall) continue;

            let dmgMultiplier = (wpn.penetration > 0 && pixelsInWall > 0) ? (1 - (pixelsInWall / wpn.penetration)) : 1;
            let falloffMult = 1.0;
            if (wpn.falloffStart !== undefined && i > wpn.falloffStart) {
                if (i >= wpn.falloffEnd) falloffMult = wpn.minDamageMult;
                else falloffMult = 1.0 - (((i - wpn.falloffStart) / (wpn.falloffEnd - wpn.falloffStart)) * (1.0 - wpn.minDamageMult));
            }
            const actualDamage = wpn.damage * dmgMultiplier * falloffMult;

            let hitTargetShield = false;
            if ((target.shieldDeployed || target.shieldEquipped) && !target.shieldBroken && target.shieldHp > 0) {
                if (!target.shieldDeployed || shooterIsLow) {
                    const sX = target.shieldX; const sY = target.shieldY; const sAngle = target.shieldAngle;
                    if (sX !== undefined && sY !== undefined && sAngle !== undefined) {
                        const sLen = target.shieldLength || (target.shieldDeployed ? 80 : 40);
                        const perp = sAngle + Math.PI / 2;
                        const x1 = sX + Math.cos(perp) * (sLen / 2); const y1 = sY + Math.sin(perp) * (sLen / 2);
                        const x2 = sX - Math.cos(perp) * (sLen / 2); const y2 = sY - Math.sin(perp) * (sLen / 2);
                        if (distToSegment(cx, cy, x1, y1, x2, y2) <= 12) hitTargetShield = true;
                    }
                }
            }
            if (hitTargetShield) {
                bestDist = i;
                hitTarget = true;
                shieldHit = { id, dmg: actualDamage };
                break;
            }

            if (id === socketId) continue;
            if ((player.z > 0 && target.z === 0 && !target.isJumping) || (target.z > 0 && player.z === 0 && !player.isJumping)) continue;

            const targetElev = target.elevation || 0;
            const bodyRadius = target.isSneaking || target.isSliding ? 20 : 25;
            if (Math.hypot(target.y - cy, target.x - cx) <= bodyRadius) {
                const t = (target.x - startX) * cosA + (target.y - startY) * sinA;
                const minDistanceToRay = Math.hypot(target.x - (startX + cosA * t), target.y - (startY + sinA * t));
                const willHitHead = minDistanceToRay <= 10;
                if (shooterElev === 0 && targetElev === 1 && !willHitHead) continue;

                bestDist = i;
                hitTarget = true;
                playerHitResult = {
                    id, x: cx, y: cy, angle: finalAngle,
                    isHeadshot: willHitHead, isWallbang: penetratedAnyWall,
                    dmg: actualDamage * (willHitHead ? GAME_CONFIG.HEADSHOT_MULTIPLIER : 1)
                };
                break;
            }
        }
        if (hitTarget) {
            if (wallEnterX !== null) wallHoles.push({ startX: wallEnterX - cosA * 5, startY: wallEnterY - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
            break;
        }
    }
    return { bestDist, wallHit, shieldHit, playerHitResult };
}

export function shoot(player, serverPlayers, socketId, walls, shieldObj, onHitPlayer, onHitShield, onHitWall, myTeam) {
    const wpn = WEAPONS[player.weapon]; if (!wpn) return null;
    if (isReloading) {
        if (wpn.shellReload && getAmmo(player.weapon) > 0) cancelReload();
        else return null;
    }
    if (getAmmo(player.weapon) <= 0) { reload(shieldObj, player.weapon); return null; }
    const now = Date.now(); if (now - lastShotTime < wpn.fireRate) return null;

    weaponAmmo[player.weapon]--; 
    lastShotTime = now;

    if (player.weapon !== 'hands' && player.weapon !== 'tactical') {
        const perp = player.angle + Math.PI / 2;
        const dropX = player.x + Math.cos(perp) * 15;
        const dropY = player.y + Math.sin(perp) * 15;
        
        setTimeout(() => {
            import('./audioEngine.js').then(module => {
                module.playSound('casing_drop', dropX, dropY, { volume: 0.12, pitchRandomness: 0.2, maxDist: 600 });
            });
        }, 70 + Math.random() * 30); 
    }

    if (player.weapon === 'sniper') triggerShake(25);
    else if (player.weapon === 'shotgun') triggerShake(18);
    else if (player.weapon === 'rifle') triggerShake(9);
    else if (player.weapon === 'pistol') triggerShake(4);
    if (getAmmo(player.weapon) <= 0) reload(shieldObj, player.weapon);

    let soundName = 'rifle_fire';
    if (player.weapon === 'pistol') soundName = 'pistol_fire';
    if (player.weapon === 'sniper' || player.weapon === 'shotgun') soundName = 'sniper_fire';
    
    playSound(soundName, player.x, player.y, { 
        volume: 0.7, 
        pitch: player.weapon === 'shotgun' ? 0.8 : 1.0,
        pitchRandomness: 0.06, 
        useReverb: true 
    });

    const barrelPos = getBarrelPosition(player);
    const barrelX = barrelPos.x; const barrelY = barrelPos.y;
    let startX = barrelX; let startY = barrelY;
    
    let shooterIsLow = isActionPressed('sneak') || player.isSliding;
    const shooterElev = player.elevation || 0; 

    const distToBarrel = Math.hypot(barrelY - player.y, barrelX - player.x);
    const stepsToBarrel = distToBarrel / 5;
    const dxBarrel = (barrelX - player.x) / stepsToBarrel; const dyBarrel = (barrelY - player.y) / stepsToBarrel;

    let cxTest = player.x; let cyTest = player.y;
    for (let j = 0; j < stepsToBarrel; j++) {
        cxTest += dxBarrel; cyTest += dyBarrel;
        let hitW = false;
        
        // NEU: Kollisionstest des Waffenlaufs in Türen
        for (const id in state.doors) {
            const d = state.doors[id];
            if (d.currentAngle === undefined) continue;
            const endX = d.x + Math.cos(d.currentAngle) * d.width;
            const endY = d.y + Math.sin(d.currentAngle) * d.width;
            if (distToSegment(cxTest, cyTest, d.x, d.y, endX, endY) <= (d.thickness / 2)) {
                hitW = true; break;
            }
        }
        
        if (!hitW) {
            for (const w of walls) {
                if (cxTest >= w.x && cxTest <= w.x + w.width && cyTest >= w.y && cyTest <= w.y + w.height) {
                    if (w.type === 'metal_bars' || (w.type === 'window' && w.isBroken)) continue;
                    if (w.isLow) {
                        let wallElev = w.elevation || 0;
                        if (shooterElev > wallElev) continue; 
                        
                        if (shooterIsLow && player.z === 0) {
                            hitW = true; break;
                        } else {
                            if (player.z > 0) continue;
                            const distToCover = Math.max(0, Math.min(Math.abs(player.x - w.x), Math.abs(player.x - (w.x + w.width)))) + Math.max(0, Math.min(Math.abs(player.y - w.y), Math.abs(player.y - (w.y + w.height))));
                            if (distToCover <= GAME_CONFIG.COVER_SAFE_DISTANCE) continue;
                        }
                    }
                    hitW = true; break;
                }
            }
        }
        if (hitW) { startX = cxTest; startY = cyTest; break; }
    }

    const worldMouseX = mouse.x + camera.x; const worldMouseY = mouse.y + camera.y;
    const distFromCenter = Math.hypot(worldMouseY - player.y, worldMouseX - player.x);
    let aimAngle = player.angle; 
    if (distFromCenter > barrelPos.actualForward) aimAngle = Math.atan2(worldMouseY - startY, worldMouseX - startX);

    const actualSpread = getCurrentSpread(player);
    const pelletCount = wpn.pellets || 1;
    const maxDist = wpn.maxRange || 2000;
    const pelletResults = [];
    const playerDmgMap = {};
    const shieldDmgMap = {};
    const wallDmgMap = {};
    let hitInfo = null;
    const allShields = [];
    if (shieldObj.isDeployed && !shieldObj.isBroken && shieldObj.hp > 0) allShields.push({ id: socketId, s: shieldObj });
    for (const id in serverPlayers) {
        const sp = serverPlayers[id];
        if (sp.shieldDeployed && !sp.shieldBroken && sp.shieldHp > 0) {
            allShields.push({ id, s: { centerX: sp.shieldX, centerY: sp.shieldY, angle: sp.shieldAngle, length: sp.shieldLength || 80 } });
        }
    }

    for (let pIdx = 0; pIdx < pelletCount; pIdx++) {
        let finalAngle;
        if (pelletCount === 1) {
            finalAngle = aimAngle + (Math.random() - 0.5) * actualSpread;
        } else {
            const step = actualSpread / (pelletCount - 1);
            const jitter = (Math.random() - 0.5) * step * 0.45;
            finalAngle = aimAngle - actualSpread / 2 + pIdx * step + jitter;
        }
        const res = castPelletRay(startX, startY, finalAngle, maxDist, wpn, player, serverPlayers, socketId, walls, shieldObj, allShields, shooterIsLow, shooterElev, myTeam);
        const endX = startX + Math.cos(finalAngle) * res.bestDist;
        const endY = startY + Math.sin(finalAngle) * res.bestDist;
        projectiles.push({ startX, startY, x: startX, y: startY, endX, endY, angle: finalAngle, speed: wpn.speed, maxDist: res.bestDist, currentDist: 0 });
        pelletResults.push({ finalAngle, maxDist: res.bestDist });

        if (res.wallHit) wallDmgMap[res.wallHit.index] = (wallDmgMap[res.wallHit.index] || 0) + res.wallHit.dmg;
        if (res.shieldHit) shieldDmgMap[res.shieldHit.id] = (shieldDmgMap[res.shieldHit.id] || 0) + res.shieldHit.dmg;
        if (res.playerHitResult) {
            const h = res.playerHitResult;
            if (!playerDmgMap[h.id]) playerDmgMap[h.id] = { dmg: 0, isHeadshot: false, isWallbang: false };
            playerDmgMap[h.id].dmg += h.dmg;
            if (h.isHeadshot) playerDmgMap[h.id].isHeadshot = true;
            if (h.isWallbang) playerDmgMap[h.id].isWallbang = true;
            if (!hitInfo || (h.isHeadshot && !hitInfo.isHeadshot)) {
                hitInfo = { targetId: h.id, x: h.x, y: h.y, angle: h.angle, isHeadshot: h.isHeadshot };
            }
        }
    }

    for (const wIndex in wallDmgMap) onHitWall(Number(wIndex), wallDmgMap[wIndex]);
    for (const sid in shieldDmgMap) {
        onHitShield(sid, shieldDmgMap[sid]);
        hitmarkers.push({ life: 20, maxLife: 20, type: 'shield' });
    }
    let anyHeadshot = false;
    let anyFlesh = false;
    for (const pid in playerDmgMap) {
        const entry = playerDmgMap[pid];
        onHitPlayer(pid, entry.dmg);
        hitmarkers.push({ life: 20, maxLife: 20, isWallbang: entry.isWallbang, type: entry.isHeadshot ? 'headshot' : 'flesh' });
        if (entry.isHeadshot) anyHeadshot = true;
        else anyFlesh = true;
    }
    if (anyHeadshot) playSound('headshot', null, null, { volume: 1.0, isUI: true });
    else if (anyFlesh) playSound('hitmarker', null, null, { volume: 0.8, pitchRandomness: 0.1, isUI: true });

    const out = {
        startX, startY,
        finalAngle: pelletResults[0].finalAngle,
        weapon: player.weapon,
        senderId: socketId,
        maxDist: pelletResults[0].maxDist,
        hitInfo
    };
    if (pelletCount > 1) out.pellets = pelletResults;
    return out;

    let legacyMaxDist = 2000; let legacyBestDist = legacyMaxDist;
    let legacyHitInfo = null;
    let pixelsInWall = 0; let wallEnterX = null; let wallEnterY = null; let penetratedAnyWall = false;

    const crossedLowWalls = new Set();
    const crossedShields = new Set(); 

    const legacyAllShields = [];
    if (shieldObj.isDeployed && !shieldObj.isBroken && shieldObj.hp > 0) legacyAllShields.push({id: socketId, s: shieldObj});
    for (const id in serverPlayers) {
        const sp = serverPlayers[id];
        if (sp.shieldDeployed && !sp.shieldBroken && sp.shieldHp > 0) {
            legacyAllShields.push({id: id, s: {centerX: sp.shieldX, centerY: sp.shieldY, angle: sp.shieldAngle, length: sp.shieldLength||80}});
        }
    }

    for (let i = 0; i < maxDist; i += 5) {
        let cx = startX + cosA * i; let cy = startY + sinA * i;
        let hitW = false; let hitWallIndex = -1; let hitDoorId = null;
        
        for (const sh of legacyAllShields) {
            const perp = sh.s.angle + Math.PI / 2;
            const x1 = sh.s.centerX + Math.cos(perp) * (sh.s.length / 2);
            const y1 = sh.s.centerY + Math.sin(perp) * (sh.s.length / 2);
            const x2 = sh.s.centerX - Math.cos(perp) * (sh.s.length / 2);
            const y2 = sh.s.centerY - Math.sin(perp) * (sh.s.length / 2);
            
            if (distToSegment(cx, cy, x1, y1, x2, y2) <= 10) {
                crossedShields.add(sh.id);
            }
        }

        // NEU: Kugel-Kollision mit den rotierenden Türen
        for (const id in state.doors) {
            const d = state.doors[id];
            if (d.currentAngle === undefined) continue;
            
            const endX = d.x + Math.cos(d.currentAngle) * d.width;
            const endY = d.y + Math.sin(d.currentAngle) * d.width;
            
            // Wenn die Kugel den Holzkörper der Tür berührt
            if (distToSegment(cx, cy, d.x, d.y, endX, endY) <= (d.thickness / 2) + 2) {
                hitW = true; hitDoorId = id; break;
            }
        }

        if (!hitW) {
            for (let wIndex = 0; wIndex < walls.length; wIndex++) {
                const w = walls[wIndex];
                if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) {
                    if (w.type === 'metal_bars' || (w.type === 'window' && w.isBroken)) continue;

                    if (w.isLow) {
                        let wallElev = w.elevation || 0;
                        if (shooterElev > wallElev) { crossedLowWalls.add(wIndex); continue; }

                        if (shooterIsLow && player.z === 0) {
                            hitW = true; hitWallIndex = wIndex; break;
                        } else {
                            const dxToWall = Math.max(0, w.x - player.x, player.x - (w.x + w.width));
                            const dyToWall = Math.max(0, w.y - player.y, player.y - (w.y + w.height));
                            if (Math.sqrt(dxToWall * dxToWall + dyToWall * dyToWall) <= GAME_CONFIG.COVER_SAFE_DISTANCE) { crossedLowWalls.add(wIndex); continue; }
                            
                            if (player.z > 0) { crossedLowWalls.add(wIndex); continue; }
                        }
                    }
                    hitW = true; hitWallIndex = wIndex; break;
                }
            }
        }

        if (hitW) {
            if (hitWallIndex !== -1) {
                const w = walls[hitWallIndex];
                if (w.type === 'window' && !w.isBroken) {
                    bestDist = i; onHitWall(hitWallIndex, wpn.damage); 
                    wallHoles.push({ startX: cx - cosA * 5, startY: cy - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
                    break; 
                }
            }

            if (wallEnterX === null) { wallEnterX = cx; wallEnterY = cy; }
            pixelsInWall += 5; penetratedAnyWall = true;

            // Die Kugel bleibt in der Tür/Wand stecken!
            if (pixelsInWall > wpn.penetration) {
                bestDist = i;
                wallHoles.push({ startX: wallEnterX - cosA * 5, startY: wallEnterY - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
                break;
            }
        } else {
            if (wallEnterX !== null) {
                wallHoles.push({ startX: wallEnterX - cosA * 5, startY: wallEnterY - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
                wallEnterX = null; 
            }
        }

        let playerHit = false;
        for (const id in serverPlayers) {
            const target = serverPlayers[id];
            if (!target || target.isDead) continue;
            if (myTeam !== 'none' && myTeam === target.team && id !== socketId) continue;

            let targetProtectedByWall = false;
            if (target.isSneaking && shooterElev !== 1) { 
                for (const wIndex of crossedLowWalls) {
                    const w = walls[wIndex];
                    if (target.x >= w.x - GAME_CONFIG.COVER_SAFE_DISTANCE && target.x <= w.x + w.width + GAME_CONFIG.COVER_SAFE_DISTANCE &&
                        target.y >= w.y - GAME_CONFIG.COVER_SAFE_DISTANCE && target.y <= w.y + w.height + GAME_CONFIG.COVER_SAFE_DISTANCE) {
                        targetProtectedByWall = true; break;
                    }
                }
                
                if (!targetProtectedByWall) {
                    for (const sid of crossedShields) {
                        let s = null;
                        if (sid === socketId) s = shieldObj;
                        else if (serverPlayers[sid]) s = {centerX: serverPlayers[sid].shieldX, centerY: serverPlayers[sid].shieldY, angle: serverPlayers[sid].shieldAngle, length: serverPlayers[sid].shieldLength||80};
                        
                        if (s) {
                            const perp = s.angle + Math.PI / 2;
                            const x1 = s.centerX + Math.cos(perp) * (s.length / 2);
                            const y1 = s.centerY + Math.sin(perp) * (s.length / 2);
                            const x2 = s.centerX - Math.cos(perp) * (s.length / 2);
                            const y2 = s.centerY - Math.sin(perp) * (s.length / 2);
                            if (distToSegment(target.x, target.y, x1, y1, x2, y2) <= GAME_CONFIG.COVER_SAFE_DISTANCE + 10) {
                                targetProtectedByWall = true; break;
                            }
                        }
                    }
                }
            }
            if (targetProtectedByWall) continue; 

            let isWallbang = penetratedAnyWall;
            let dmgMultiplier = 1; if (wpn.penetration > 0 && pixelsInWall > 0) dmgMultiplier = 1 - (pixelsInWall / wpn.penetration);
            
            let falloffMult = 1.0;
            if (wpn.falloffStart !== undefined && i > wpn.falloffStart) {
                if (i >= wpn.falloffEnd) { falloffMult = wpn.minDamageMult; } 
                else {
                    const dropRatio = (i - wpn.falloffStart) / (wpn.falloffEnd - wpn.falloffStart);
                    falloffMult = 1.0 - (dropRatio * (1.0 - wpn.minDamageMult));
                }
            }
            
            let actualDamage = wpn.damage * dmgMultiplier * falloffMult;
            let hitTargetShield = false;
            
            if ((target.shieldDeployed || target.shieldEquipped) && !target.shieldBroken && target.shieldHp > 0) {
                if (!target.shieldDeployed || shooterIsLow) {
                    const sX = target.shieldX; const sY = target.shieldY; const sAngle = target.shieldAngle;
                    if (sX !== undefined && sY !== undefined && sAngle !== undefined) {
                        const sLen = target.shieldLength || (target.shieldDeployed ? 80 : 40); const perp = sAngle + Math.PI / 2;
                        const x1 = sX + Math.cos(perp) * (sLen / 2); const y1 = sY + Math.sin(perp) * (sLen / 2);
                        const x2 = sX - Math.cos(perp) * (sLen / 2); const y2 = sY - Math.sin(perp) * (sLen / 2);
                        if (distToSegment(cx, cy, x1, y1, x2, y2) <= 12) hitTargetShield = true;
                    }
                }
            }
            if (hitTargetShield) { bestDist = i; playerHit = true; onHitShield(id, actualDamage); hitmarkers.push({ life: 20, maxLife: 20, type: 'shield' }); break; }

            if (id === socketId) continue; 

            let inZRange = true;
            if (player.z > 0 && target.z === 0 && !target.isJumping) inZRange = false;
            if (target.z > 0 && player.z === 0 && !player.isJumping) inZRange = false;
            if (!inZRange) continue;

            const targetElev = target.elevation || 0;
            const distToCenter = Math.hypot(target.y - cy, target.x - cx);
            const headRadius = 10;
            const bodyRadius = target.isSneaking || target.isSliding ? 20 : 25;

            if (distToCenter <= bodyRadius) {
                const t = (target.x - startX) * cosA + (target.y - startY) * sinA;
                const closestX = startX + cosA * t; const closestY = startY + sinA * t;
                const minDistanceToRay = Math.hypot(target.x - closestX, target.y - closestY);
                const willHitHead = (minDistanceToRay <= headRadius);

                let isHit = false; let isHeadshot = false;

                if (shooterElev === 0 && targetElev === 1) {
                    if (willHitHead) { isHit = true; isHeadshot = true; } 
                } else {
                    if (willHitHead) { isHit = true; isHeadshot = true; } else { isHit = true; isHeadshot = false; }
                }

                if (isHit) {
                    bestDist = i; playerHit = true;
                    hitInfo = { targetId: id, x: cx, y: cy, angle: finalAngle, isHeadshot };
                    const finalDmg = actualDamage * (isHeadshot ? GAME_CONFIG.HEADSHOT_MULTIPLIER : 1);
                    onHitPlayer(id, finalDmg);
                    hitmarkers.push({ life: 20, maxLife: 20, isWallbang: isWallbang, type: isHeadshot ? 'headshot' : 'flesh' });
                    if (isHeadshot) {
                        playSound('headshot', null, null, { volume: 1.0, isUI: true });
                    } else {
                        playSound('hitmarker', null, null, { volume: 0.8, pitchRandomness: 0.1, isUI: true });
                    }
                    break;
                }
            }
        }
        if (playerHit) {
            if (wallEnterX !== null) wallHoles.push({ startX: wallEnterX - cosA * 5, startY: wallEnterY - sinA * 5, endX: cx, endY: cy, life: 30, maxLife: 30 });
            break;
        }
    }

    let tracerEndX = startX + cosA * bestDist; let tracerEndY = startY + sinA * bestDist;
    projectiles.push({ startX: startX, startY: startY, x: startX, y: startY, endX: tracerEndX, endY: tracerEndY, angle: finalAngle, speed: wpn.speed, maxDist: bestDist, currentDist: 0 });
    return { startX: startX, startY: startY, finalAngle, weapon: player.weapon, senderId: socketId, maxDist: bestDist, hitInfo };
}

export function updateProjectiles(shieldObj, currentWeaponName) {
    if (isReloading) { 
        const wpn = WEAPONS[currentWeaponName]; 
        if (wpn && !wpn.shellReload && Date.now() - reloadStartTime >= wpn.reloadTime) { 
            isReloading = false; 
            weaponAmmo[currentWeaponName] = wpn.maxAmmo; 
            weaponReloadProgress[currentWeaponName] = 0; 
        } 
    }
    for (let i = projectiles.length - 1; i >= 0; i--) { const p = projectiles[i]; p.currentDist += p.speed; p.x = p.startX + Math.cos(p.angle) * p.currentDist; p.y = p.startY + Math.sin(p.angle) * p.currentDist; if (p.currentDist >= p.maxDist) projectiles.splice(i, 1); }
    for (let i = foreignTracers.length - 1; i >= 0; i--) { const t = foreignTracers[i]; t.currentDist += t.speed; if (t.currentDist >= t.maxDist) foreignTracers.splice(i, 1); }
    for (let i = hitmarkers.length - 1; i >= 0; i--) { hitmarkers[i].life--; if (hitmarkers[i].life <= 0) hitmarkers.splice(i, 1); }
    for (let i = wallHoles.length - 1; i >= 0; i--) { wallHoles[i].life--; if (wallHoles[i].life <= 0) wallHoles.splice(i, 1); }
}

export function addForeignTracer(data) {
    const wpn = WEAPONS[data.weapon] || WEAPONS['rifle'];
    const rays = Array.isArray(data.pellets) ? data.pellets : [{ finalAngle: data.finalAngle, maxDist: data.maxDist || 2000 }];
    for (const r of rays) {
        foreignTracers.push({ startX: data.startX, startY: data.startY, angle: r.finalAngle, speed: wpn.speed, currentDist: 0, maxDist: r.maxDist || 2000 });
    }
}

export function drawProjectiles(ctx) {
    for (const p of projectiles) {
        const tailLen = 80; const tailDist = Math.max(0, p.currentDist - tailLen);
        const drawStartX = p.startX + Math.cos(p.angle) * tailDist; 
        const drawStartY = p.startY + Math.sin(p.angle) * tailDist;
        const drawEndX = p.startX + Math.cos(p.angle) * p.currentDist; 
        const drawEndY = p.startY + Math.sin(p.angle) * p.currentDist;
        
        const grad = ctx.createLinearGradient(drawStartX, drawStartY, drawEndX, drawEndY);
        grad.addColorStop(0, "rgba(246, 245, 229, 0)"); 
        grad.addColorStop(1, "rgba(246, 245, 229, 1)"); 

        ctx.strokeStyle = grad;
        ctx.lineWidth = 3; 
        ctx.lineCap = "round";
        ctx.beginPath(); 
        ctx.moveTo(drawStartX, drawStartY); 
        ctx.lineTo(drawEndX, drawEndY); 
        ctx.stroke();
    }
    
    for (const t of foreignTracers) {
        const tailLen = 80; const tailDist = Math.max(0, t.currentDist - tailLen);
        const drawStartX = t.startX + Math.cos(t.angle) * tailDist; 
        const drawStartY = t.startY + Math.sin(t.angle) * tailDist;
        const drawEndX = t.startX + Math.cos(t.angle) * t.currentDist; 
        const drawEndY = t.startY + Math.sin(t.angle) * t.currentDist;
        
        const grad = ctx.createLinearGradient(drawStartX, drawStartY, drawEndX, drawEndY);
        grad.addColorStop(0, "rgba(246, 245, 229, 0)"); 
        grad.addColorStop(1, "rgba(246, 245, 229, 1)"); 

        ctx.strokeStyle = grad;
        ctx.lineWidth = 3; 
        ctx.lineCap = "round";
        ctx.beginPath(); 
        ctx.moveTo(drawStartX, drawStartY); 
        ctx.lineTo(drawEndX, drawEndY); 
        ctx.stroke();
    }
}

export function clearProjectiles() {
    projectiles.length = 0;
    foreignTracers.length = 0;
    wallHoles.length = 0;
    hitmarkers.length = 0;
}