// assets.js
export const assets = { images: {}, loaded: 0, total: 37 }; // Total auf 37 erhöht

const imageFiles = {
    player_base: 'assets/img/player_base.png',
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
    
    tile_boden_base: 'assets/img/tile_boden_base.png',
    tile_boden_base2: 'assets/img/tile_boden_base2.png',
    tile_boden_base3: 'assets/img/tile_boden_base3.png',
    tile_boden_mid1: 'assets/img/tile_boden_mid1.png',
    tile_boden_mid2: 'assets/img/tile_boden_mid2.png',
    tile_boden_mid3: 'assets/img/tile_boden_mid3.png',

    // NEU: Die 9 Wasser-Kacheln
    wasser_ecke_ol: 'assets/img/Wasser_Ecke_OL.png',
    wasser_ecke_or: 'assets/img/Wasser_Ecke_OR.png',
    wasser_ecke_ul: 'assets/img/Wasser_Ecke_UL.png',
    wasser_ecke_ur: 'assets/img/Wasser_Ecke_UR.png',
    wasser_mid_o: 'assets/img/Wasser_Mid_O.png',
    wasser_mid_u: 'assets/img/Wasser_Mid_U.png',
    wasser_side_l: 'assets/img/Wasser_Side_L.png',
    wasser_side_r: 'assets/img/Wasser_Side_R.png',
    wasser_mid: 'assets/img/Wasser_Mid.png',

    grenade_smoke: 'assets/img/grenade_smoke.png',
    gadget_shield: 'assets/img/gadget_shield.png',
    gadget_shield_deployed: 'assets/img/gadget_shield_deployed.png',
    muzzle_flash: 'assets/img/muzzle_flash.png'
};

export function loadAssets() {
    for (let key in imageFiles) {
        assets.images[key] = new Image();
        assets.images[key].src = imageFiles[key];
        assets.images[key].onload = () => { assets.loaded++; };
    }
}