import { shield } from './shield.js';
import { GAME_CONFIG } from './config.js';

export const slashes = [];
let lastMeleeTime = 0;

export function addForeignSlash(data) {
    slashes.push({
        x: data.x, y: data.y, angle: data.angle, life: 10, maxLife: 10
    });
}

export function resetMelee() {
    slashes.length = 0;
}

export function meleeAttack(player, serverPlayers, myId, onHitPlayer, myTeam) {
    if (shield.isEquipped || shield.isToggling) return null;

    const now = Date.now();
    if (now - lastMeleeTime < GAME_CONFIG.MELEE_COOLDOWN) return null;
    lastMeleeTime = now;

    const hitX = player.x;
    const hitY = player.y;

    slashes.push({ x: hitX, y: hitY, angle: player.angle, life: 10, maxLife: 10 });

    for (const id in serverPlayers) {
        if (id === myId) continue;
        const p = serverPlayers[id];
        if (p.isDead) continue;
        if (myTeam !== 'none' && myTeam === p.team) continue;

        const dist = Math.sqrt(Math.pow(hitX - p.x, 2) + Math.pow(hitY - p.y, 2));
        
        if (dist <= GAME_CONFIG.MELEE_RANGE + p.radius) {
            let angleToEnemy = Math.atan2(p.y - hitY, p.x - hitX);
            let angleDiff = Math.abs(angleToEnemy - player.angle);
            while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
            angleDiff = Math.abs(angleDiff);
            
            if (angleDiff <= Math.PI / 3) {
                onHitPlayer(id, GAME_CONFIG.MELEE_DAMAGE);
            }
        }
    }

    return { x: hitX, y: hitY, angle: player.angle };
}

export function updateMelee() {
    for (let i = slashes.length - 1; i >= 0; i--) {
        slashes[i].life--;
        if (slashes[i].life <= 0) slashes.splice(i, 1);
    }
}

export function drawMelee(ctx) {
    for (const s of slashes) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        
        const alpha = s.life / s.maxLife;
        
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.3})`; 
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`; 
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        ctx.moveTo(0, 0); 
        ctx.arc(0, 0, GAME_CONFIG.MELEE_RANGE, -Math.PI / 3, Math.PI / 3); 
        ctx.closePath(); 
        
        ctx.fill();
        ctx.stroke();
        
        ctx.restore();
    }
}