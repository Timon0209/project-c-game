import { walls } from './walls.js';
import { circleRectCollision } from './utils.js';

export function checkCollisions(projectiles, enemies) {
    for (let pIndex = projectiles.length - 1; pIndex >= 0; pIndex--) {
        const p = projectiles[pIndex];
        let projectileDestroyed = false;

        // 1. WAND-KOLLISION PRÜFEN
        for (const w of walls) {
            if (circleRectCollision(p, w)) {
                projectiles.splice(pIndex, 1);
                projectileDestroyed = true;
                break; 
            }
        }

        if (projectileDestroyed) continue;

        // 2. GEGNER-KOLLISION PRÜFEN
        for (let eIndex = enemies.length - 1; eIndex >= 0; eIndex--) {
            const e = enemies[eIndex];
            
            const dx = p.x - e.x;
            const dy = p.y - e.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < p.radius + e.radius) {
                enemies.splice(eIndex, 1);
                projectiles.splice(pIndex, 1);
                break; 
            }
        }
    }
}