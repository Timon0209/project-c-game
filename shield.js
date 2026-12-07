// shield.js
import { assets } from './assets.js';

export const shield = {
    hp: 200,
    maxHp: 200,
    isEquipped: false,
    isDeployed: false, 
    isToggling: false,
    toggleStartTime: 0,
    toggleDuration: 1500, 
    targetState: 'equip', 
    isBroken: false,
    brokenStartTime: 0,
    BROKEN_DURATION: 5000,
    centerX: -1000,
    centerY: -1000,
    angle: 0,
    thickness: 8,
    length: 80,
    isLow: true,   // Zwingend nötig für den Sprung
    elevation: 1   // Zwingend nötig für den Sprung
};

export function getShieldSegment() {
    const perp = shield.angle + Math.PI / 2;
    const x1 = shield.centerX + Math.cos(perp) * (shield.length / 2);
    const y1 = shield.centerY + Math.sin(perp) * (shield.length / 2);
    const x2 = shield.centerX - Math.cos(perp) * (shield.length / 2);
    const y2 = shield.centerY - Math.sin(perp) * (shield.length / 2);
    return { x1, y1, x2, y2 };
}

export function drawShield(ctx) {
    if (!shield.isEquipped && !shield.isToggling && !shield.isDeployed) return;
    if (shield.isBroken) return;
    
    let alpha = 0.8;
    if (shield.isToggling) {
        const progress = Math.min((Date.now() - shield.toggleStartTime) / (shield.toggleDuration || 1500), 1);
        if (shield.targetState === 'stow' || shield.targetState === 'deploy_ground') {
            alpha = 0.8 * (1 - progress);
        } else {
            alpha = 0.8 * progress;
        }
    }
    
    if (shield.isDeployed) alpha = 1.0;

    if (assets && assets.loaded === assets.total) {
        let img = shield.isDeployed ? assets.images.gadget_shield_deployed : assets.images.gadget_shield;
        if (img) {
            const isFront = shield.length === 80 || shield.isDeployed;
            
            // DEINE EINGESTELLTEN OFFSETS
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
            ctx.translate(shield.centerX, shield.centerY);
            ctx.rotate(shield.angle);
            ctx.globalAlpha = alpha;
            ctx.drawImage(img, -drawW/2 + (isFront ? OFFSET_X_FRONT : OFFSET_X_SIDE), -drawH/2 + (isFront ? OFFSET_Y_FRONT : OFFSET_Y_SIDE), drawW, drawH);
            ctx.restore();
            return; 
        }
    }

    const seg = getShieldSegment();
    ctx.strokeStyle = shield.isDeployed ? `rgba(149, 165, 166, ${alpha})` : `rgba(26, 188, 156, ${alpha})`;
    ctx.lineWidth = shield.thickness;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
}