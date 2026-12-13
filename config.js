// config.js
export const GAME_CONFIG = { 
    WORLD_WIDTH: 3000, 
    WORLD_HEIGHT: 2000, 
    COVER_SAFE_DISTANCE: 100, 
    BLAST_RADIUS: 150, 
    SMOKE_RADIUS: 150, 
    MELEE_DAMAGE: 50,
    MELEE_RANGE: 68,
    MELEE_COOLDOWN: 450,
    MELEE_ARC: Math.PI / 5,
    HEADSHOT_MULTIPLIER: 1.5,
    MAX_TOTAL_GRENADES: 3
}; 

export const GRENADES = {
    'explosive': { fuseTime: 130, damage: 120, bounce: 0.6, throwSpeed: 20 },
    'smoke': { fuseTime: 250, damage: 0, bounce: 0.4, throwSpeed: 20 },
    'flashbang': { fuseTime: 80, damage: 0, bounce: 0.8, throwSpeed: 25 } 
};

// VERBESSERUNG: Messer restlos aus den Waffen entfernt
export const WEAPONS = { 
    'rifle': { 
        damage: 15, speed: 70, fireRate: 120, reloadTime: 1800, 
        maxAmmo: 30, semiAuto: false, spread: 0.1, penetration: 60,
        falloffStart: 600, falloffEnd: 1500, minDamageMult: 0.6  
    }, 
    'pistol': { 
        damage: 15, speed: 60, fireRate: 20, reloadTime: 1000, 
        maxAmmo: 15, semiAuto: true, spread: 0.04, penetration: 18,
        falloffStart: 250, falloffEnd: 800, minDamageMult: 0.35 
    }, 
    'sniper': { 
        damage: 85, speed: 120, fireRate: 1500, reloadTime: 2500, 
        maxAmmo: 5, semiAuto: true, spread: 0.01, penetration: 150,
        falloffStart: 2500, falloffEnd: 3000, minDamageMult: 1.0 
    },
    'shotgun': {
        damage: 13, pellets: 8, speed: 65, fireRate: 850,
        reloadTime: 420, shellReload: true,
        maxAmmo: 6, semiAuto: true, spread: 0.24, penetration: 10,
        falloffStart: 180, falloffEnd: 480, minDamageMult: 0.25, maxRange: 650
    } 
};

export const ANIM_CONFIG = { 
    walkSpeed: 0.07, blendSpeed: 0.07, shoeStrideX: 20, shoeStanceY: 15, 
    shoeOffsetX: 12, shoeOffsetY: 0, shoeRotation: 0, shoeBackwardMult: 0.50, 
    shoeSideStrideMult: 0.8, kneeStrideX: 12, kneeStanceY: 15, kneeOffsetX: 12, 
    kneeOffsetY: 0, kneeRotation: 15, kneeBackwardMult: 0.1, kneeSideStrideMult: 0.4, 
    sprintSpeedMult: 0.6, sprintStrideMult: 1.8, sprintFrameThreshold: 0.75, 
    sprintHeadOffsetX: 22, sprintHeadOffsetY: 0, sprintWpnOffsetX: 5, sprintWpnOffsetY: 0, 
    sprintTorsoOffsetX: 20, sprintTorsoOffsetY: 0, sprintTorsoScaleMult: 1.0, 
    sprintBaseTorsoOffsetX: 12, sprintBaseTorsoOffsetY: 0, sprintBaseTorsoScaleMult: 1.0, 
    wpnStrideX: 3, wpnPhaseOffset: -Math.PI / 2, armStrideX: 20, armStanceY: -23, 
    armOffsetX: 22, armOffsetY: 0, armRotation: 0, armScale: 1.0, armBackwardMult: 0.5, 
    armSideStrideMult: 0.8, armFlipY: false, armSwingFreq: 1.0, armPhaseOffset: Math.PI / 2, 
    backpackOffsetX: -10, backpackOffsetY: 0, backpackRotation: 0, backpackScale: 1.0 
};