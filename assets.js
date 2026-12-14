// assets.js
const imageFiles = {
    player_base: 'assets/img/player_base.png',
    player_punch: 'assets/img/player_punch.png',
    player_head: 'assets/img/player_head.png',
    player_sneak: 'assets/img/player_sneak.png',
    player_jump: 'assets/img/player_jump.png',
    player_sprint: 'assets/img/player_sprint.png', 
    player_arm: 'assets/img/player_arm.png',       
    player_sprint_backpack: 'assets/img/player_sprint_backpack.png',
    player_knee: 'assets/img/player_knee.png', 
    player_shoe: 'assets/img/player_shoe.png', 
    weapon_riffle: 'assets/img/weapon_riffle.png',
    weapon_sniper: 'assets/img/weapon_sniper.png', 
    weapon_pistol: 'assets/img/weapon_pistol.png',
    item_grenade: 'assets/img/item_grenade.png',      
    grenade_explosion: 'assets/img/grenade_explosion.png',
    item_smoke: 'assets/img/item_smoke.png',
    gadget_grappler: 'assets/img/gadget_grappler.png',
    grappling_hook_closed: 'assets/img/grappling_hook_closed.png',
    grappling_hook_open: 'assets/img/grappling_hook_open.png',
    zipline_base: 'assets/img/ZipLine_Base.png',
    zipline_head: 'assets/img/ZipLine_Head.png',
    
    tile_boden_base: 'assets/img/tile_boden_base.png',
    tile_boden_base2: 'assets/img/tile_boden_base2.png',
    tile_boden_base3: 'assets/img/tile_boden_base3.png',
    tile_boden_mid1: 'assets/img/tile_boden_mid1.png',
    tile_boden_mid2: 'assets/img/tile_boden_mid2.png',
    tile_boden_mid3: 'assets/img/tile_boden_mid3.png',

    boden_detail1: 'assets/img/Boden_Detail1.png',
    boden_detail2: 'assets/img/Boden_Detail2.png',
    boden_detail3: 'assets/img/Boden_Detail3.png',
    boden_detail4: 'assets/img/Boden_Detail4.png',
    boden_detail5: 'assets/img/Boden_Detail5.png',
    boden_detail6: 'assets/img/Boden_Detail6.png',

    // Monofarbige Wasser-Basis + gleitende Wellen-Effekte
    wasser_base: 'assets/img/Wasser_Base.png',
    wasser_edge: 'assets/img/Wasser_Edge.png',
    wasser_effekt1: 'assets/img/Wasser_Effekt1.png',
    wasser_effekt2: 'assets/img/Wasser_Effekt2.png',
    wasser_effekt3: 'assets/img/Wasser_Effekt3.png',

    bars: 'assets/img/Bars.png',
    bars_wall: 'assets/img/bars_wall.png',
    wall_side: 'assets/img/wall_side.png',
    wall_side1: 'assets/img/wall_side.png',
    wall_side2: 'assets/img/wall_side2.png',
    wall_side3: 'assets/img/wall_side3.png',
    wall_side4: 'assets/img/wall_side4.png',
    low_wall_side: 'assets/img/low_wall_side.png',
    low_wall_side1: 'assets/img/low_wall_side1.png',
    low_wall_top: 'assets/img/low_wall_top.png',
    door: 'assets/img/Door.png',
    kabel1: 'assets/img/Kabel1.png',
    kabel2: 'assets/img/Kabel2.png',
    gitter1: 'assets/img/Gitter1.png',
    gitter2: 'assets/img/Gitter2.png',
    balken1: 'assets/img/Balken1.png',
    balken2: 'assets/img/Balken2.png',
    ventilator: 'assets/img/Vent.png',

    c4: 'assets/img/C4.png',
    blood1: 'assets/img/Blood1.png',
    blood2: 'assets/img/Blood2.png',
    blood3: 'assets/img/Blood3.png',

    grenade_smoke: 'assets/img/grenade_smoke.png',
    gadget_shield: 'assets/img/gadget_shield.png',
    gadget_shield_deployed: 'assets/img/gadget_shield_deployed.png',
    muzzle_flash: 'assets/img/muzzle_flash.png',
    weapon_shotgun: 'assets/img/weapon_shotgun.png',
    muzzle_flash_shotgun: 'assets/img/muzzle_flash_shotgun.png'
};

export const assets = { images: {}, loaded: 0, total: Object.keys(imageFiles).length };

export function loadAssets() {
    for (let key in imageFiles) {
        const img = new Image();
        img.onload = () => { assets.loaded++; };
        img.onerror = () => {
            console.error(`[ASSETS] Konnte Bild nicht laden: ${imageFiles[key]}`);
            assets.images[key] = null;
            assets.loaded++;
        };
        img.src = imageFiles[key];
        assets.images[key] = img;
    }
}