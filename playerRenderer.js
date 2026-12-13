// playerRenderer.js
import { isActionPressed } from './input.js';
import { shield } from './shield.js';
import { assets } from './assets.js';
import { ANIM_CONFIG } from './config.js';
import { player } from './player.js';

const scaleFactor = 2.5; 
const baseOffsetX = 0; const baseOffsetY = 0;
const headOffsetX = 8; const headOffsetY = 0;
const jumpHeadOffsetX = 10; const jumpHeadOffsetY = 0;  
const jumpWpnOffsetX = -15; const jumpWpnOffsetY = 5;   
const JUMP_MAX_SCALE = 1.1; 

export function drawGrappleRope(ctx, x1, y1, x2, y2, state) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#7a7568"; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    
    ctx.strokeStyle = "#a39c8c"; ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);

    if (assets && assets.loaded === assets.total) {
        let hookImg = null;
        if (state === 'pulling' || state === 'anchoring_zip') hookImg = assets.images.grappling_hook_open;
        else if (state === 'shooting_short' || state === 'shooting_zip') hookImg = assets.images.grappling_hook_closed;

        if (hookImg) {
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const hScale = scaleFactor * 0.7;
            const drawW = Math.round(hookImg.width * hScale); 
            const drawH = Math.round(hookImg.height * hScale);
            ctx.save();
            ctx.translate(Math.round(x2), Math.round(y2)); ctx.rotate(angle);
            ctx.drawImage(hookImg, Math.round(-drawW/2), Math.round(-drawH/2), drawW, drawH);
            ctx.restore();
        }
    }
}

const ZIPLINE_SCALE = 1.5;

export function drawZipline(ctx, zip) {
    const angle = Math.atan2(zip.endY - zip.startY, zip.endX - zip.startX);
    const sx = Math.round(zip.startX);
    const sy = Math.round(zip.startY);
    const assetsReady = assets && assets.loaded === assets.total;

    if (assetsReady && assets.images.zipline_base) {
        const baseImg = assets.images.zipline_base;
        const bw = Math.round(baseImg.width * ZIPLINE_SCALE);
        const bh = Math.round(baseImg.height * ZIPLINE_SCALE);
        ctx.drawImage(baseImg, Math.round(sx - bw / 2), Math.round(sy - bh / 2), bw, bh);
    }

    drawGrappleRope(ctx, zip.startX, zip.startY, zip.endX, zip.endY, 'anchoring_zip');

    if (assetsReady && assets.images.zipline_head) {
        const headImg = assets.images.zipline_head;
        const hw = Math.round(headImg.width * ZIPLINE_SCALE);
        const hh = Math.round(headImg.height * ZIPLINE_SCALE);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(angle);
        ctx.drawImage(headImg, Math.round(-hw / 2), Math.round(-hh / 2), hw, hh);
        ctx.restore();
    }
}

export function drawPlayer(ctx, myTeam, onBeforeHead = null) {
    if (player.isSliding) {
        ctx.fillStyle = "rgba(149, 165, 166, 0.3)"; ctx.beginPath(); ctx.arc(player.x - player.slideDx * 15, player.y - player.slideDy * 15, player.radius * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.closePath();
    }

    ctx.save(); ctx.translate(player.x, player.y); 
    
    if (player.z > 0) { ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.arc(0, 0, player.radius - (player.z * 0.4), 0, Math.PI * 2); ctx.fill(); }

    let scale = 1; if (player.z > 0) { scale = 1 + (player.z / 20) * (JUMP_MAX_SCALE - 1); } else if (isActionPressed('sneak') || player.isSliding) { scale = 0.85; } ctx.scale(scale, scale);
    const sideMult = player.shoulderSide || 1;

    if (assets && assets.loaded === assets.total) {
        let isSneaking = isActionPressed('sneak') && assets.images.player_sneak; let isJumping = player.z > 0 && assets.images.player_jump; let isSprintingState = player.isSprinting && !isJumping && !player.isSliding;
        const isPunching = (player.punchTimer || 0) > 0 && assets.images.player_punch;
        const punchPullback = isPunching ? Math.sin((player.punchTimer / 22) * Math.PI) * 16 : 0;
        let baseImg = assets.images.player_base; if (isSneaking) baseImg = assets.images.player_sneak; if (isJumping) baseImg = assets.images.player_jump;
        let isSprintingSprite = false; let sprintFlipY = 1;
        if (isSprintingState && assets.images.player_sprint) { let cycleSin = Math.sin(player.walkCycle || 0); if (cycleSin > ANIM_CONFIG.sprintFrameThreshold) { isSprintingSprite = true; sprintFlipY = -1; } else if (cycleSin < -ANIM_CONFIG.sprintFrameThreshold) { isSprintingSprite = true; sprintFlipY = 1; } }

        let currentHeadOffsetX = isJumping ? jumpHeadOffsetX : (isSprintingState ? ANIM_CONFIG.sprintHeadOffsetX : headOffsetX); let currentHeadOffsetY = isJumping ? jumpHeadOffsetY : (isSprintingState ? ANIM_CONFIG.sprintHeadOffsetY : headOffsetY);
        let currentWpnOffsetX = (isJumping ? jumpWpnOffsetX : (isSprintingState ? ANIM_CONFIG.sprintWpnOffsetX : 0)) - punchPullback; let currentWpnOffsetY = isJumping ? jumpWpnOffsetY : (isSprintingState ? ANIM_CONFIG.sprintWpnOffsetY : 0);
        let cycle = player.walkCycle || 0; let strength = player.walkStrength || 0; let relDir = player.isMoving ? (player.moveDir - player.baseAngle) : 0; let dirX = Math.cos(relDir); let dirY = Math.sin(relDir); let sidePenalty = Math.abs(dirY); 
        let legCycle = cycle + (sideMult === -1 ? Math.PI : 0);

        if (!isJumping && !player.isSliding) {
            ctx.save(); ctx.rotate(player.baseAngle);
            let sprintLegMult = isSprintingState ? ANIM_CONFIG.sprintStrideMult : 1.0; let shoeStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.shoeSideStrideMult)); let kneeStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.kneeSideStrideMult));
            let rawL_Shoe = Math.sin(legCycle) * strength * shoeStrideMult; let rawR_Shoe = Math.sin(legCycle + Math.PI) * strength * shoeStrideMult; let rawL_Knee = Math.sin(legCycle) * strength * kneeStrideMult; let rawR_Knee = Math.sin(legCycle + Math.PI) * strength * kneeStrideMult;
            let activeShoeStride = ANIM_CONFIG.shoeStrideX * sprintLegMult; let activeKneeStride = ANIM_CONFIG.kneeStrideX * sprintLegMult;
            let moveX_L_Shoe = rawL_Shoe * activeShoeStride * dirX; let moveY_L_Shoe = rawL_Shoe * activeShoeStride * dirY; let moveX_R_Shoe = rawR_Shoe * activeShoeStride * dirX; let moveY_R_Shoe = rawR_Shoe * activeShoeStride * dirY;
            let moveX_L_Knee = rawL_Knee * activeKneeStride * dirX; let moveY_L_Knee = rawL_Knee * activeKneeStride * dirY; let moveX_R_Knee = rawR_Knee * activeKneeStride * dirX; let moveY_R_Knee = rawR_Knee * activeKneeStride * dirY;
            moveX_L_Shoe = moveX_L_Shoe > 0 ? moveX_L_Shoe : moveX_L_Shoe * ANIM_CONFIG.shoeBackwardMult; moveX_R_Shoe = moveX_R_Shoe > 0 ? moveX_R_Shoe : moveX_R_Shoe * ANIM_CONFIG.shoeBackwardMult; moveX_L_Knee = moveX_L_Knee > 0 ? moveX_L_Knee : moveX_L_Knee * ANIM_CONFIG.kneeBackwardMult; moveX_R_Knee = moveX_R_Knee > 0 ? moveX_R_Knee : moveX_R_Knee * ANIM_CONFIG.kneeBackwardMult;
            let lFootX = ANIM_CONFIG.shoeOffsetX + moveX_L_Shoe; let lFootY = ANIM_CONFIG.shoeOffsetY - ANIM_CONFIG.shoeStanceY + moveY_L_Shoe; let rFootX = ANIM_CONFIG.shoeOffsetX + moveX_R_Shoe; let rFootY = ANIM_CONFIG.shoeOffsetY + ANIM_CONFIG.shoeStanceY + moveY_R_Shoe; let lKneeX = ANIM_CONFIG.kneeOffsetX + moveX_L_Knee; let lKneeY = ANIM_CONFIG.kneeOffsetY - ANIM_CONFIG.kneeStanceY + moveY_L_Knee; let rKneeX = ANIM_CONFIG.kneeOffsetX + moveX_R_Knee; let rKneeY = ANIM_CONFIG.kneeOffsetY + ANIM_CONFIG.kneeStanceY + moveY_R_Knee;
            if (assets.images.player_shoe) { let sImg = assets.images.player_shoe; let sW = sImg.width * scaleFactor; let sH = sImg.height * scaleFactor; ctx.save(); ctx.translate(lFootX + baseOffsetX, lFootY + baseOffsetY); ctx.rotate(-ANIM_CONFIG.shoeRotation * (Math.PI / 180)); ctx.drawImage(sImg, -sW/2, -sH/2, sW, sH); ctx.restore(); ctx.save(); ctx.translate(rFootX + baseOffsetX, rFootY + baseOffsetY); ctx.rotate(ANIM_CONFIG.shoeRotation * (Math.PI / 180)); ctx.drawImage(sImg, -sW/2, -sH/2, sW, sH); ctx.restore(); }
            if (assets.images.player_knee) { let kImg = assets.images.player_knee; let kW = kImg.width * scaleFactor; let kH = kImg.height * scaleFactor; ctx.save(); ctx.translate(lKneeX + baseOffsetX, lKneeY + baseOffsetY); ctx.rotate(-ANIM_CONFIG.kneeRotation * (Math.PI / 180)); ctx.drawImage(kImg, -kW/2, -kH/2, kW, kH); ctx.restore(); ctx.save(); ctx.translate(rKneeX + baseOffsetX, rKneeY + baseOffsetY); ctx.rotate(ANIM_CONFIG.kneeRotation * (Math.PI / 180)); ctx.drawImage(kImg, -kW/2, -kH/2, kW, kH); ctx.restore(); }
            ctx.restore();
        }

        let activeWpn = player.weapon === 'tactical' ? player.loadout.primary : player.weapon;
        let dynamicWpnOffsetX = 0; if (isSprintingState) { let wpnStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.armSideStrideMult)); let rawWpn = Math.cos((cycle * ANIM_CONFIG.armSwingFreq) + ANIM_CONFIG.wpnPhaseOffset) * strength * wpnStrideMult; dynamicWpnOffsetX = rawWpn * ANIM_CONFIG.wpnStrideX * dirX; }
        
        ctx.save(); ctx.rotate(player.angle); ctx.scale(1, sideMult); ctx.translate(currentWpnOffsetX + dynamicWpnOffsetX, currentWpnOffsetY); 
        
        const pistolOffsetX = 10;
        const pistolOffsetY = 24;

        if (!shield.isEquipped && !shield.isToggling) {
            if (activeWpn === 'rifle' && assets.images.weapon_riffle) { 
                const wpnImg = assets.images.weapon_riffle; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; ctx.drawImage(wpnImg, -4, -(drawWpnH / 2) + 17, drawWpnW, drawWpnH); 
            } 
            else if (activeWpn === 'sniper' && assets.images.weapon_sniper) { 
                const wpnImg = assets.images.weapon_sniper; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; ctx.drawImage(wpnImg, -8, -(drawWpnH / 2) + 17, drawWpnW, drawWpnH); 
            }
            else if (activeWpn === 'shotgun' && assets.images.weapon_shotgun) {
                const wpnImg = assets.images.weapon_shotgun; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor;
                ctx.drawImage(wpnImg, -4, -(drawWpnH / 2) + 17, drawWpnW, drawWpnH);
            }
            else if (activeWpn === 'grapple' && assets.images.gadget_grappler) { 
                const wpnImg = assets.images.gadget_grappler; const drawWpnW = Math.round(wpnImg.width * scaleFactor); const drawWpnH = Math.round(wpnImg.height * scaleFactor); ctx.drawImage(wpnImg, -4, Math.round(-(drawWpnH / 2) + 17), drawWpnW, drawWpnH); 
            }
            else if (activeWpn === 'pistol' && assets.images.weapon_pistol) { 
                const wpnImg = assets.images.weapon_pistol; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; 
                ctx.drawImage(wpnImg, pistolOffsetX, -(drawWpnH / 2) + pistolOffsetY, drawWpnW, drawWpnH); 
            }
            else if (activeWpn === 'pistol') { ctx.fillStyle = "#e67e22"; ctx.fillRect(10, -4, 15, 8); ctx.fillStyle = "#2c3e50"; ctx.fillRect(25, -2, 6, 4); } 
            else if (activeWpn === 'sniper') { ctx.fillStyle = "#2c3e50"; ctx.fillRect(10, -4, 45, 8); ctx.fillStyle = "#7f8c8d"; ctx.fillRect(20, -6, 12, 12); } 
            else if (activeWpn === 'hands') { 
                ctx.fillStyle = "#e67e22"; 
                ctx.beginPath(); ctx.arc(10, -7, 4, 0, Math.PI * 2); ctx.fill(); 
                ctx.beginPath(); ctx.arc(10, 7, 4, 0, Math.PI * 2); ctx.fill(); 
            } 
        } else if (shield.isEquipped && !isActionPressed('sneak')) {
            if (activeWpn === 'pistol' && assets.images.weapon_pistol) { 
                const wpnImg = assets.images.weapon_pistol; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; 
                ctx.drawImage(wpnImg, pistolOffsetX, -(drawWpnH / 2) + pistolOffsetY, drawWpnW, drawWpnH); 
            } else if (activeWpn === 'pistol') { ctx.fillStyle = "#e67e22"; ctx.fillRect(10, -4, 15, 8); ctx.fillStyle = "#2c3e50"; ctx.fillRect(25, -2, 6, 4); } 
            else if (activeWpn === 'hands') { 
                ctx.fillStyle = "#e67e22"; 
                ctx.beginPath(); ctx.arc(10, -7, 4, 0, Math.PI * 2); ctx.fill(); 
                ctx.beginPath(); ctx.arc(10, 7, 4, 0, Math.PI * 2); ctx.fill(); 
            } 
        }
        ctx.restore();

        ctx.save(); ctx.rotate(player.baseAngle);
        if (isSprintingState && !isPunching && assets.images.player_arm) {
            let armImg = assets.images.player_arm; let aW = armImg.width * scaleFactor * ANIM_CONFIG.armScale; let aH = armImg.height * scaleFactor * ANIM_CONFIG.armScale;
            let armStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.armSideStrideMult)); let rawArm = Math.cos((cycle * ANIM_CONFIG.armSwingFreq) + ANIM_CONFIG.armPhaseOffset) * strength * armStrideMult; let moveX_Arm = rawArm * ANIM_CONFIG.armStrideX * dirX; let moveY_Arm = rawArm * ANIM_CONFIG.armStrideX * dirY; moveX_Arm = moveX_Arm > 0 ? moveX_Arm : moveX_Arm * ANIM_CONFIG.armBackwardMult;
            let armY = (ANIM_CONFIG.armStanceY * sideMult) + moveY_Arm; ctx.translate(ANIM_CONFIG.armOffsetX + moveX_Arm + baseOffsetX, armY + baseOffsetY); ctx.rotate(ANIM_CONFIG.armRotation * (Math.PI / 180));
            if (ANIM_CONFIG.armFlipY) { ctx.scale(1, -sideMult); } else if (sideMult === -1) { ctx.scale(1, -1); }
            ctx.drawImage(armImg, -aW / 2, -aH / 2, aW, aH);
        }
        ctx.restore();

        if (player.weapon === 'tactical') {
            ctx.save(); ctx.rotate(player.angle);
            const GREN_FWD = 26;      
            const GREN_SIDE = 20;     
            ctx.translate(GREN_FWD, GREN_SIDE * -sideMult);
            
            let isSmoke = false;
            if (player.grenadeInventory && player.grenadeInventory.primary) {
                isSmoke = player.grenadeInventory.primary.type === 'smoke';
            }
            
            let gImg = (isSmoke && assets.images.item_smoke) ? assets.images.item_smoke : assets.images.item_grenade;
            if (gImg) {
                const gW = gImg.width * scaleFactor * 0.7;
                const gH = gImg.height * scaleFactor * 0.7;
                ctx.drawImage(gImg, -gW/2, -gH/2, gW, gH);
            }
            ctx.restore();
        }

        if (isPunching) {
            const pImg = assets.images.player_punch;
            const drawPunchW = pImg.width * scaleFactor;
            const drawPunchH = pImg.height * scaleFactor;
            ctx.save();
            ctx.rotate(player.angle);
            ctx.scale(1, sideMult);
            ctx.drawImage(pImg, -(drawPunchW / 2) + baseOffsetX, -(drawPunchH / 2) + baseOffsetY, drawPunchW, drawPunchH);
            ctx.restore();
        } else {
            ctx.save(); ctx.rotate(player.baseAngle);
            if (baseImg) {
                let tScale = 1.0; let tOffsetX = 0; let tOffsetY = 0;
                if (isSprintingState) { if (isSprintingSprite) { tScale = ANIM_CONFIG.sprintTorsoScaleMult; tOffsetX = ANIM_CONFIG.sprintTorsoOffsetX; tOffsetY = ANIM_CONFIG.sprintTorsoOffsetY; baseImg = assets.images.player_sprint; } else { tScale = ANIM_CONFIG.sprintBaseTorsoScaleMult; tOffsetX = ANIM_CONFIG.sprintBaseTorsoOffsetX; tOffsetY = ANIM_CONFIG.sprintBaseTorsoOffsetY; } }
                let drawBaseW = baseImg.width * scaleFactor * tScale; let drawBaseH = baseImg.height * scaleFactor * tScale;
                ctx.save(); if (isSprintingSprite) { ctx.scale(1, sprintFlipY); } ctx.drawImage(baseImg, -(drawBaseW / 2) + baseOffsetX + tOffsetX, -(drawBaseH / 2) + baseOffsetY + tOffsetY, drawBaseW, drawBaseH); ctx.restore();
                if (isSprintingState && assets.images.player_sprint_backpack) { let bpImg = assets.images.player_sprint_backpack; let bpW = bpImg.width * scaleFactor * ANIM_CONFIG.backpackScale; let bpH = bpImg.height * scaleFactor * ANIM_CONFIG.backpackScale; ctx.save(); ctx.translate(ANIM_CONFIG.backpackOffsetX, ANIM_CONFIG.backpackOffsetY); ctx.rotate(ANIM_CONFIG.backpackRotation * (Math.PI / 180)); ctx.drawImage(bpImg, -bpW / 2, -bpH / 2, bpW, bpH); ctx.restore(); }
            }
            ctx.restore();
        }

        if (onBeforeHead) onBeforeHead(ctx, scale);

        ctx.save(); ctx.rotate(player.angle);
        if (assets.images.player_head) { let headImg = assets.images.player_head; let drawHeadW = headImg.width * scaleFactor; let drawHeadH = headImg.height * scaleFactor; ctx.drawImage(headImg, -(drawHeadW / 2) + currentHeadOffsetX, -(drawHeadH / 2) + currentHeadOffsetY, drawHeadW, drawHeadH); }
        ctx.restore();
    } else {
        ctx.rotate(player.angle); let pColor = myTeam === 'red' ? "#e74c3c" : "#3498db"; let pDark = myTeam === 'red' ? "#c0392b" : "#2980b9";
        ctx.fillStyle = pColor; ctx.beginPath(); ctx.arc(0, 0, player.radius, 0, Math.PI * 2); ctx.fill(); ctx.closePath();
        ctx.fillStyle = pDark; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.closePath();
    }
    ctx.restore(); 
}

export function drawOtherPlayer(ctx, p, myTeam, onBeforeHead = null) {
    if (p.isDead) return;

    ctx.save(); ctx.translate(p.x, p.y); 

    if (p.z > 0) { ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.arc(0, 0, 25 - (p.z * 0.4), 0, Math.PI * 2); ctx.fill(); }

    let scale = 1; if (p.z > 0) { scale = 1 + (p.z / 20) * (JUMP_MAX_SCALE - 1); } else if (p.isSneaking || p.isSliding) { scale = 0.85; } ctx.scale(scale, scale);
    const sideMult = p.shoulderSide || 1;

    if (assets && assets.loaded === assets.total) {
        let isSneaking = p.isSneaking && assets.images.player_sneak; let isJumping = p.z > 0 && assets.images.player_jump; let isSprintingState = p.isSprinting && !isJumping && !p.isSliding; 
        const isPunching = (p.punchTimer || 0) > 0 && assets.images.player_punch;
        const punchPullback = isPunching ? Math.sin((p.punchTimer / 22) * Math.PI) * 16 : 0;
        let baseImg = assets.images.player_base; if (isSneaking) baseImg = assets.images.player_sneak; if (isJumping) baseImg = assets.images.player_jump;
        let isSprintingSprite = false; let sprintFlipY = 1;
        if (isSprintingState && assets.images.player_sprint) { let cycleSin = Math.sin(p.walkCycle || 0); if (cycleSin > ANIM_CONFIG.sprintFrameThreshold) { isSprintingSprite = true; sprintFlipY = -1; } else if (cycleSin < -ANIM_CONFIG.sprintFrameThreshold) { isSprintingSprite = true; sprintFlipY = 1; } }

        let baseAng = p.baseAngle !== undefined ? p.baseAngle : p.angle;
        let currentHeadOffsetX = isJumping ? jumpHeadOffsetX : (isSprintingState ? ANIM_CONFIG.sprintHeadOffsetX : headOffsetX); let currentHeadOffsetY = isJumping ? jumpHeadOffsetY : (isSprintingState ? ANIM_CONFIG.sprintHeadOffsetY : headOffsetY);
        let currentWpnOffsetX = (isJumping ? jumpWpnOffsetX : (isSprintingState ? ANIM_CONFIG.sprintWpnOffsetX : 0)) - punchPullback; let currentWpnOffsetY = isJumping ? jumpWpnOffsetY : (isSprintingState ? ANIM_CONFIG.sprintWpnOffsetY : 0);

        let cycle = p.walkCycle || 0; let strength = p.walkStrength || 0; let relDir = p.isMoving ? ((p.moveDir !== undefined ? p.moveDir : 0) - baseAng) : 0; let dirX = Math.cos(relDir); let dirY = Math.sin(relDir); let sidePenalty = Math.abs(dirY); 
        let legCycle = cycle + (sideMult === -1 ? Math.PI : 0);

        if (!isJumping && !p.isSliding) {
            ctx.save(); ctx.rotate(baseAng);
            let sprintLegMult = isSprintingState ? ANIM_CONFIG.sprintStrideMult : 1.0; let shoeStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.shoeSideStrideMult)); let kneeStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.kneeSideStrideMult));
            let rawL_Shoe = Math.sin(legCycle) * strength * shoeStrideMult; let rawR_Shoe = Math.sin(legCycle + Math.PI) * strength * shoeStrideMult; let rawL_Knee = Math.sin(legCycle) * strength * kneeStrideMult; let rawR_Knee = Math.sin(legCycle + Math.PI) * strength * kneeStrideMult;
            let activeShoeStride = ANIM_CONFIG.shoeStrideX * sprintLegMult; let activeKneeStride = ANIM_CONFIG.kneeStrideX * sprintLegMult;
            let moveX_L_Shoe = rawL_Shoe * activeShoeStride * dirX; let moveY_L_Shoe = rawL_Shoe * activeShoeStride * dirY; let moveX_R_Shoe = rawR_Shoe * activeShoeStride * dirX; let moveY_R_Shoe = rawR_Shoe * activeShoeStride * dirY;
            let moveX_L_Knee = rawL_Knee * activeKneeStride * dirX; let moveY_L_Knee = rawL_Knee * activeKneeStride * dirY; let moveX_R_Knee = rawR_Knee * activeKneeStride * dirX; let moveY_R_Knee = rawR_Knee * activeKneeStride * dirY;
            moveX_L_Shoe = moveX_L_Shoe > 0 ? moveX_L_Shoe : moveX_L_Shoe * ANIM_CONFIG.shoeBackwardMult; moveX_R_Shoe = moveX_R_Shoe > 0 ? moveX_R_Shoe : moveX_R_Shoe * ANIM_CONFIG.shoeBackwardMult; moveX_L_Knee = moveX_L_Knee > 0 ? moveX_L_Knee : moveX_L_Knee * ANIM_CONFIG.kneeBackwardMult; moveX_R_Knee = moveX_R_Knee > 0 ? moveX_R_Knee : moveX_R_Knee * ANIM_CONFIG.kneeBackwardMult;
            let lFootX = ANIM_CONFIG.shoeOffsetX + moveX_L_Shoe; let lFootY = ANIM_CONFIG.shoeOffsetY - ANIM_CONFIG.shoeStanceY + moveY_L_Shoe; let rFootX = ANIM_CONFIG.shoeOffsetX + moveX_R_Shoe; let rFootY = ANIM_CONFIG.shoeOffsetY + ANIM_CONFIG.shoeStanceY + moveY_R_Shoe; let lKneeX = ANIM_CONFIG.kneeOffsetX + moveX_L_Knee; let lKneeY = ANIM_CONFIG.kneeOffsetY - ANIM_CONFIG.kneeStanceY + moveY_L_Knee; let rKneeX = ANIM_CONFIG.kneeOffsetX + moveX_R_Knee; let rKneeY = ANIM_CONFIG.kneeOffsetY + ANIM_CONFIG.kneeStanceY + moveY_R_Knee;
            if (assets.images.player_shoe) { let sImg = assets.images.player_shoe; let sW = sImg.width * scaleFactor; let sH = sImg.height * scaleFactor; ctx.save(); ctx.translate(lFootX + baseOffsetX, lFootY + baseOffsetY); ctx.rotate(-ANIM_CONFIG.shoeRotation * (Math.PI / 180)); ctx.drawImage(sImg, -sW/2, -sH/2, sW, sH); ctx.restore(); ctx.save(); ctx.translate(rFootX + baseOffsetX, rFootY + baseOffsetY); ctx.rotate(ANIM_CONFIG.shoeRotation * (Math.PI / 180)); ctx.drawImage(sImg, -sW/2, -sH/2, sW, sH); ctx.restore(); }
            if (assets.images.player_knee) { let kImg = assets.images.player_knee; let kW = kImg.width * scaleFactor; let kH = kImg.height * scaleFactor; ctx.save(); ctx.translate(lKneeX + baseOffsetX, lKneeY + baseOffsetY); ctx.rotate(-ANIM_CONFIG.kneeRotation * (Math.PI / 180)); ctx.drawImage(kImg, -kW/2, -kH/2, kW, kH); ctx.restore(); ctx.save(); ctx.translate(rKneeX + baseOffsetX, rKneeY + baseOffsetY); ctx.rotate(ANIM_CONFIG.kneeRotation * (Math.PI / 180)); ctx.drawImage(kImg, -kW/2, -kH/2, kW, kH); ctx.restore(); }
            ctx.restore();
        }

        let activeWpn = p.weapon === 'tactical' ? 'rifle' : p.weapon;

        let dynamicWpnOffsetX = 0; if (isSprintingState) { let wpnStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.armSideStrideMult)); let rawWpn = Math.cos((cycle * ANIM_CONFIG.armSwingFreq) + ANIM_CONFIG.wpnPhaseOffset) * strength * wpnStrideMult; dynamicWpnOffsetX = rawWpn * ANIM_CONFIG.wpnStrideX * dirX; }
        ctx.save(); ctx.rotate(baseAng); ctx.scale(1, sideMult); ctx.translate(currentWpnOffsetX + dynamicWpnOffsetX, currentWpnOffsetY);

        const pistolOffsetX = 10;
        const pistolOffsetY = 24;

        if (!p.shieldEquipped) {
            if (activeWpn === 'rifle' && assets.images.weapon_riffle) { 
                const wpnImg = assets.images.weapon_riffle; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; ctx.drawImage(wpnImg, -4, -(drawWpnH / 2) + 17, drawWpnW, drawWpnH); 
            }
            else if (activeWpn === 'sniper' && assets.images.weapon_sniper) { 
                const wpnImg = assets.images.weapon_sniper; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; ctx.drawImage(wpnImg, -8, -(drawWpnH / 2) + 17, drawWpnW, drawWpnH); 
            }
            else if (activeWpn === 'shotgun' && assets.images.weapon_shotgun) {
                const wpnImg = assets.images.weapon_shotgun; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor;
                ctx.drawImage(wpnImg, -4, -(drawWpnH / 2) + 17, drawWpnW, drawWpnH);
            }
            else if (activeWpn === 'grapple' && assets.images.gadget_grappler) { 
                const wpnImg = assets.images.gadget_grappler; const drawWpnW = Math.round(wpnImg.width * scaleFactor); const drawWpnH = Math.round(wpnImg.height * scaleFactor); ctx.drawImage(wpnImg, -4, Math.round(-(drawWpnH / 2) + 17), drawWpnW, drawWpnH); 
            }
            else if (activeWpn === 'pistol' && assets.images.weapon_pistol) { 
                const wpnImg = assets.images.weapon_pistol; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; 
                ctx.drawImage(wpnImg, pistolOffsetX, -(drawWpnH / 2) + pistolOffsetY, drawWpnW, drawWpnH); 
            }
            else if (activeWpn === 'pistol') { ctx.fillStyle = "#e67e22"; ctx.fillRect(10, -4, 15, 8); ctx.fillStyle = "#2c3e50"; ctx.fillRect(25, -2, 6, 4); } 
            else if (activeWpn === 'sniper') { ctx.fillStyle = "#2c3e50"; ctx.fillRect(10, -4, 45, 8); ctx.fillStyle = "#7f8c8d"; ctx.fillRect(20, -6, 12, 12); } 
            else if (activeWpn === 'hands') { 
                ctx.fillStyle = "#e67e22"; 
                ctx.beginPath(); ctx.arc(10, -7, 4, 0, Math.PI * 2); ctx.fill(); 
                ctx.beginPath(); ctx.arc(10, 7, 4, 0, Math.PI * 2); ctx.fill(); 
            } 
            
            if (p.isScoping && activeWpn === 'sniper') { 
                ctx.strokeStyle = "rgba(231, 76, 60, 0.4)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(50, 0); ctx.lineTo(800, 0); ctx.stroke(); 
            }
        } else if (p.shieldEquipped && !p.isSneaking) {
            if (activeWpn === 'pistol' && assets.images.weapon_pistol) { 
                const wpnImg = assets.images.weapon_pistol; const drawWpnW = wpnImg.width * scaleFactor; const drawWpnH = wpnImg.height * scaleFactor; 
                ctx.drawImage(wpnImg, pistolOffsetX, -(drawWpnH / 2) + pistolOffsetY, drawWpnW, drawWpnH); 
            } else if (activeWpn === 'pistol') { ctx.fillStyle = "#e67e22"; ctx.fillRect(10, -4, 15, 8); ctx.fillStyle = "#2c3e50"; ctx.fillRect(25, -2, 6, 4); } 
            else if (activeWpn === 'hands') { 
                ctx.fillStyle = "#e67e22"; 
                ctx.beginPath(); ctx.arc(10, -7, 4, 0, Math.PI * 2); ctx.fill(); 
                ctx.beginPath(); ctx.arc(10, 7, 4, 0, Math.PI * 2); ctx.fill(); 
            } 
        }
        ctx.restore();

        ctx.save(); ctx.rotate(baseAng);
        if (isSprintingState && !isPunching && assets.images.player_arm) {
            let armImg = assets.images.player_arm; let aW = armImg.width * scaleFactor * ANIM_CONFIG.armScale; let aH = armImg.height * scaleFactor * ANIM_CONFIG.armScale;
            let armStrideMult = 1.0 - (sidePenalty * (1.0 - ANIM_CONFIG.armSideStrideMult)); let rawArm = Math.cos((cycle * ANIM_CONFIG.armSwingFreq) + ANIM_CONFIG.armPhaseOffset) * strength * armStrideMult; let moveX_Arm = rawArm * ANIM_CONFIG.armStrideX * dirX; let moveY_Arm = rawArm * ANIM_CONFIG.armStrideX * dirY; moveX_Arm = moveX_Arm > 0 ? moveX_Arm : moveX_Arm * ANIM_CONFIG.armBackwardMult;
            let armY = (ANIM_CONFIG.armStanceY * sideMult) + moveY_Arm; ctx.translate(ANIM_CONFIG.armOffsetX + moveX_Arm + baseOffsetX, armY + baseOffsetY); ctx.rotate(ANIM_CONFIG.armRotation * (Math.PI / 180));
            if (ANIM_CONFIG.armFlipY) { ctx.scale(1, -sideMult); } else if (sideMult === -1) { ctx.scale(1, -1); }
            ctx.drawImage(armImg, -aW / 2, -aH / 2, aW, aH);
        }
        ctx.restore();

        if (p.weapon === 'tactical') {
            ctx.save(); ctx.rotate(baseAng);
            const GREN_FWD = 26;
            const GREN_SIDE = 20; 
            ctx.translate(GREN_FWD, GREN_SIDE * -sideMult);
            
            if (assets && assets.loaded === assets.total && assets.images.item_grenade) {
                const gImg = assets.images.item_grenade;
                const gW = gImg.width * scaleFactor * 0.7;
                const gH = gImg.height * scaleFactor * 0.7;
                ctx.drawImage(gImg, -gW/2, -gH/2, gW, gH);
            }
            ctx.restore();
        }

        if (isPunching) {
            const pImg = assets.images.player_punch;
            const drawPunchW = pImg.width * scaleFactor;
            const drawPunchH = pImg.height * scaleFactor;
            ctx.save();
            ctx.rotate(p.angle);
            ctx.scale(1, sideMult);
            ctx.drawImage(pImg, -(drawPunchW / 2) + baseOffsetX, -(drawPunchH / 2) + baseOffsetY, drawPunchW, drawPunchH);
            ctx.restore();
        } else {
            ctx.save(); ctx.rotate(baseAng);
            if (baseImg) {
                let tScale = 1.0; let tOffsetX = 0; let tOffsetY = 0;
                if (isSprintingState) { if (isSprintingSprite) { tScale = ANIM_CONFIG.sprintTorsoScaleMult; tOffsetX = ANIM_CONFIG.sprintTorsoOffsetX; tOffsetY = ANIM_CONFIG.sprintTorsoOffsetY; baseImg = assets.images.player_sprint; } else { tScale = ANIM_CONFIG.sprintBaseTorsoScaleMult; tOffsetX = ANIM_CONFIG.sprintBaseTorsoOffsetX; tOffsetY = ANIM_CONFIG.sprintBaseTorsoOffsetY; } }
                let drawBaseW = baseImg.width * scaleFactor * tScale; let drawBaseH = baseImg.height * scaleFactor * tScale;
                ctx.save(); if (isSprintingSprite) { ctx.scale(1, sprintFlipY); } ctx.drawImage(baseImg, -(drawBaseW / 2) + baseOffsetX + tOffsetX, -(drawBaseH / 2) + baseOffsetY + tOffsetY, drawBaseW, drawBaseH); ctx.restore();
                if (isSprintingState && assets.images.player_sprint_backpack) { let bpImg = assets.images.player_sprint_backpack; let bpW = bpImg.width * scaleFactor * ANIM_CONFIG.backpackScale; let bpH = bpImg.height * scaleFactor * ANIM_CONFIG.backpackScale; ctx.save(); ctx.translate(ANIM_CONFIG.backpackOffsetX, ANIM_CONFIG.backpackOffsetY); ctx.rotate(ANIM_CONFIG.backpackRotation * (Math.PI / 180)); ctx.drawImage(bpImg, -bpW / 2, -bpH / 2, bpW, bpH); ctx.restore(); }
            }
            ctx.restore();
        }

        if (onBeforeHead) onBeforeHead(ctx, scale);

        ctx.save(); ctx.rotate(baseAng);
        if (assets.images.player_head) { let headImg = assets.images.player_head; let drawHeadW = headImg.width * scaleFactor; let drawHeadH = headImg.height * scaleFactor; ctx.drawImage(headImg, -(drawHeadW / 2) + currentHeadOffsetX, -(drawHeadH / 2) + currentHeadOffsetY, drawHeadW, drawHeadH); }
        ctx.restore();

    } else {
        ctx.rotate(p.angle); let eColor = "#e74c3c"; let eDark = "#c0392b"; if (p.team === 'blue') { eColor = "#3498db"; eDark = "#2980b9"; } else if (p.team === 'red') { eColor = "#e74c3c"; eDark = "#c0392b"; } let isTeammate = (myTeam !== 'none' && myTeam === p.team);
        ctx.fillStyle = eColor; ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.fill(); ctx.closePath(); if (isTeammate) { ctx.strokeStyle = "#2ecc71"; ctx.lineWidth = 4; ctx.stroke(); } ctx.fillStyle = eDark; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.closePath();
    }
    ctx.restore(); 

    if (!p.shieldBroken && (p.shieldDeployed || p.shieldEquipped)) {
        const sLen = p.shieldLength || (p.shieldDeployed ? 80 : 40); 
        const perp = p.shieldAngle + Math.PI / 2;
        const x1 = p.shieldX + Math.cos(perp) * (sLen / 2); const y1 = p.shieldY + Math.sin(perp) * (sLen / 2); 
        const x2 = p.shieldX - Math.cos(perp) * (sLen / 2); const y2 = p.shieldY - Math.sin(perp) * (sLen / 2);

        if (assets && assets.loaded === assets.total) {
            let img = p.shieldDeployed ? assets.images.gadget_shield_deployed : assets.images.gadget_shield;
            if (img) {
                const isFront = sLen === 80 || p.shieldDeployed;
                
                const SCALE_FRONT = 2.5; 
                const OFFSET_X_FRONT = 5; 
                const OFFSET_Y_FRONT = 0; 

                const SCALE_SIDE = 2; 
                const OFFSET_X_SIDE = 10; 
                const OFFSET_Y_SIDE = 5; 
                
                const activeScale = isFront ? SCALE_FRONT : SCALE_SIDE;
                const drawW = img.width * activeScale;
                const drawH = img.height * activeScale;

                ctx.save();
                ctx.translate(p.shieldX, p.shieldY);
                ctx.rotate(p.shieldAngle);
                ctx.globalAlpha = p.shieldDeployed ? 1.0 : 0.8;
                ctx.drawImage(img, -drawW/2 + (isFront ? OFFSET_X_FRONT : OFFSET_X_SIDE), -drawH/2 + (isFront ? OFFSET_Y_FRONT : OFFSET_Y_SIDE), drawW, drawH);
                ctx.restore();
            }
        } else {
            ctx.strokeStyle = p.shieldDeployed ? "rgba(149, 165, 166, 0.95)" : "rgba(52, 152, 219, 0.8)"; 
            ctx.lineWidth = p.shieldThickness || 8; 
            ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
    }
    
    if (p.hp < 100) { ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; ctx.fillRect(p.x - 20, p.y - 40, 40, 6); ctx.fillStyle = "#e74c3c"; ctx.fillRect(p.x - 20, p.y - 40, 40 * (p.hp / 100), 6); }
}