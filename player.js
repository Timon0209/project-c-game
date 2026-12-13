// player.js
import { mouse, isActionPressed } from './input.js';
import { camera } from './camera.js';
import { walls, currentMapWidth, currentMapHeight, spawns, elevations } from './walls.js';
import { shield, getShieldSegment } from './shield.js';
import { GAME_CONFIG, ANIM_CONFIG } from './config.js';
import { distToSegment, lerpAngle } from './utils.js';
import { state } from './state.js'; // NEU: State importiert für die Tür-Kollision
import { playSound } from './audioEngine.js'; 

export const player = {
    x: -1000, y: -1000, radius: 25, speed: 1.95, angle: 0, 
    baseAngle: 0, walkCycle: 0, walkStrength: 0, moveDir: 0,       
    isMoving: false, weapon: 'rifle', hp: 100, maxHp: 100, isScoping: false, isSliding: false, 
    slideDx: 0, slideDy: 0, 
    loadout: { primary: 'rifle', secondary: 'pistol', melee: 'hands', system: 'shield' },
    grenadeInventory: {
        primary: { type: 'explosive', count: 2 }, 
        secondary: { type: 'flashbang', count: 1 } 
    },
    flashEndTime: 0,
    grapple: { state: 'idle', x: 0, y: 0, angle: 0, length: 0, startX: 0, startY: 0, zipTargetX: 0, zipTargetY: 0, anchorStartTime: 0, pendingZip: null },
    isGrappling: false, stamina: 100, z: 0, isJumping: false, isSprinting: false, 
    sprintDx: 0, sprintDy: 0, jumpBoost: 1.0, lastSafeX: -1000, lastSafeY: -1000,
    kills: 0, deaths: 0, ping: 0, elevation: 0, punchTimer: 0
};

let lastSpaceTime = 0; const SPACE_COOLDOWN = 1000; 
let lastSprintEndTime = 0; const SPRINT_COOLDOWN = 500; 
let jumpFramesRemaining = 0; const JUMP_DURATION = 45; 
let slideFramesRemaining = 0; const SLIDE_DURATION = 25;
let prevSpaceState = false;

const BASE_FOLLOW_SPEED = 0.1; const MAX_ROTATION_DIFF_DEGREES = 72; const MAX_ROTATION_DIFF = MAX_ROTATION_DIFF_DEGREES * (Math.PI / 180);

export function getMapSpawn() {
    let possibleSpawns = spawns.ffa;
    if (state.roomMode === 'tdm' || state.roomMode === 'knockout') {
        if (state.myTeam === 'red' && spawns.red.length > 0) possibleSpawns = spawns.red;
        else if (state.myTeam === 'blue' && spawns.blue.length > 0) possibleSpawns = spawns.blue;
    }
    if (!possibleSpawns || possibleSpawns.length === 0) return { x: currentMapWidth / 2, y: currentMapHeight / 2 };
    const spawn = possibleSpawns[Math.floor(Math.random() * possibleSpawns.length)];
    const offsetX = (Math.random() - 0.5) * 60; const offsetY = (Math.random() - 0.5) * 60;
    return { x: spawn.x + offsetX, y: spawn.y + offsetY };
}

export function refillGrenades() {
    if (player.grenadeInventory.primary.type) {
        if (player.grenadeInventory.primary.type === 'explosive') player.grenadeInventory.primary.count = 2;
        if (player.grenadeInventory.primary.type === 'smoke') player.grenadeInventory.primary.count = 2;
        if (player.grenadeInventory.primary.type === 'flashbang') player.grenadeInventory.primary.count = 2;
    }
    if (player.grenadeInventory.secondary.type) {
        player.grenadeInventory.secondary.count = 1; 
    }
}

export function resetPlayer() {
    const spawn = getMapSpawn(); 
    player.x = spawn.x; player.y = spawn.y; player.hp = player.maxHp;
    player.punchTimer = 0;
    player.weapon = player.loadout.primary; player.angle = 0; player.baseAngle = 0;
    player.isScoping = false; player.isSliding = false; player.flashEndTime = 0;
    player.grapple.state = 'idle'; player.isGrappling = false;
    player.stamina = 100; player.isJumping = false; player.z = 0; player.elevation = 0; 
    player.isSprinting = false; player.sprintDx = 0; player.sprintDy = 0;
    player.jumpBoost = 1.0; player.walkCycle = 0; player.walkStrength = 0; player.isMoving = false;
    lastSprintEndTime = 0; 
    refillGrenades(); 
}

function checkWallCollision(px, py, radius, isAirborne, oldX, oldY) {
    for (const w of walls) {
        if (isAirborne && w.isLow) {
            if (player.elevation === 0 && w.elevation === 1) {
            } else {
                continue; 
            }
        }
        let testX = px; let testY = py;
        if (px < w.x) testX = w.x; else if (px > w.x + w.width) testX = w.x + w.width;
        if (py < w.y) testY = w.y; else if (py > w.y + w.height) testY = w.y + w.height;
        const distX = px - testX; const distY = py - testY;
        if (Math.sqrt((distX*distX) + (distY*distY)) <= radius) return true;
    }

    // NEU: Kollision mit den schwingenden Türen
    if (!isAirborne && player.elevation === 0) {
        for (const id in state.doors) {
            const d = state.doors[id];
            if (d.currentAngle === undefined) continue;
            
            const endX = d.x + Math.cos(d.currentAngle) * d.width;
            const endY = d.y + Math.sin(d.currentAngle) * d.width;
            if (distToSegment(px, py, d.x, d.y, endX, endY) <= radius + d.thickness / 2) {
                return true;
            }
        }
    }
    
    if (!isAirborne && player.elevation === 0) {
        for (const e of elevations) {
            let testX = px; let testY = py;
            if (px < e.x) testX = e.x; else if (px > e.x + e.width) testX = e.x + e.width;
            if (py < e.y) testY = e.y; else if (py > e.y + e.height) testY = e.y + e.height;
            const distX = px - testX; const distY = py - testY;
            const dist = Math.hypot(distX, distY);
            if (dist <= radius) {
                if (oldX === undefined || oldY === undefined) return true;
                let oldTestX = oldX; let oldTestY = oldY;
                if (oldX < e.x) oldTestX = e.x; else if (oldX > e.x + e.width) oldTestX = e.x + e.width;
                if (oldY < e.y) oldTestY = e.y; else if (oldY > e.y + e.height) oldTestY = e.y + e.height;
                const oldDistX = oldX - oldTestX; const oldDistY = oldY - oldTestY;
                const oldDist = Math.hypot(oldDistX, oldDistY);
                if (dist < oldDist) return true;
            }
        }
    }

    if (shield.isDeployed && !shield.isBroken && player.loadout.system === 'shield') {
        if (!isAirborne && player.z === 0) {
            const seg = getShieldSegment();
            if (distToSegment(px, py, seg.x1, seg.y1, seg.x2, seg.y2) <= radius + shield.thickness / 2) return true;
        }
    }
    return false;
}

function pushOutToNearestEdge(px, py, radius) {
    const obstacles = [...walls];
    for (const w of obstacles) {
        let testX = px; let testY = py;
        if (px < w.x) testX = w.x; else if (px > w.x + w.width) testX = w.x + w.width;
        if (py < w.y) testY = w.y; else if (py > w.y + w.height) testY = w.y + w.height;
        const distX = px - testX; const distY = py - testY;
        if (Math.sqrt((distX*distX) + (distY*distY)) <= radius) {
            const distLeft = px - w.x; const distRight = (w.x + w.width) - px;
            const distTop = py - w.y; const distBottom = (w.y + w.height) - py;
            const minDist = Math.min(distLeft, distRight, distTop, distBottom);
            if (minDist === distLeft) player.x = w.x - radius - 1;
            else if (minDist === distRight) player.x = w.x + w.width + radius + 1;
            else if (minDist === distTop) player.y = w.y - radius - 1;
            else if (minDist === distBottom) player.y = w.y + w.height + radius + 1;
            return; 
        }
    }

    // NEU: Aus Türen herausdrücken (Smooth Sliding)
    for (const id in state.doors) {
        const d = state.doors[id];
        if (d.currentAngle === undefined) continue;
        const endX = d.x + Math.cos(d.currentAngle) * d.width;
        const endY = d.y + Math.sin(d.currentAngle) * d.width;
        const dist = distToSegment(px, py, d.x, d.y, endX, endY);
        
        if (dist < radius + d.thickness / 2) {
            const perp = d.currentAngle + Math.PI / 2;
            const dot = (px - d.x) * Math.cos(perp) + (py - d.y) * Math.sin(perp);
            const pushDist = (radius + d.thickness / 2) - dist + 1;
            const pushDir = dot > 0 ? 1 : -1;
            player.x += Math.cos(perp) * pushDist * pushDir;
            player.y += Math.sin(perp) * pushDist * pushDir;
        }
    }

    if (shield.isDeployed && !shield.isBroken && player.loadout.system === 'shield') {
        const seg = getShieldSegment();
        const dist = distToSegment(px, py, seg.x1, seg.y1, seg.x2, seg.y2);
        if (dist < radius + shield.thickness / 2) {
            const perp = shield.angle + Math.PI / 2;
            const dx = px - shield.centerX;
            const dy = py - shield.centerY;
            
            const dot = dx * Math.cos(perp) + dy * Math.sin(perp);
            const pushDist = (radius + shield.thickness / 2) - dist + 1;
            const pushDir = dot > 0 ? 1 : -1;
            
            player.x += Math.cos(perp) * pushDist * pushDir;
            player.y += Math.sin(perp) * pushDist * pushDir;
        }
    }
}

export function updatePlayer() {
    let dx = 0; let dy = 0;

    if (player.grapple.state === 'anchoring_zip') { dx = 0; dy = 0; player.isGrappling = true; player.isSprinting = false; player.isJumping = false; player.isSliding = false; }
    else if (player.grapple.state === 'ziplining') {
        const zipDx = player.grapple.zipTargetX - player.x; const zipDy = player.grapple.zipTargetY - player.y; const distToZipEnd = Math.hypot(zipDx, zipDy);
        if (distToZipEnd <= player.radius + 20 || isActionPressed('dash')) {
            player.grapple.state = 'idle'; player.isGrappling = false;
            if (isActionPressed('dash') && player.stamina >= 20) { 
                player.isJumping = true; player.stamina -= 20; jumpFramesRemaining = JUMP_DURATION; lastSpaceTime = Date.now(); player.jumpBoost = 2.0; 
                playSound('jump', player.x, player.y, { volume: 0.6, pitchRandomness: 0.1 }); 
            }
        } else { dx = zipDx / distToZipEnd; dy = zipDy / distToZipEnd; player.isGrappling = true; }
    }
    else if (player.grapple.state === 'pulling') {
        const pullDist = Math.hypot(player.grapple.y - player.y, player.grapple.x - player.x);
        if (pullDist <= player.radius + 15 || isActionPressed('dash')) { 
            player.grapple.state = 'idle'; player.isGrappling = false;
            if (isActionPressed('dash') && player.stamina >= 20) { 
                player.isJumping = true; player.stamina -= 20; jumpFramesRemaining = JUMP_DURATION; lastSpaceTime = Date.now(); player.jumpBoost = 1.5; 
                playSound('jump', player.x, player.y, { volume: 0.6, pitchRandomness: 0.1 }); 
            }
        } else { dx = (player.grapple.x - player.x) / pullDist; dy = (player.grapple.y - player.y) / pullDist; player.isGrappling = true; }
    } else {
        player.isGrappling = false;
        const isPlanting = shield.isToggling && shield.targetState === 'deploy_ground';
        if (!isPlanting) { if (isActionPressed('up')) dy -= 1; if (isActionPressed('down')) dy += 1; if (isActionPressed('left')) dx -= 1; if (isActionPressed('right')) dx += 1; }
        if (dx !== 0 && dy !== 0) { const length = Math.sqrt(dx * dx + dy * dy); dx = dx / length; dy = dy / length; }
    }

    const isSneaking = isActionPressed('sneak'); const spacePressed = isActionPressed('dash'); 
    const sprintPressed = isActionPressed('sprint'); const isShooting = mouse.leftDown;
    const canSprint = (Date.now() - lastSprintEndTime >= SPRINT_COOLDOWN);
    const isShieldToggling = shield.isToggling; const isShieldEquipped = shield.isEquipped;
    const isPlanting = shield.isToggling && shield.targetState === 'deploy_ground';

    if (sprintPressed && player.stamina > 0 && (dx !== 0 || dy !== 0) && !player.isSliding && !player.isJumping && !player.isGrappling && canSprint && !isShieldToggling && !isShieldEquipped && !isPlanting) {
        if (!player.isSprinting) { player.isSprinting = true; player.sprintDx = dx; player.sprintDy = dy; let len = Math.hypot(player.sprintDx, player.sprintDy); if (len > 0) { player.sprintDx /= len; player.sprintDy /= len; } }
        player.stamina = Math.max(0, player.stamina - 0.35); 
        let rawDot = dx * player.sprintDx + dy * player.sprintDy;
        let orthoX = dx - (rawDot * player.sprintDx); let orthoY = dy - (rawDot * player.sprintDy); orthoX *= 0.5; orthoY *= 0.5;
        let forwardDot = Math.max(0, rawDot); 
        dx = (forwardDot * player.sprintDx) + orthoX; dy = (forwardDot * player.sprintDy) + orthoY;
    } else if (!player.isJumping) {
        if (player.isSprinting) { lastSprintEndTime = Date.now(); player.isSprinting = false; }
        player.stamina = Math.min(100, player.stamina + 0.3); 
    }

    if (spacePressed && !prevSpaceState && Date.now() - lastSpaceTime >= SPACE_COOLDOWN && !player.isGrappling) {
        if (isSneaking) { 
            if ((dx !== 0 || dy !== 0) && !isPlanting) { 
                player.isSliding = true; slideFramesRemaining = SLIDE_DURATION; player.slideDx = dx; player.slideDy = dy; lastSpaceTime = Date.now(); 
                playSound('footstep', player.x, player.y, { volume: 0.5, pitch: 1.5 }); 
            } 
        } 
        else if (player.stamina >= 20 && !player.isJumping && !isShieldToggling && !isShieldEquipped && !isPlanting) { 
            player.isJumping = true; player.stamina -= 20; jumpFramesRemaining = JUMP_DURATION; lastSpaceTime = Date.now(); player.jumpBoost = player.isSprinting ? 1.5 : 1.0; 
            playSound('jump', player.x, player.y, { volume: 0.6, pitchRandomness: 0.1 }); 
        }
    }
    prevSpaceState = spacePressed;

    if (!player.isJumping && !checkWallCollision(player.x, player.y, player.radius, false, player.x, player.y)) { player.lastSafeX = player.x; player.lastSafeY = player.y; }

    if (player.isSliding) {
        let slideSpeed = 5.0 * (slideFramesRemaining / SLIDE_DURATION); 
        let tempDx = player.slideDx; let tempDy = player.slideDy; let len = Math.hypot(tempDx, tempDy);
        if (len > 0) { tempDx /= len; tempDy /= len; }
        
        let oldX = player.x; let oldY = player.y;
        player.x += tempDx * slideSpeed; if (checkWallCollision(player.x, player.y, player.radius, false, oldX, oldY)) player.x -= tempDx * slideSpeed;
        oldY = player.y;
        player.y += tempDy * slideSpeed; if (checkWallCollision(player.x, player.y, player.radius, false, player.x, oldY)) player.y -= tempDy * slideSpeed;
        
        slideFramesRemaining--; if (slideFramesRemaining <= 0) player.isSliding = false;
    } 
    else if (player.grapple.state !== 'anchoring_zip') {
        let currentSpeed = player.speed;
        if (player.isGrappling) { currentSpeed = 4.5; } else {
            if (player.weapon === 'hands') currentSpeed *= 1.25; 
            if (isSneaking) currentSpeed *= 0.4; 
            if (player.isJumping) { currentSpeed *= player.jumpBoost; } else {
                if (player.isSprinting) currentSpeed *= 1.5; 
                if (player.isScoping) currentSpeed *= 0.75; 
                if (shield.isEquipped && player.loadout.system === 'shield') currentSpeed *= 0.6;
            }
        }

        let oldX = player.x; let oldY = player.y;
        player.x += dx * currentSpeed; if (checkWallCollision(player.x, player.y, player.radius, player.isJumping, oldX, oldY)) player.x -= dx * currentSpeed;
        oldY = player.y; 
        player.y += dy * currentSpeed; if (checkWallCollision(player.x, player.y, player.radius, player.isJumping, player.x, oldY)) player.y -= dy * currentSpeed;
        
        let onElevation = false;
        for (const e of elevations) {
            let testX = player.x; let testY = player.y;
            if (player.x < e.x) testX = e.x; else if (player.x > e.x + e.width) testX = e.x + e.width;
            if (player.y < e.y) testY = e.y; else if (player.y > e.y + e.height) testY = e.y + e.height;
            if (Math.hypot(player.x - testX, player.y - testY) <= player.radius) { onElevation = true; break; }
        }

        if (player.isJumping) {
            player.z = Math.sin((1 - jumpFramesRemaining / JUMP_DURATION) * Math.PI) * 20;
            jumpFramesRemaining--;
            if (jumpFramesRemaining <= 0) {
                player.isJumping = false; player.z = 0; player.jumpBoost = 1.0; 
                player.elevation = onElevation ? 1 : 0; 
                
                playSound('land', player.x, player.y, { volume: 0.6, pitchRandomness: 0.1 });

                if (checkWallCollision(player.x, player.y, player.radius, false, player.x, player.y)) pushOutToNearestEdge(player.x, player.y, player.radius);
            }
        } else {
            if (player.elevation === 1 && !onElevation) { player.elevation = 0; }
        }

        if (player.isGrappling && (player.grapple.state === 'pulling' || player.grapple.state === 'ziplining')) {
            let movedDist = Math.hypot(player.y - oldY, player.x - oldX);
            if (movedDist < 1.0) { player.grapple.state = 'idle'; player.isGrappling = false; }
        }

        player.isMoving = (dx !== 0 || dy !== 0) && !player.isSliding && !player.isJumping && !player.isGrappling;
        if (player.isMoving) {
            player.moveDir = Math.atan2(dy, dx); 
            
            let cycleSpeed = 0;
            if (player.isSprinting) {
                cycleSpeed = ANIM_CONFIG.walkSpeed * ANIM_CONFIG.sprintSpeedMult; 
            } else {
                cycleSpeed = ANIM_CONFIG.walkSpeed * 0.7; 
            }
            
            let oldCycle = player.walkCycle; 
            player.walkCycle += cycleSpeed;
            
            const threshold1 = Math.PI / 2;
            const threshold2 = 3 * Math.PI / 2;
            let crossed = false;
            
            if (oldCycle < threshold1 && player.walkCycle >= threshold1) crossed = true;
            if (oldCycle < threshold2 && player.walkCycle >= threshold2) crossed = true;
            
            if (player.walkCycle > Math.PI * 2) {
                player.walkCycle -= Math.PI * 2;
                if (oldCycle < threshold2 && player.walkCycle + Math.PI * 2 >= threshold2) crossed = true;
            }

            if (crossed && player.z === 0 && !player.isSliding && !player.isGrappling) {
                let vol = 0.3; 
                if (player.isSprinting) vol = 0.8; 
                else if (isActionPressed('sneak')) vol = 0.03; 

                playSound('footstep', player.x, player.y, { volume: vol, pitchRandomness: 0.15 });
            }

            player.walkStrength += (1.0 - player.walkStrength) * ANIM_CONFIG.blendSpeed; 
        } else {
            player.walkStrength += (0.0 - player.walkStrength) * ANIM_CONFIG.blendSpeed;
        }
    }

    if (player.x < player.radius) player.x = player.radius; if (player.x > currentMapWidth - player.radius) player.x = currentMapWidth - player.radius;
    if (player.y < player.radius) player.y = player.radius; if (player.y > currentMapHeight - player.radius) player.y = currentMapHeight - player.radius;

    const worldMouseX = mouse.x + camera.x; const worldMouseY = mouse.y + camera.y;
    const aimAngle = Math.atan2(worldMouseY - player.y, worldMouseX - player.x);
    
    if (player.isSprinting && !isShooting && !player.isJumping && player.grapple.state !== 'ziplining' && player.grapple.state !== 'anchoring_zip') {
        let movementAngle = 0;
        if (dx !== 0 || dy !== 0) { movementAngle = Math.atan2(dy, dx); } else { movementAngle = Math.atan2(player.sprintDy, player.sprintDx); }
        player.angle = lerpAngle(movementAngle, aimAngle, 0.20);
    } else { player.angle = aimAngle; }

    player.baseAngle = lerpAngle(player.baseAngle, player.angle, BASE_FOLLOW_SPEED);
    let diff = player.angle - player.baseAngle;
    while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > MAX_ROTATION_DIFF) player.baseAngle = player.angle - MAX_ROTATION_DIFF;
    else if (diff < -MAX_ROTATION_DIFF) player.baseAngle = player.angle + MAX_ROTATION_DIFF;
}