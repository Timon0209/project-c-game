// hud.js
import { WEAPONS, GAME_CONFIG } from './config.js';
// FIX: "mouse" wurde zum Import hinzugefügt!
import { keyMap, mouse } from './input.js'; 
import { getAmmo, getIsReloading, getReloadProgress, getCurrentSpread, getBarrelPosition } from './projectiles.js';

export function drawHUD(ctx, canvas, player, state, mouse, camera, hitmarkers, damageIndicators, interactables, hackZones, shield) {
    
    // ==========================================
    // 1. DAMAGE INDICATORS (Schmal)
    // ==========================================
    for (let i = damageIndicators.length - 1; i >= 0; i--) {
        const di = damageIndicators[i];
        di.life--;
        if (di.life <= 0) { damageIndicators.splice(i, 1); continue; }

        const alpha = (di.life / di.maxLife);
        ctx.save();
        ctx.translate(player.x - camera.x, player.y - camera.y);
        ctx.rotate(di.angle); 
        
        ctx.fillStyle = `rgba(253, 26, 0, ${alpha * 0.9})`;
        ctx.beginPath();
        ctx.arc(0, 0, 62, -0.35, 0.35);       
        ctx.arc(0, 0, 68, 0.35, -0.35, true); 
        ctx.fill();
        ctx.restore();
    }

    // ==========================================
    // 2. FADENKREUZ & ORIGINALER RELOAD-BALKEN
    // ==========================================
    let crosshairColor = (WEAPONS[player.weapon] && getAmmo(player.weapon) <= 5) ? "#ff0000" : "#fd1a00"; 
    
    ctx.strokeStyle = crosshairColor; ctx.lineWidth = 2; 
    ctx.beginPath(); 
    ctx.moveTo(mouse.x - 6, mouse.y); ctx.lineTo(mouse.x + 6, mouse.y); 
    ctx.moveTo(mouse.x, mouse.y - 6); ctx.lineTo(mouse.x, mouse.y + 6); 
    ctx.stroke();

    for (const hm of hitmarkers) {
        const alpha = hm.life / hm.maxLife; 
        let color = `rgba(253, 26, 0, ${alpha})`;
        if (hm.isWallbang) color = `rgba(155, 89, 182, ${alpha})`; 
        else if (hm.type === 'shield') color = `rgba(52, 152, 219, ${alpha})`; 
        else if (hm.type === 'headshot') color = `rgba(241, 196, 15, ${alpha})`;
        
        ctx.strokeStyle = color; ctx.lineWidth = 3; 
        const gap1 = 12 + (20 - hm.life) * 0.3; const gap2 = gap1 + 14; const offset = 4; 
        const angles = [Math.PI/4, 3*Math.PI/4, 5*Math.PI/4, 7*Math.PI/4]; 
        for (const angle of angles) {
            const dx = Math.cos(angle); const dy = Math.sin(angle); 
            const px = -Math.sin(angle); const py = Math.cos(angle);  
            ctx.beginPath(); 
            ctx.moveTo(mouse.x + dx * gap1 + px * offset, mouse.y + dy * gap1 + py * offset); 
            ctx.lineTo(mouse.x + dx * gap2 + px * offset, mouse.y + dy * gap2 + py * offset); 
            ctx.stroke();
            ctx.beginPath(); 
            ctx.moveTo(mouse.x + dx * gap1 - px * offset, mouse.y + dy * gap1 - py * offset); 
            ctx.lineTo(mouse.x + dx * gap2 - px * offset, mouse.y + dy * gap2 - py * offset); 
            ctx.stroke();
        }
    }

    if (WEAPONS[player.weapon]) {
        const spread = getCurrentSpread(player); const barrelPos = getBarrelPosition(player);
        const screenBarrelX = barrelPos.x - camera.x; const screenBarrelY = barrelPos.y - camera.y;
        const screenPlayerX = player.x - camera.x; const screenPlayerY = player.y - camera.y;
        const distFromCenter = Math.hypot(mouse.y - screenPlayerY, mouse.x - screenPlayerX);
        let aimAngle = player.angle; if (distFromCenter > barrelPos.actualForward) aimAngle = Math.atan2(mouse.y - screenBarrelY, mouse.x - screenBarrelX);

        const distToMouse = Math.hypot(mouse.y - screenBarrelY, mouse.x - screenBarrelX); 
        const angle1 = aimAngle - spread / 2; const angle2 = aimAngle + spread / 2;
        const lineLen = 20; const startDist = Math.max(0, distToMouse - lineLen); const endDist = distToMouse + lineLen;
        
        if (spread > 0.01) { 
            ctx.beginPath(); ctx.moveTo(screenBarrelX + Math.cos(angle1) * startDist, screenBarrelY + Math.sin(angle1) * startDist); 
            ctx.lineTo(screenBarrelX + Math.cos(angle1) * endDist, screenBarrelY + Math.sin(angle1) * endDist); 
            ctx.moveTo(screenBarrelX + Math.cos(angle2) * startDist, screenBarrelY + Math.sin(angle2) * startDist); 
            ctx.lineTo(screenBarrelX + Math.cos(angle2) * endDist, screenBarrelY + Math.sin(angle2) * endDist); 
            ctx.stroke(); 
        }
    }

    if (shield.isToggling) {
        const progress = Math.min((Date.now() - shield.toggleStartTime) / (shield.toggleDuration || 1500), 1); 
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; ctx.fillRect(mouse.x - 20, mouse.y + 20, 40, 6); 
        ctx.fillStyle = (shield.targetState === 'stow' || shield.targetState === 'deploy_ground') ? "#e74c3c" : "#f1c40f"; 
        ctx.fillRect(mouse.x - 20, mouse.y + 20, 40 * progress, 6); 
    } else if (player.grapple.state === 'anchoring_zip') {
        const progress = Math.min((Date.now() - player.grapple.anchorStartTime) / 3000, 1); 
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; ctx.fillRect(mouse.x - 20, mouse.y + 20, 40, 6); 
        ctx.fillStyle = "#f39c12"; ctx.fillRect(mouse.x - 20, mouse.y + 20, 40 * progress, 6); 
    } else if (WEAPONS[player.weapon] && getIsReloading()) {
        const progress = getReloadProgress(); 
        const barX = mouse.x - 20; const barY = mouse.y + 20; const barW = 40; const barH = 6;
        
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; ctx.fillRect(barX, barY, barW, barH); 
        ctx.fillStyle = "#fd1a00"; ctx.fillRect(barX, barY, barW * progress, barH); 
        
        ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
        ctx.fillRect(barX + barW * 0.3, barY, 2, barH); 
        ctx.fillRect(barX + barW * 0.6, barY, 2, barH); 
    }

    // ==========================================
    // 3. UNTEN LINKS: ORIGINAL HP, STAMINA & SYSTEM
    // ==========================================
    ctx.textAlign = "left"; 
    ctx.font = "32px 'VT323', monospace"; 
    
    // Health / Integrity
    ctx.fillStyle = "#fd1a00"; 
    ctx.fillText(`INTEGRITY: ${Math.round(player.hp)}%`, 30, canvas.height - 150); 
    ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 140, 200, 10); 
    ctx.fillStyle = player.hp > 30 ? "#fd1a00" : "#ff0000"; ctx.fillRect(30, canvas.height - 140, 200 * (player.hp / 100), 10);
    
    // Stamina
    ctx.fillStyle = "#fd1a00"; 
    ctx.fillText(`STAMINA:   ${Math.round(player.stamina)}%`, 30, canvas.height - 90); 
    ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 80, 200, 10); 
    ctx.fillStyle = "#fd1a00"; ctx.fillRect(30, canvas.height - 80, 200 * (player.stamina / 100), 10);
    
    // System / Cooldowns
    const sysKey = keyMap.system && keyMap.system.length > 0 ? keyMap.system[0].toUpperCase() : '?';
    ctx.fillStyle = "#fd1a00";
    if (player.loadout.system === 'shield') {
        if (shield.isBroken) { 
            ctx.fillText(`SHIELD REBOOTING...`, 30, canvas.height - 30); 
            const progress = Math.max(0, Math.min((Date.now() - shield.brokenStartTime) / 5000, 1)); 
            ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
            ctx.fillStyle = "#ff0000"; ctx.fillRect(30, canvas.height - 20, 200 * progress, 10); 
        } else if (shield.isToggling) { 
            let actionText = shield.targetState === 'stow' ? "STOWING..." : (shield.targetState === 'deploy_ground' ? "PLANTING..." : (shield.targetState === 'pickup' ? "PICKING UP..." : "EQUIPPING...")); 
            ctx.fillText(`SHIELD: ${actionText}`, 30, canvas.height - 30); 
            const progress = Math.min((Date.now() - shield.toggleStartTime) / (shield.toggleDuration || 1500), 1); 
            ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
            ctx.fillStyle = (shield.targetState === 'stow' || shield.targetState === 'deploy_ground') ? "#e74c3c" : "#f1c40f"; ctx.fillRect(30, canvas.height - 20, 200 * progress, 10); 
        } else if (shield.isDeployed) { 
            ctx.fillText(`SHIELD: ${shield.hp}/200 [DEPLOYED - [${sysKey}] TO PICKUP]`, 30, canvas.height - 30); 
            ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
            ctx.fillStyle = "#f1c40f"; ctx.fillRect(30, canvas.height - 20, 200 * (shield.hp / 200), 10);
        } else if (!shield.isEquipped) { 
            ctx.fillText(`SHIELD: STANDBY [${sysKey}]`, 30, canvas.height - 30); 
            ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
            ctx.fillStyle = "#fd1a00"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
        } else { 
            const modeText = isActionPressed('sneak') ? `BLOCKING [RMB] TO PLANT` : "PASSIVE (LEFT)"; 
            ctx.fillText(`SHIELD: ${shield.hp}/200 [${modeText}]`, 30, canvas.height - 30); 
            ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
            ctx.fillStyle = "#f1c40f"; ctx.fillRect(30, canvas.height - 20, 200 * (shield.hp / 200), 10); 
        }
    } else {
        const maxCd = player.loadout.system === 'flashbang' ? 8000 : 4000; 
        const cdLeft = Math.max(0, maxCd - (Date.now() - state.lastSystemTime)); 
        const itemName = player.loadout.system.toUpperCase();
        if (cdLeft === 0) { 
            ctx.fillText(`${itemName}: READY [${sysKey}]`, 30, canvas.height - 30); 
            ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
            ctx.fillStyle = "#fd1a00"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
        } else { 
            ctx.fillText(`${itemName}: COOLING`, 30, canvas.height - 30); 
            ctx.fillStyle = "rgba(253, 26, 0, 0.2)"; ctx.fillRect(30, canvas.height - 20, 200, 10); 
            ctx.fillStyle = "#fd1a00"; ctx.fillRect(30, canvas.height - 20, 200 * (1 - cdLeft / maxCd), 10); 
        }
    }

    // ==========================================
    // 4. UNTEN RECHTS: MUNITION & GRANATEN 
    // ==========================================
    ctx.textAlign = "right"; 
    if (WEAPONS[player.weapon]) { 
        ctx.font = "40px 'VT323', monospace"; 
        ctx.fillStyle = getAmmo(player.weapon) <= 5 ? "#ff0000" : "#fd1a00"; 
        ctx.fillText(`AMMO: ${getAmmo(player.weapon)}/${WEAPONS[player.weapon].maxAmmo}`, canvas.width - 30, canvas.height - 40);
    } else if (player.weapon === 'tactical') { 
        const inv = player.grenadeInventory;
        const type1 = inv.primary.type ? inv.primary.type.toUpperCase() : 'NONE';
        const type2 = inv.secondary.type ? inv.secondary.type.toUpperCase() : 'NONE';
        ctx.font = "32px 'VT323', monospace"; 
        
        ctx.fillStyle = inv.primary.count > 0 ? "#fd1a00" : "#ff0000";
        ctx.fillText(`LMB: ${type1} (${inv.primary.count})`, canvas.width - 30, canvas.height - 60);
        
        ctx.fillStyle = inv.secondary.count > 0 ? "#fd1a00" : "#ff0000";
        ctx.fillText(`RMB: ${type2} (${inv.secondary.count})`, canvas.width - 30, canvas.height - 20);
    } else if (player.weapon === 'grapple') { 
        ctx.font = "32px 'VT323', monospace"; 
        ctx.fillStyle = "#fd1a00"; 
        ctx.fillText(`LMB: PULL | RMB: ZIP-LINE`, canvas.width - 30, canvas.height - 40); 
    }

    // ==========================================
    // 5. OBEN MITTE: ORIGINAL MATCH INFO
    // ==========================================
    if (['tdm', 'knockout', 'sabotage'].includes(state.roomMode) && state.match && state.match.state !== 'ended') {
        const match = state.match; 
        ctx.textAlign = "center"; ctx.font = "32px 'VT323', monospace"; 
        ctx.fillStyle = "rgba(10, 15, 20, 0.8)"; ctx.fillRect(canvas.width / 2 - 150, 10, 300, 50); 
        ctx.strokeStyle = "rgba(255, 255, 255, 0.2)"; ctx.lineWidth = 2; ctx.strokeRect(canvas.width / 2 - 150, 10, 300, 50);
        
        ctx.fillStyle = "#3498db"; ctx.fillText(`BLU ${match.scoreBlue}`, canvas.width / 2 - 80, 45); 
        ctx.fillStyle = "#e74c3c"; ctx.fillText(`${match.scoreRed} RED`, canvas.width / 2 + 80, 45);
        
        if (match.state === 'waiting') { 
            ctx.fillStyle = "#f1c40f"; ctx.font = "24px 'VT323', monospace"; 
            ctx.fillText(`WARMUP: HOST MUST TYPE /START`, canvas.width / 2, 80);
        } else if (match.state === 'starting') {
            ctx.fillStyle = "#f1c40f"; ctx.font = "32px 'VT323', monospace"; ctx.fillText(`STARTING...`, canvas.width / 2, 45);
        } else if (state.roomMode === 'knockout' || state.roomMode === 'sabotage') {
            ctx.fillStyle = "#ecf0f1"; 
            if (match.state === 'round_end') ctx.fillText(`NEXT IN ${match.timeRemaining}s`, canvas.width / 2, 45);
            else {
                const m = Math.floor(Math.max(0, match.timeRemaining) / 60).toString().padStart(2, '0'); 
                const s = (Math.max(0, match.timeRemaining) % 60).toString().padStart(2, '0');
                ctx.fillText(`R${match.round} - ${m}:${s}`, canvas.width / 2, 45);
            }
            
            if (state.roomMode === 'sabotage' && match.isSabotageActive) {
                ctx.fillStyle = "rgba(10, 15, 20, 0.9)";
                ctx.fillRect(canvas.width / 2 - 100, 70, 200, 50);
                ctx.strokeStyle = "#e74c3c";
                ctx.strokeRect(canvas.width / 2 - 100, 70, 200, 50);
                
                const sm = Math.floor(Math.max(0, match.sabotageTimer) / 60).toString().padStart(2, '0'); 
                const ss = (Math.max(0, match.sabotageTimer) % 60).toString().padStart(2, '0');
                
                ctx.fillStyle = "#e74c3c";
                ctx.font = "bold 36px 'VT323', monospace";
                ctx.fillText(`${sm}:${ss}`, canvas.width / 2, 105);
                
                if (match.sabotageTimer <= 10 && match.sabotageTimer % 2 === 0) {
                     ctx.fillStyle = "rgba(231, 76, 60, 0.15)";
                     ctx.fillRect(0, 0, canvas.width, canvas.height);
                }
            }
        } else { 
            const m = Math.floor(Math.max(0, match.timeRemaining) / 60).toString().padStart(2, '0'); const s = (Math.max(0, match.timeRemaining) % 60).toString().padStart(2, '0'); ctx.fillStyle = "#ecf0f1"; ctx.fillText(`${m}:${s}`, canvas.width / 2, 45); 
        }
    }

    // ==========================================
    // 6. INTERAKTIONEN & C4 PLANTING 
    // ==========================================
    if (!state.isDead && !state.isPlanting) {
        let nearestItem = null; let minDist = 80; 
        for (let item of interactables) { let dist = Math.hypot(player.y - item.y, player.x - item.x); if (dist < minDist) { minDist = dist; nearestItem = item; } }
        if (nearestItem) { 
            const keyStr = keyMap['interact'] && keyMap['interact'].length > 0 ? keyMap['interact'][0].toUpperCase() : 'E'; 
            ctx.fillStyle = nearestItem.color; ctx.font = "24px 'VT323', monospace"; ctx.textAlign = "center"; 
            ctx.fillText(`[${keyStr}] TO HACK: ${nearestItem.label}`, canvas.width / 2, canvas.height - 280); 
        }
    }

    if (state.isPlanting) {
        const reqTime = (state.myTeam === 'red') ? 4000 : 6000;
        const pct = Math.min(1, state.plantProgress / reqTime);
        
        ctx.fillStyle = "#f1c40f";
        ctx.font = "bold 30px 'VT323', monospace";
        ctx.textAlign = "center";
        ctx.fillText(`${state.plantActionText}...`, canvas.width/2, canvas.height/2 + 80);
        
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(canvas.width/2 - 100, canvas.height/2 + 95, 200, 15);
        ctx.fillStyle = (state.myTeam === 'red') ? "#e74c3c" : "#3498db";
        ctx.fillRect(canvas.width/2 - 100, canvas.height/2 + 95, 200 * pct, 15);
        
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.strokeRect(canvas.width/2 - 100, canvas.height/2 + 95, 200, 15);
    }
}

// ==========================================
// OVERLAYS (Original)
// ==========================================
export function drawOverlays(ctx, canvas, state, player) {
    if (state.match && state.match.state === 'starting') {
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.textAlign = "center"; 
        ctx.font = "bold 150px 'VT323', monospace"; ctx.fillStyle = "#f1c40f";
        ctx.fillText(state.match.timeRemaining, canvas.width / 2, canvas.height / 2 + 30);
        ctx.font = "40px 'VT323', monospace"; ctx.fillStyle = "#ffffff";
        ctx.fillText("PREPARE FOR COMBAT", canvas.width / 2, canvas.height / 2 - 100);
    }

    if (state.match && state.match.state === 'ended') {
        ctx.fillStyle = "rgba(0, 0, 0, 0.95)"; ctx.fillRect(0, 0, canvas.width, canvas.height); 
        ctx.textAlign = "center"; ctx.font = "bold 100px 'VT323', monospace";
        let winText = "UNENTSCHIEDEN"; let winColor = "#bdc3c7"; 
        if (state.match.winner === state.myTeam) { winText = "VICTORY"; winColor = "#2ecc71"; } 
        else if (state.match.winner !== 'draw') { winText = "DEFEAT"; winColor = "#e74c3c"; }
        ctx.fillStyle = winColor; ctx.fillText(winText, canvas.width / 2, canvas.height / 2 - 20); 
        ctx.font = "32px 'VT323', monospace"; ctx.fillStyle = "#ecf0f1"; 
        ctx.fillText(`ZURÜCK ZUR LOBBY IN ${state.match.timeRemaining}s`, canvas.width / 2, canvas.height / 2 + 40);
    } 
    else if (state.isDead) {
        ctx.fillStyle = "rgba(10, 0, 0, 0.85)"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.textAlign = "center"; ctx.font = "bold 80px 'VT323', monospace"; ctx.fillStyle = "#ff0000"; ctx.fillText("UNIT DESTROYED", canvas.width / 2, canvas.height / 2 - 20);
        ctx.font = "32px 'VT323', monospace"; ctx.fillStyle = "#fd1a00"; 
        if (state.roomMode === 'knockout' || state.roomMode === 'sabotage') {
            if (state.match && state.match.state === 'waiting') { ctx.fillText("WARMUP: LEFT CLICK TO RESPAWN", canvas.width / 2, canvas.height / 2 + 40); } 
            else { ctx.fillText("WAITING FOR NEXT ROUND...", canvas.width / 2, canvas.height / 2 + 40); }
        } else {
            ctx.fillText("LEFT CLICK TO REBOOT OS", canvas.width / 2, canvas.height / 2 + 40);
        }
    }
}

// ==========================================
// RUNDE, ANALOGE RADAR MINIMAP (Extremer Phosphor-Look)
// ==========================================
export function drawMinimap(ctx, canvas, player, state, camera, socketId, mapData, helpers) {
    const { currentMapWidth, currentMapHeight, elevations, walls, smokeClouds, fireZones } = mapData;
    const { hasLineOfSight, isSightBlockedBySmoke, isPlayerInSmoke } = helpers;

    const radarRadius = 130;
    const padding = 30;
    const cx = canvas.width - radarRadius - padding;
    const cy = radarRadius + padding;

    let alpha = 0.85; 
    if (Math.hypot(mouse.x - cx, mouse.y - cy) < radarRadius + 20) alpha = 0.15;
    const screenPlayerX = player.x - camera.x; 
    const screenPlayerY = player.y - camera.y;
    if (Math.hypot(screenPlayerX - cx, screenPlayerY - cy) < radarRadius + 20) alpha = 0.15;

    ctx.globalAlpha = alpha;

    // 1. Radar-Hintergrund (Tiefes Schwarz mit minimalem Rotstich)
    ctx.fillStyle = "rgba(5, 0, 0, 0.95)";
    ctx.beginPath(); ctx.arc(cx, cy, radarRadius, 0, Math.PI * 2); ctx.fill();

    // 2. Weiches, unscharfes statisches Raster (Ghost-Grid)
    ctx.shadowBlur = 10;
    ctx.shadowColor = "#fd1a00";
    ctx.strokeStyle = "rgba(253, 26, 0, 0.1)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, radarRadius * 0.33, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, radarRadius * 0.66, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - radarRadius, cy); ctx.lineTo(cx + radarRadius, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - radarRadius); ctx.lineTo(cx, cy + radarRadius); ctx.stroke();
    ctx.shadowBlur = 0;

    // 3. CLIPPING-MASKE & PHOSPHOR-EFFEKT (Additive Blending)
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, radarRadius, 0, Math.PI * 2); ctx.clip();

    // DER WAHRE PHOSPHOR-TRICK: Additive Farbmischung! 
    // Überlappende rote Linien werden extrem hell (glühen auf)
    ctx.globalCompositeOperation = "lighter";
    
    // Starker, weicher Leucht-Schatten für absolut alles auf dem Radar
    ctx.shadowBlur = 20;
    ctx.shadowColor = "#fd1a00";

    const viewDist = 1800; // Maßstab des Radars
    const scale = radarRadius / viewDist;

    ctx.translate(cx, cy); 
    ctx.scale(scale, scale); 
    ctx.translate(-player.x, -player.y); 

    // 4. MAP ZEICHNEN (Glühende Phantome)
    ctx.strokeStyle = "rgba(253, 26, 0, 0.15)";
    ctx.lineWidth = 15;
    ctx.strokeRect(0, 0, currentMapWidth, currentMapHeight);

    // Wände als geisterhafte, undefinierte Umrisse
    ctx.fillStyle = "rgba(253, 26, 0, 0.03)";
    ctx.strokeStyle = "rgba(253, 26, 0, 0.15)";
    ctx.lineWidth = 6 / scale; 

    for (const e of elevations) {
        ctx.fillRect(e.x, e.y, e.width, e.height);
        ctx.strokeRect(e.x, e.y, e.width, e.height);
    }
    for (const w of walls) {
        ctx.fillRect(w.x, w.y, w.width, w.height);
        ctx.strokeRect(w.x, w.y, w.width, w.height);
    }

    // Störfelder (Rauch/Feuer) als unklare, heiße Wolken
    ctx.fillStyle = "rgba(253, 26, 0, 0.02)";
    for (const s of smokeClouds) { if (s.life > 0) { ctx.beginPath(); ctx.arc(s.x, s.y, s.currentRadius || 150, 0, Math.PI * 2); ctx.fill(); } }
    for (const f of fireZones) { ctx.beginPath(); ctx.arc(f.x, f.y, 150, 0, Math.PI * 2); ctx.fill(); }

    // Echos (Spieler als dicke, heiße Phosphor-Klecke)
    for (const id in state.serverPlayers) {
        const sp = state.serverPlayers[id];
        if (sp.isDead) continue;
        
        const isMe = (id === socketId);
        const isEnemy = !isMe && state.myTeam !== 'none' && state.myTeam !== sp.team;

        if (isEnemy) {
            if (isPlayerInSmoke(sp.x, sp.y)) continue;
            if (isSightBlockedBySmoke(player.x, player.y, sp.x, sp.y)) continue;
            const targetIsSneaking = sp.z === 0 && (sp.isSneaking || sp.isSliding);
            if (!hasLineOfSight(player.x, player.y, sp.x, sp.y, targetIsSneaking)) continue;
        }

        // Radialer Glow (Hell im Zentrum, verblassend am Rand)
        const blipRadius = 45;
        const grad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, blipRadius);
        grad.addColorStop(0, "rgba(255, 200, 200, 0.9)"); // Weißglühender Kern!
        grad.addColorStop(0.2, "rgba(253, 26, 0, 0.7)");
        grad.addColorStop(1, "rgba(253, 26, 0, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath(); 
        ctx.arc(sp.x, sp.y, blipRadius, 0, Math.PI * 2); 
        ctx.fill();
    }
    
    ctx.restore(); // Beendet Clipping, Blending und ShadowBlur

    // 5. RADAR-SWEEP (Sehr undeutlicher, verwaschener Strich)
    const time = Date.now() / 900; // Etwas langsamer für mehr "Gewicht"
    const sweepAngle = time % (Math.PI * 2);
    
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sweepAngle);
    
    // Verblassender, sehr weicher Schwanz
    const sweepGrad = ctx.createLinearGradient(0, 0, 0, radarRadius);
    sweepGrad.addColorStop(0, "rgba(253, 26, 0, 0)");
    sweepGrad.addColorStop(0.5, "rgba(253, 26, 0, 0.05)");
    sweepGrad.addColorStop(1, "rgba(253, 26, 0, 0.2)");
    
    ctx.fillStyle = sweepGrad;
    ctx.beginPath(); 
    ctx.moveTo(0,0); 
    ctx.arc(0, 0, radarRadius, -0.8, 0); // Breiterer Schwanz
    ctx.lineTo(0,0); 
    ctx.fill();
    
    // Unscharfe, dicke Glüh-Kante (Deutlich undeutlicher als vorher)
    ctx.shadowBlur = 25;
    ctx.shadowColor = "#fd1a00";
    ctx.strokeStyle = "rgba(253, 26, 0, 0.3)";
    ctx.lineWidth = 18; // Sehr breiter, weicher Pinsel
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(radarRadius, 0); ctx.stroke();
    
    // Leicht heißerer innerer Kern
    ctx.strokeStyle = "rgba(255, 100, 100, 0.5)"; 
    ctx.lineWidth = 3;
    ctx.stroke();
    
    ctx.restore();

    // 6. Äußerer Ring (Phosphor-Bloom)
    // Statt einem harten Strich zeichnen wir 2 weiche Linien übereinander
    ctx.shadowBlur = 15;
    ctx.shadowColor = "#fd1a00";
    
    ctx.strokeStyle = "rgba(253, 26, 0, 0.15)";
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(cx, cy, radarRadius, 0, Math.PI * 2); ctx.stroke();
    
    ctx.strokeStyle = "rgba(253, 26, 0, 0.5)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 7. Künstliche CRT-Scanlines NUR über der Radar-Glasscheibe
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, radarRadius, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    for(let i = cy - radarRadius; i < cy + radarRadius; i += 3) {
        ctx.fillRect(cx - radarRadius, i, radarRadius * 2, 1);
    }
    ctx.restore();

    ctx.globalAlpha = 1.0; 
}