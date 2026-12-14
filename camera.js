import { mouse, adjustVirtualMouse, isActionPressed } from './input.js';
import { WEAPONS } from './config.js';

export let camera = { x: 0, y: 0, shakeIntensity: 0, perspectiveMult: 1 };

let currentPanX = 0;
let currentPanY = 0;
let currentSneak = 0;

const JUMP_HEIGHT_RATIO = 0.2;
const SNEAK_HEIGHT_RATIO = 0.05;

export function triggerShake(intensity) { 
    camera.shakeIntensity = intensity; 
}

export function updateCamera(canvas, player) {
    let targetPanX = 0;
    let targetPanY = 0;

    const worldMouseX = mouse.x + camera.x;
    const worldMouseY = mouse.y + camera.y;

    if (player.isScoping && WEAPONS[player.weapon]) {
        let panFactor = 0;
        let maxPan = 0;
        
        // DEUTLICH AGGRESSIVERER "ZOOM" (Weiteres Ausfahren)
        if (player.weapon === 'sniper') { panFactor = 0.50; maxPan = 550; }     // 50% zum Ziel, bis zu 550px
        else if (player.weapon === 'rifle') { panFactor = 0.25; maxPan = 250; } // 25% zum Ziel
        else if (player.weapon === 'pistol') { panFactor = 0.05; maxPan = 100; }

        targetPanX = (worldMouseX - player.x) * panFactor;
        targetPanY = (worldMouseY - player.y) * panFactor;

        const panDist = Math.hypot(targetPanX, targetPanY);
        if (panDist > maxPan) {
            targetPanX = (targetPanX / panDist) * maxPan;
            targetPanY = (targetPanY / panDist) * maxPan;
        }
    }

    const oldPanX = currentPanX;
    const oldPanY = currentPanY;

    // DEUTLICH SCHNELLERER ÜBERGANG: 0.3 statt 0.1 (Reagiert jetzt extrem knackig!)
    currentPanX += (targetPanX - currentPanX) * 0.3;
    currentPanY += (targetPanY - currentPanY) * 0.3;

    const diffX = currentPanX - oldPanX;
    const diffY = currentPanY - oldPanY;

    if (Math.abs(diffX) > 0.01 || Math.abs(diffY) > 0.01) {
        adjustVirtualMouse(-diffX, -diffY);
    }

    camera.x = (player.x - canvas.width / 2) + currentPanX;
    camera.y = (player.y - canvas.height / 2) + currentPanY;

    if (camera.shakeIntensity > 0) {
        camera.x += (Math.random() - 0.5) * camera.shakeIntensity;
        camera.y += (Math.random() - 0.5) * camera.shakeIntensity;
        camera.shakeIntensity *= 0.9;
        if (camera.shakeIntensity < 0.5) camera.shakeIntensity = 0;
    }

    const jumpFactor = Math.min(Math.max(player.z || 0, 0), 20) / 20;
    const targetSneak = (jumpFactor === 0 && (isActionPressed('sneak') || player.isSliding)) ? 1 : 0;
    currentSneak += (targetSneak - currentSneak) * 0.12;
    camera.perspectiveMult = 1 / (1 + jumpFactor * JUMP_HEIGHT_RATIO - currentSneak * SNEAK_HEIGHT_RATIO);
}