// grenades.js
import { assets } from './assets.js';
import { GRENADES } from './config.js'; 
import { playSound, triggerExplosionDucking } from './audioEngine.js';

export let grenades = [];
export let explosions = [];
export let smokeClouds = [];
export let fireZones = []; 

export const SMOKE_ANIM_SPEED = 25; 
export const BLAST_RADIUS = 150; 
export const SMOKE_RADIUS = 150; 
export const FLASH_RADIUS = 1500; 

export function resetGrenades() {
    grenades = [];
    explosions = [];
    smokeClouds = [];
    fireZones = [];
}

export function throwGrenade(player, type, mouseX, mouseY, camX, camY, myTeam, spawnX, spawnY) {
    const stats = GRENADES[type];
    if (!stats) return null;

    const worldMouseX = mouseX + camX;
    const worldMouseY = mouseY + camY;
    const angle = Math.atan2(worldMouseY - player.y, worldMouseX - player.x);
    
    const distToMouse = Math.hypot(worldMouseY - player.y, worldMouseX - player.x);
    let speed = distToMouse * 0.035;
    if (speed > stats.throwSpeed) speed = stats.throwSpeed; 
    
    let fuse = stats.fuseTime;
    if (distToMouse < 200) fuse = fuse * 0.6; 

    const gData = {
        x: spawnX !== undefined ? spawnX : player.x, 
        y: spawnY !== undefined ? spawnY : player.y,
        dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed,
        type: type, team: myTeam
    };
    
    grenades.push({ ...gData, life: fuse, senderId: 'me' }); 
    return gData;
}

export function throwForeignGrenade(data) {
    const stats = GRENADES[data.type] || GRENADES['explosive'];
    grenades.push({
        x: data.x, y: data.y, dx: data.dx, dy: data.dy,
        life: stats.fuseTime, type: data.type, team: data.team, senderId: 'foreign'
    });
}

function checkBlastLOS(x1, y1, x2, y2, walls) {
    const dist = Math.hypot(y2 - y1, x2 - x1);
    const steps = Math.ceil(dist / 5);
    if (steps === 0) return true;
    const dx = (x2 - x1) / steps;
    const dy = (y2 - y1) / steps;
    let cx = x1; let cy = y1;
    
    const ignoredWalls = new Set();
    for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (x1 >= w.x && x1 <= w.x + w.width && y1 >= w.y && y1 <= w.y + w.height) ignoredWalls.add(i);
    }

    for (let i = 0; i < steps; i++) {
        cx += dx; cy += dy;
        for (let wIndex = 0; wIndex < walls.length; wIndex++) {
            if (ignoredWalls.has(wIndex)) continue; 
            const w = walls[wIndex];
            if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) {
                if (w.type === 'metal_bars' || (w.type === 'window' && w.isBroken)) continue; 
                return false; 
            }
        }
    }
    return true;
}

function getSmokeRayCastDist(startX, startY, angle, maxDist, walls) {
    const steps = Math.ceil(maxDist / 5);
    if (steps === 0) return maxDist;
    const dx = Math.cos(angle) * 5;
    const dy = Math.sin(angle) * 5;
    let cx = startX;
    let cy = startY;
    
    const ignoredWalls = new Set();
    for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (startX >= w.x && startX <= w.x + w.width && startY >= w.y && startY <= w.y + w.height) {
            ignoredWalls.add(i);
        }
    }

    for (let i = 0; i < steps; i++) {
        cx += dx;
        cy += dy;
        for (let wIndex = 0; wIndex < walls.length; wIndex++) {
            if (ignoredWalls.has(wIndex)) continue; 
            const w = walls[wIndex];
            if (cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height) {
                if (w.type === 'metal_bars' || (w.type === 'window' && w.isBroken)) continue; 
                return i * 5; 
            }
        }
    }
    return maxDist;
}

export function calculateSmokePolygon(x, y, radius, walls) {
    const numRays = 32;
    let rays = [];
    let totalLost = 0;
    
    for (let j = 0; j < numRays; j++) {
        let angle = (j / numRays) * Math.PI * 2;
        let dist = getSmokeRayCastDist(x, y, angle, radius, walls);
        let lost = radius - dist;
        totalLost += lost;
        rays.push({ angle, dist, hit: lost > 0 });
    }
    
    if (totalLost > 0) {
        let freeRays = rays.filter(r => !r.hit);
        if (freeRays.length > 0) {
            let bonusDist = (totalLost / freeRays.length) * 0.6; 
            for (let r of freeRays) {
                r.dist = getSmokeRayCastDist(x, y, r.angle, radius + bonusDist, walls);
            }
        }
    }
    
    return rays.map(r => ({ x: x + Math.cos(r.angle)*r.dist, y: y + Math.sin(r.angle)*r.dist }));
}

export function updateGrenades(walls, player, myTeam, serverPlayers, socketId, onHitPlayer, onFlashbangHit) {
    for (let i = grenades.length - 1; i >= 0; i--) {
        let g = grenades[i];
        const stats = GRENADES[g.type] || GRENADES['explosive'];
        
        let nextX = g.x + g.dx;
        let nextY = g.y + g.dy;
        
        for (const w of walls) {
            if (nextX > w.x && nextX < w.x + w.width && nextY > w.y && nextY < w.y + w.height) {
                if (!w.isLow) {
                    const fromLeftOrRight = (g.x <= w.x || g.x >= w.x + w.width);
                    if (fromLeftOrRight) { g.dx *= -stats.bounce; } else { g.dy *= -stats.bounce; }
                    
                    playSound('bounce', g.x, g.y, { volume: 0.5, pitchRandomness: 0.2, maxDist: 800 });
                    
                    nextX = g.x + g.dx; nextY = g.y + g.dy;
                }
            }
        }

        g.x = nextX; g.y = nextY;
        g.dx *= 0.95; g.dy *= 0.95;
        g.life--;

        if (g.type === 'smoke') {
            const PRE_SMOKE_TICKS = 5 * SMOKE_ANIM_SPEED; 
            
            // VERBESSERUNG: Sound triggert exakt am Start der Animation
            if (g.life === PRE_SMOKE_TICKS) {
                playSound('smoke', g.x, g.y, { volume: 1.0, pitchRandomness: 0.05, maxDist: 1500 });
            }
            
            if (g.life <= PRE_SMOKE_TICKS) {
                if (g.animFrame === undefined) { g.animFrame = 0; g.animTick = 0; }
                g.animTick++;
                if (g.animTick >= SMOKE_ANIM_SPEED && g.animFrame < 4) { 
                    g.animTick = 0;
                    g.animFrame++;
                }
            }
        }

        if (g.life <= 0) {
            let gElev = 0;
            for (const w of walls) {
                if (w.elevation === 1 && g.x >= w.x && g.x <= w.x + w.width && g.y >= w.y && g.y <= w.y + w.height) {
                    gElev = 1; break;
                }
            }

            if (g.type === 'explosive') {
                // VERBESSERUNG: Lautstärke auf 1.8 angehoben!
                playSound('explosion', g.x, g.y, { volume: 1.8, pitchRandomness: 0.1, maxDist: 3000, bypassDucking: true });
                
                const distToPlayer = Math.hypot(player.y - g.y, player.x - g.x);
                triggerExplosionDucking(distToPlayer);

                explosions.push({ x: g.x, y: g.y, frame: 0, tick: 0 });
                fireZones.push({ x: g.x, y: g.y, life: 120, maxLife: 120, senderId: g.senderId, elevation: gElev });

                if (g.senderId === 'me') {
                    const maxDmg = stats.damage;
                    const distSelf = Math.hypot(player.y - g.y, player.x - g.x);
                    if (distSelf <= BLAST_RADIUS) {
                        if (!(gElev === 0 && player.elevation === 1)) {
                            if (checkBlastLOS(g.x, g.y, player.x, player.y, walls)) {
                                const falloff = (distSelf / BLAST_RADIUS) * 0.5;
                                onHitPlayer(socketId, maxDmg * (1 - falloff));
                            }
                        }
                    }

                    for (const id in serverPlayers) {
                        if (id === socketId) continue;
                        const target = serverPlayers[id];
                        if (target.isDead) continue;
                        if (myTeam !== 'none' && myTeam === target.team) continue;

                        const dist = Math.hypot(target.y - g.y, target.x - g.x);
                        if (dist <= BLAST_RADIUS) {
                            let targetElev = target.elevation || 0;
                            if (gElev === 0 && targetElev === 1) continue;

                            if (checkBlastLOS(g.x, g.y, target.x, target.y, walls)) {
                                const falloff = (dist / BLAST_RADIUS) * 0.5;
                                onHitPlayer(id, maxDmg * (1 - falloff));
                            }
                        }
                    }
                }
            } else if (g.type === 'smoke') {
                // Der Sound wird hier weggelassen, da er jetzt oben früher abgespielt wird!

                smokeClouds.push({ 
                    x: g.x, y: g.y, 
                    currentRadius: 10,
                    polygon: calculateSmokePolygon(g.x, g.y, 10, walls),
                    life: 600, 
                    maxLife: 600,
                    frame: 5, 
                    tick: 0 
                }); 
            } else if (g.type === 'flashbang') {
                onFlashbangHit(g.x, g.y, g.team, g.senderId);
            }
            grenades.splice(i, 1);
        }
    }

    for (let i = explosions.length - 1; i >= 0; i--) {
        let exp = explosions[i];
        exp.tick++;
        if (exp.tick >= 10) { 
            exp.tick = 0; exp.frame++;
            if (exp.frame >= 18) { explosions.splice(i, 1); }
        }
    }

    for (let i = smokeClouds.length - 1; i >= 0; i--) {
        let s = smokeClouds[i];
        
        if (s.life > 0) {
            s.life--;
            
            if (s.currentRadius < SMOKE_RADIUS) {
                s.currentRadius += 1; 
                if (s.currentRadius > SMOKE_RADIUS) s.currentRadius = SMOKE_RADIUS;
                s.polygon = calculateSmokePolygon(s.x, s.y, s.currentRadius, walls);
            }

            s.tick++;
            if (s.tick >= SMOKE_ANIM_SPEED) {
                s.tick = 0;
                if (s.frame < 17) s.frame++; 
            }
        } else {
            s.polygon = []; 
            
            s.tick++;
            if (s.tick >= SMOKE_ANIM_SPEED) {
                s.tick = 0;
                s.frame++;
            }
        }

        if (s.life <= 0 && s.frame > 26) {
            smokeClouds.splice(i, 1);
        }
    }

    for (let i = fireZones.length - 1; i >= 0; i--) {
        let f = fireZones[i];
        f.life--;

        if (f.senderId === 'me' && f.life % 15 === 0) { 
            const maxBurnDmg = 4; 
            const burnRadius = BLAST_RADIUS * 0.85;

            const distSelf = Math.hypot(player.y - f.y, player.x - f.x);
            if (distSelf <= burnRadius && player.z === 0) { 
                if (!(f.elevation === 0 && player.elevation === 1)) {
                    if (checkBlastLOS(f.x, f.y, player.x, player.y, walls)) {
                        onHitPlayer(socketId, maxBurnDmg);
                    }
                }
            }

            for (const id in serverPlayers) {
                if (id === socketId) continue;
                const target = serverPlayers[id];
                if (target.isDead || target.z > 0) continue; 
                if (myTeam !== 'none' && myTeam === target.team) continue;

                const dist = Math.hypot(target.y - f.y, target.x - f.x);
                if (dist <= burnRadius) {
                    let targetElev = target.elevation || 0;
                    if (f.elevation === 0 && targetElev === 1) continue;

                    if (checkBlastLOS(f.x, f.y, target.x, target.y, walls)) {
                        onHitPlayer(id, maxBurnDmg);
                    }
                }
            }
        }
        if (f.life <= 0) fireZones.splice(i, 1);
    }
}

export function drawGrenades(ctx, drawingOverBoxes, isOnLowWall) {
    for (const g of grenades) {
        const onBox = isOnLowWall(g.x, g.y);
        if (drawingOverBoxes !== onBox) continue;

        if (assets && assets.loaded === assets.total) {
            let img = assets.images.item_grenade;
            if (g.type === 'smoke' && assets.images.item_smoke) img = assets.images.item_smoke;

            if (img) {
                const scale = 2.0; const drawW = img.width * scale; const drawH = img.height * scale;
                ctx.save();
                ctx.translate(g.x, g.y);
                const spinAngle = (Date.now() % 1000) / 1000 * Math.PI * 2;
                ctx.rotate(spinAngle);
                ctx.drawImage(img, -drawW/2, -drawH/2, drawW, drawH);
                ctx.restore();
            }

            if (g.type === 'smoke' && g.animFrame !== undefined && assets.images.grenade_smoke) {
                const sImg = assets.images.grenade_smoke;
                const fw = 128; const fh = 128;
                
                const SCALE = 4.5; 
                const OFFSET_X = -15;
                const OFFSET_Y = -7;

                ctx.save();
                ctx.translate(g.x + OFFSET_X, g.y + OFFSET_Y);
                ctx.globalAlpha = (g.animFrame + (g.animTick/SMOKE_ANIM_SPEED)) / 5; 
                ctx.drawImage(sImg, g.animFrame * fw, 0, fw, fh, -(fw * SCALE)/2, -(fh * SCALE)/2, fw * SCALE, fh * SCALE);
                ctx.restore();
            }

        } else {
            if (g.type === 'explosive') ctx.fillStyle = '#e74c3c';
            else if (g.type === 'smoke') ctx.fillStyle = '#95a5a6';
            else if (g.type === 'flashbang') ctx.fillStyle = '#f1c40f';
            ctx.beginPath(); ctx.arc(g.x, g.y, 8, 0, Math.PI*2); ctx.fill();
        }
    }

    for (const exp of explosions) {
        const onBox = isOnLowWall(exp.x, exp.y);
        if (drawingOverBoxes !== onBox) continue;
        
        const fadeAlpha = Math.max(0, 1 - (exp.frame / 6));
        
        if (fadeAlpha > 0) {
            ctx.fillStyle = `rgba(255, 0, 0, ${0.015 * fadeAlpha})`;  
            ctx.strokeStyle = `rgba(255, 0, 0, ${0.1 * fadeAlpha})`;
            ctx.lineWidth = 1; ctx.setLineDash([8, 8]);                  
            
            ctx.beginPath(); ctx.arc(exp.x, exp.y, BLAST_RADIUS, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.setLineDash([]); 

            ctx.beginPath(); ctx.moveTo(exp.x - 8, exp.y); ctx.lineTo(exp.x + 8, exp.y); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(exp.x, exp.y - 8); ctx.lineTo(exp.x, exp.y + 8); ctx.stroke();
        }

        if (assets && assets.loaded === assets.total && assets.images.grenade_explosion) {
            const img = assets.images.grenade_explosion;
            const frameW = 128; const frameH = 116; const scale = 4.5; const offsetX = 120; const offsetY = 100;
            ctx.save();
            ctx.translate(exp.x + offsetX, exp.y + offsetY);
            ctx.drawImage(img, exp.frame * frameW, 0, frameW, frameH, -(frameW * scale)/2, -(frameH * scale)/2, frameW * scale, frameH * scale);
            ctx.restore();
        }
    }
}