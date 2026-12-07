// input.js
export const keys = {};
export const mouse = { x: 0, y: 0, leftDown: false, rightDown: false };

let virtualX = 0;
let virtualY = 0;

export function adjustVirtualMouse(dx, dy) {
    virtualX += dx;
    virtualY += dy;
    mouse.x = virtualX;
    mouse.y = virtualY;
}

export const keyMap = {
    'up': ['w', 'arrowup'],
    'down': ['s', 'arrowdown'],
    'left': ['a', 'arrowleft'],
    'right': ['d', 'arrowright'],
    'sprint': ['control'],         
    'dash': [' '],                
    'sneak': ['shift'],            
    'reload': ['r'],
    'interact': ['e'],       
    'swap_shoulder': ['f'], 
    
    // NEU: Globale Melee-Attacke auf 'C'
    'melee_attack': ['c'],

    // --- NEUE WAFFEN-SLOTS ---
    'slot1': ['1'],          // Primary (Rifle, Sniper)
    'slot2': ['2'],          // Secondary (Pistol)
    'slot3': ['3', 'v'],     // VERBESSERUNG: Slot 3 ist jetzt "Hands" (Free-Hand)
    'tactical': ['g', '4'],  
    'system': ['q', '5']     
};

export function setupInput(canvas) {
    virtualX = canvas.width / 2;
    virtualY = canvas.height / 2;
    mouse.x = virtualX;
    mouse.y = virtualY;

    window.addEventListener('keydown', e => {
        if (e.key === 'Tab') e.preventDefault(); 
        if (e.key === 'F5') e.preventDefault();
        if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            e.preventDefault();
        }

        if (e.ctrlKey) {
            const k = e.key.toLowerCase();
            const blockedKeys = ['w', 'r', 't', 'n', 'f', 'g', 'd', 's', 'p', 'h', 'j', 'a', 'c'];
            if (blockedKeys.includes(k)) e.preventDefault();
        }

        if (document.activeElement.tagName === 'INPUT') return;
        let k = e.key.toLowerCase();
        if (k === ' ') k = 'space';
        keys[k] = true;
        
        if (e.key === ' ') e.preventDefault(); 
    });

    window.addEventListener('keyup', e => {
        if (e.key === 'Tab') e.preventDefault();
        if (document.activeElement.tagName === 'INPUT') return;
        
        let k = e.key.toLowerCase();
        if (k === ' ') k = 'space';
        keys[k] = false;
    });
    
    canvas.addEventListener('mousedown', e => {
        if (document.pointerLockElement !== canvas) {
            canvas.requestPointerLock().catch(err => console.log("Pointer Lock noch nicht bereit."));
        }

        if (e.button === 1 || e.button === 3 || e.button === 4) e.preventDefault();
        keys['mouse' + e.button] = true;
        if (e.button === 0) mouse.leftDown = true;
        if (e.button === 2) mouse.rightDown = true;
    });

    window.addEventListener('mouseup', e => {
        if (e.button === 1 || e.button === 3 || e.button === 4) e.preventDefault();
        keys['mouse' + e.button] = false;
        if (e.button === 0) mouse.leftDown = false;
        if (e.button === 2) mouse.rightDown = false;
    });
    
    canvas.addEventListener('mousemove', e => {
        if (document.pointerLockElement === canvas) {
            virtualX += e.movementX;
            virtualY += e.movementY;
            
            virtualX = Math.max(0, Math.min(canvas.width, virtualX));
            virtualY = Math.max(0, Math.min(canvas.height, virtualY));
            
            mouse.x = virtualX;
            mouse.y = virtualY;
        } else {
            const rect = canvas.getBoundingClientRect();
            mouse.x = e.clientX - rect.left;
            mouse.y = e.clientY - rect.top;
            virtualX = mouse.x;
            virtualY = mouse.y;
        }
    });
    
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('beforeunload', (e) => {
        const chatInput = document.getElementById('chatInput');
        if (document.activeElement !== chatInput) {
            e.preventDefault();
            e.returnValue = ''; 
        }
    });
}

export function isActionPressed(action) {
    if (!keyMap[action]) return false;
    for (const key of keyMap[action]) {
        if (keys[key]) return true;
        if (key === ' ' && keys['space']) return true;
    }
    return false;
}

export function clearKeys() {
    for (const key in keys) keys[key] = false;
    mouse.leftDown = false;
    mouse.rightDown = false;
}