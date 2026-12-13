import { shield } from './shield.js';
import { GAME_CONFIG } from './config.js';
import { triggerShake } from './camera.js';
import { playSound } from './audioEngine.js';
import { hitmarkers } from './projectiles.js';

export const slashes = [];
export const PUNCH_DURATION = 22;
let lastMeleeTime = 0;

export function addForeignSlash(data) {
    slashes.push({
        x: data.x, y: data.y, angle: data.angle,
        life: 10, maxLife: 10, hit: !!data.hit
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
    player.punchTimer = PUNCH_DURATION;

    const hitX = player.x;
    const hitY = player.y;
    const arc = GAME_CONFIG.MELEE_ARC || (Math.PI / 5);
    let didHit = false;

    for (const id in serverPlayers) {
        if (id === myId) continue;
        const p = serverPlayers[id];
        if (!p || p.isDead) continue;
        if (myTeam !== 'none' && myTeam === p.team) continue;

        const targetRadius = p.radius || 25;
        const dist = Math.hypot(p.x - hitX, p.y - hitY);
        if (dist > GAME_CONFIG.MELEE_RANGE + targetRadius) continue;

        const angleToEnemy = Math.atan2(p.y - hitY, p.x - hitX);
        let angleDiff = Math.abs(angleToEnemy - player.angle);
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        if (Math.abs(angleDiff) <= arc) {
            onHitPlayer(id, GAME_CONFIG.MELEE_DAMAGE);
            didHit = true;
        }
    }

    slashes.push({ x: hitX, y: hitY, angle: player.angle, life: 10, maxLife: 10, hit: didHit });

    if (didHit) {
        triggerShake(12);
        hitmarkers.push({ life: 20, maxLife: 20, type: 'flesh' });
        playSound('door_kick', hitX, hitY, { volume: 0.65, pitch: 1.25, pitchRandomness: 0.08 });
        playSound('hitmarker', null, null, { volume: 0.85, pitch: 0.85, isUI: true });
    } else {
        triggerShake(3);
        playSound('jump', hitX, hitY, { volume: 0.35, pitch: 1.5, pitchRandomness: 0.1 });
    }

    return { x: hitX, y: hitY, angle: player.angle, senderId: myId, hit: didHit };
}

export function updateMelee() {
    for (let i = slashes.length - 1; i >= 0; i--) {
        slashes[i].life--;
        if (slashes[i].life <= 0) slashes.splice(i, 1);
    }
}

export function drawMelee(ctx) {
    for (const s of slashes) {
        const progress = 1 - (s.life / s.maxLife);
        const alpha = s.life / s.maxLife;
        const reach = 26 + progress * (GAME_CONFIG.MELEE_RANGE - 26);

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.strokeStyle = s.hit
            ? `rgba(255, 220, 180, ${alpha * 0.9})`
            : `rgba(255, 255, 255, ${alpha * 0.45})`;
        ctx.lineWidth = s.hit ? 3.5 : 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, reach, -0.28, 0.28);
        ctx.stroke();
        ctx.restore();
    }
}
