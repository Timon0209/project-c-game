// hud.js
import { WEAPONS, GAME_CONFIG } from './config.js';
import { distToSegment } from './utils.js';
// FIX: "mouse" wurde zum Import hinzugefügt!
import { keyMap, mouse } from './input.js'; 
import { getAmmo, getIsReloading, getReloadProgress, getCurrentSpread, getBarrelPosition } from './projectiles.js';
import { isInVision } from './vision.js';

function getInteractionPrompt(player, state, interactables, hackZones, shield) {
    if (state.isDead || state.isPlanting || player.grapple.state !== 'idle') return null;

    const formatKey = (action, fallback) => {
        const raw = (keyMap[action] && keyMap[action].length > 0) ? keyMap[action][0] : fallback;
        return raw === ' ' ? 'SPC' : raw.toUpperCase();
    };
    const keyStr = formatKey('interact', 'e');

    // 1. Türen
    if (state.doors) {
        let bestDist = 50;
        let bestDoor = null;
        for (const id in state.doors) {
            const d = state.doors[id];
            if (d.currentAngle === undefined) continue;
            const endX = d.x + Math.cos(d.currentAngle) * d.width;
            const endY = d.y + Math.sin(d.currentAngle) * d.width;
            const dist = distToSegment(player.x, player.y, d.x, d.y, endX, endY);
            if (dist < bestDist) { bestDist = dist; bestDoor = d; }
        }
        if (bestDoor) {
            return bestDoor.isLocked
                ? { text: "LOCKED", color: "#888888" }
                : { text: `[${keyStr}] ${bestDoor.isOpen ? 'CLOSE' : 'OPEN'} DOOR`, color: "#fd1a00" };
        }
    }

    // 2. C4 Plant / Defuse (Sabotage)
    if (state.roomMode === 'sabotage' && state.match && state.match.state === 'playing' && player.z === 0 && hackZones) {
        let inZone = -1;
        for (let i = 0; i < hackZones.length; i++) {
            const z = hackZones[i];
            if (player.x >= z.x && player.x <= z.x + z.width && player.y >= z.y && player.y <= z.y + z.height) {
                inZone = i;
                break;
            }
        }
        if (inZone !== -1) {
            const isAttacker = state.myTeam === 'red';
            const isDefender = state.myTeam === 'blue';
            if (isAttacker && !state.match.isSabotageActive && state.match.bomb && state.match.bomb.carrierId === state.myId) {
                return { text: `HOLD [${keyStr}] PLANT C4`, color: "#f1c40f" };
            }
            if (isDefender && state.match.isSabotageActive && state.match.activeZoneIndex === inZone) {
                return { text: `HOLD [${keyStr}] DEFUSE C4`, color: "#3498db" };
            }
        }
    }

    // 3. Interactables (Hacks)
    if (interactables) {
        let bestItem = null;
        let bestDist = Infinity;
        for (const item of interactables) {
            const dist = Math.hypot(player.y - item.y, player.x - item.x);
            if (dist < item.radius + 40 && dist < bestDist) { bestDist = dist; bestItem = item; }
        }
        if (bestItem) {
            return { text: `[${keyStr}] ${bestItem.label}`, color: bestItem.color || "#fd1a00" };
        }
    }

    // 4. Ziplines
    if (state.zipLines) {
        for (const zip of state.zipLines) {
            if (distToSegment(player.x, player.y, zip.startX, zip.startY, zip.endX, zip.endY) < 50) {
                return { text: `[${keyStr}] ZIPLINE`, color: "#f39c12" };
            }
        }
    }

    // 5. Aufgestelltes Schild aufheben
    if (player.loadout.system === 'shield' && shield.isDeployed && !shield.isToggling && !shield.isBroken) {
        if (Math.hypot(shield.centerX - player.x, shield.centerY - player.y) <= 100) {
            const sysStr = formatKey('system', 'f');
            return { text: `[${sysStr}] PICKUP SHIELD`, color: "#f1c40f" };
        }
    }

    return null;
}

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
        
        if (!WEAPONS[player.weapon].shellReload) {
            ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
            ctx.fillRect(barX + barW * 0.3, barY, 2, barH);
            ctx.fillRect(barX + barW * 0.6, barY, 2, barH);
        }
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
    // 5. OBEN MITTE: TACTICAL MATCH INFO (WCU-STYLE)
    // ==========================================
    if (['tdm', 'knockout', 'sabotage'].includes(state.roomMode) && state.match && state.match.state !== 'ended') {
        const match = state.match;
        const boxW = 340;
        const boxH = 48;
        const boxX = canvas.width / 2 - boxW / 2;
        const boxY = 14;

        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        // Haupt-Container
        ctx.shadowBlur = 10;
        ctx.shadowColor = "rgba(253, 26, 0, 0.35)";
        ctx.fillStyle = "rgba(10, 0, 0, 0.85)";
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = "#fd1a00";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
        ctx.shadowBlur = 0;

        // Trennlinien (BLU | TIMER | RED)
        ctx.strokeStyle = "rgba(253, 26, 0, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(boxX + 100, boxY + 8); ctx.lineTo(boxX + 100, boxY + boxH - 8);
        ctx.moveTo(boxX + boxW - 100, boxY + 8); ctx.lineTo(boxX + boxW - 100, boxY + boxH - 8);
        ctx.stroke();

        // Team-Punkte
        ctx.font = "bold 30px 'VT323', monospace";
        ctx.fillStyle = "#3498db";
        ctx.fillText(`BLU ${match.scoreBlue}`, boxX + 50, boxY + boxH / 2 + 1);
        ctx.fillStyle = "#fd1a00";
        ctx.fillText(`${match.scoreRed} RED`, boxX + boxW - 50, boxY + boxH / 2 + 1);

        // Mitte: Zeit / Status
        ctx.font = "28px 'VT323', monospace";
        ctx.fillStyle = "#ff5533";
        if (match.state === 'starting') {
            ctx.fillText("STANDBY", canvas.width / 2, boxY + boxH / 2 + 1);
        } else if (state.roomMode === 'knockout' || state.roomMode === 'sabotage') {
            if (match.state === 'round_end') {
                ctx.fillText(`NEXT ${match.timeRemaining}S`, canvas.width / 2, boxY + boxH / 2 + 1);
            } else {
                const m = Math.floor(Math.max(0, match.timeRemaining) / 60).toString().padStart(2, '0');
                const s = (Math.max(0, match.timeRemaining) % 60).toString().padStart(2, '0');
                ctx.fillText(`R${match.round} | ${m}:${s}`, canvas.width / 2, boxY + boxH / 2 + 1);
            }
        } else {
            const m = Math.floor(Math.max(0, match.timeRemaining) / 60).toString().padStart(2, '0');
            const s = (Math.max(0, match.timeRemaining) % 60).toString().padStart(2, '0');
            ctx.fillText(`${m}:${s}`, canvas.width / 2, boxY + boxH / 2 + 1);
        }

        // Infotext: Warmup-Banner im Terminal-Look
        if (match.state === 'waiting') {
            const infoText = "WARMUP // HOST MUST TYPE /START";
            ctx.font = "20px 'VT323', monospace";
            const infoW = ctx.measureText(infoText).width + 24;
            const infoH = 26;
            const infoY = boxY + boxH + 8;

            ctx.fillStyle = "rgba(10, 0, 0, 0.85)";
            ctx.fillRect(canvas.width / 2 - infoW / 2, infoY, infoW, infoH);
            ctx.strokeStyle = "rgba(253, 26, 0, 0.7)";
            ctx.lineWidth = 1;
            ctx.strokeRect(canvas.width / 2 - infoW / 2, infoY, infoW, infoH);

            ctx.fillStyle = "#fd1a00";
            ctx.fillText(infoText, canvas.width / 2, infoY + infoH / 2 + 1);
        }

        // Sabotage C4-Timer im gleichen Stil
        if (state.roomMode === 'sabotage' && match.isSabotageActive) {
            const c4W = 210;
            const c4H = 38;
            const c4Y = boxY + boxH + 10;
            const sm = Math.floor(Math.max(0, match.sabotageTimer) / 60).toString().padStart(2, '0');
            const ss = (Math.max(0, match.sabotageTimer) % 60).toString().padStart(2, '0');
            const blink = Math.floor(Date.now() / 300) % 2 === 0;

            ctx.fillStyle = "rgba(25, 0, 0, 0.9)";
            ctx.fillRect(canvas.width / 2 - c4W / 2, c4Y, c4W, c4H);
            ctx.strokeStyle = blink ? "#ff0000" : "#881100";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(canvas.width / 2 - c4W / 2, c4Y, c4W, c4H);

            ctx.font = "bold 30px 'VT323', monospace";
            ctx.fillStyle = blink ? "#ff2200" : "#fd1a00";
            ctx.fillText(`C4 // ${sm}:${ss}`, canvas.width / 2, c4Y + c4H / 2 + 1);

            if (match.sabotageTimer <= 10 && match.sabotageTimer % 2 === 0) {
                ctx.fillStyle = "rgba(253, 26, 0, 0.14)";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
        }

        ctx.restore();
    }

    // ==========================================
    // 6. INTERAKTIONEN (UNTER DEM FADENKREUZ) & C4 PLANTING
    // ==========================================
    const prompt = getInteractionPrompt(player, state, interactables, hackZones, shield);
    if (prompt) {
        const hasCrosshairBar = shield.isToggling || player.grapple.state === 'anchoring_zip' || (WEAPONS[player.weapon] && getIsReloading());
        const py = mouse.y + (hasCrosshairBar ? 42 : 28);

        ctx.save();
        ctx.font = "18px 'VT323', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const padX = 7;
        const boxW = ctx.measureText(prompt.text).width + padX * 2;
        const boxH = 20;

        ctx.fillStyle = "rgba(10, 0, 0, 0.75)";
        ctx.fillRect(mouse.x - boxW / 2, py - boxH / 2, boxW, boxH);
        ctx.strokeStyle = prompt.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(mouse.x - boxW / 2, py - boxH / 2, boxW, boxH);

        ctx.fillStyle = prompt.color;
        ctx.fillText(prompt.text, mouse.x, py + 1);
        ctx.restore();
    }

    if (state.isPlanting) {
        const isPlant = (state.myTeam === 'red');
        const reqTime = isPlant ? 4000 : 6000;
        const pct = Math.min(1, state.plantProgress / reqTime);
        const accent = isPlant ? "#fd1a00" : "#3498db";
        const accentDim = isPlant ? "rgba(253, 26, 0, 0.25)" : "rgba(52, 152, 219, 0.25)";

        const boxW = 240;
        const boxH = 54;
        const boxX = canvas.width / 2 - boxW / 2;
        const boxY = canvas.height / 2 + 72;

        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = accentDim;
        ctx.fillStyle = "rgba(10, 0, 0, 0.88)";
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
        ctx.shadowBlur = 0;

        ctx.font = "bold 24px 'VT323', monospace";
        ctx.fillStyle = accent;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`// ${state.plantActionText} ${Math.round(pct * 100)}% //`, canvas.width / 2, boxY + 18);

        const barX = boxX + 14;
        const barY = boxY + 34;
        const barW = boxW - 28;
        const barH = 10;

        ctx.fillStyle = accentDim;
        ctx.fillRect(barX, barY, barW, barH);
        ctx.fillStyle = accent;
        ctx.fillRect(barX, barY, barW * pct, barH);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barW, barH);
        ctx.restore();
    }
}

// ==========================================
// OVERLAYS (Original)
// ==========================================
export function drawOverlays(ctx, canvas, state, player) {
    if (state.match && state.match.state === 'starting') {
        const panelW = 440;
        const panelH = 210;
        const panelX = canvas.width / 2 - panelW / 2;
        const panelY = canvas.height / 2 - panelH / 2;

        ctx.save();
        ctx.fillStyle = "rgba(10, 0, 0, 0.78)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Terminal-Rahmen
        ctx.shadowBlur = 16;
        ctx.shadowColor = "rgba(253, 26, 0, 0.4)";
        ctx.fillStyle = "rgba(10, 0, 0, 0.92)";
        ctx.fillRect(panelX, panelY, panelW, panelH);
        ctx.strokeStyle = "#fd1a00";
        ctx.lineWidth = 2;
        ctx.strokeRect(panelX, panelY, panelW, panelH);
        ctx.shadowBlur = 0;

        // Obere & untere Trennlinie
        ctx.strokeStyle = "rgba(253, 26, 0, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(panelX + 20, panelY + 44); ctx.lineTo(panelX + panelW - 20, panelY + 44);
        ctx.moveTo(panelX + 20, panelY + panelH - 36); ctx.lineTo(panelX + panelW - 20, panelY + panelH - 36);
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        ctx.font = "28px 'VT323', monospace";
        ctx.fillStyle = "#fd1a00";
        ctx.fillText("// PREPARE FOR COMBAT //", canvas.width / 2, panelY + 24);

        ctx.shadowBlur = 18;
        ctx.shadowColor = "#fd1a00";
        ctx.font = "bold 120px 'VT323', monospace";
        ctx.fillStyle = "#ff2a00";
        ctx.fillText(state.match.timeRemaining, canvas.width / 2, canvas.height / 2 + 8);
        ctx.shadowBlur = 0;

        ctx.font = "22px 'VT323', monospace";
        ctx.fillStyle = "#881100";
        ctx.fillText("SYSTEMS LOCKED // DEPLOYING UNIT", canvas.width / 2, panelY + panelH - 18);
        ctx.restore();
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
        const isEnemy = !isMe && (state.myTeam === 'none' || state.myTeam !== sp.team);

        if (isEnemy) {
            if (isPlayerInSmoke(sp.x, sp.y)) continue;
            if (!isInVision(sp.x, sp.y)) continue;
            const targetIsSneaking = sp.z === 0 && (sp.isSneaking || sp.isSliding);
            if (targetIsSneaking && !hasLineOfSight(player.x, player.y, sp.x, sp.y, true)) continue;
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