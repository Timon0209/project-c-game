// map.js
import { currentMapWidth, currentMapHeight, puddles, mapTheme, walls } from './walls.js';
import { assets } from './assets.js';
import { camera } from './camera.js'; 

// Der Hash-Algorithmus für konstanten Zufall
function getHash(x, y, max) {
    let h = Math.abs(Math.imul(x, 374761393) ^ Math.imul(y, 668265263));
    return h % max;
}

export function drawMap(ctx) {
    const sw = window.innerWidth;
    const sh = window.innerHeight;

    const midImages = [assets.images.tile_boden_mid1, assets.images.tile_boden_mid2, assets.images.tile_boden_mid3];
    const baseImages = [assets.images.tile_boden_base, assets.images.tile_boden_base2, assets.images.tile_boden_base3];

    // Array der Wasser-Tiles prüfen
    const waterImages = [
        assets.images.wasser_ecke_ol, assets.images.wasser_ecke_or, 
        assets.images.wasser_ecke_ul, assets.images.wasser_ecke_ur,
        assets.images.wasser_mid_o, assets.images.wasser_mid_u, 
        assets.images.wasser_side_l, assets.images.wasser_side_r, 
        assets.images.wasser_mid
    ];

    const allLoaded = assets && assets.loaded === assets.total && 
                      midImages.every(img => img) && baseImages.every(img => img) &&
                      waterImages.every(img => img);

    if (allLoaded) {
        const tileSize = midImages[0].width * 4; 

        const startCol = Math.floor(camera.x / tileSize);
        const endCol = startCol + Math.ceil(sw / tileSize) + 1;
        const startRow = Math.floor(camera.y / tileSize);
        const endRow = startRow + Math.ceil(sh / tileSize) + 1;

        // ========================================================
        // LAYER 1: MID-TILES 
        // ========================================================
        for (let c = startCol; c <= endCol; c++) {
            for (let r = startRow; r <= endRow; r++) {
                const drawX = c * tileSize;
                const drawY = r * tileSize;
                
                if (drawX >= -tileSize && drawX <= currentMapWidth && drawY >= -tileSize && drawY <= currentMapHeight) {
                    const variant = getHash(c, r, 3);
                    const rotationStep = getHash(c + 5000, r + 5000, 4);
                    const angle = rotationStep * (Math.PI / 2);

                    ctx.save();
                    ctx.translate(Math.round(drawX + tileSize / 2), Math.round(drawY + tileSize / 2));
                    ctx.rotate(angle);
                    ctx.drawImage(midImages[variant], -tileSize / 2, -tileSize / 2, tileSize, tileSize);
                    ctx.restore();
                }
            }
        }

        const visibleWalls = walls.filter(w => 
            w.x < camera.x + sw + tileSize && w.x + w.width > camera.x - tileSize &&
            w.y < camera.y + sh + tileSize && w.y + w.height > camera.y - tileSize
        );

        // ========================================================
        // LAYER 2: BASE-TILES (Wände-Untergrund)
        // ========================================================
        for (let w of visibleWalls) {
            const margin = tileSize / 2;
            const wStartX = w.x - margin;
            const wStartY = w.y - margin;
            const wEndX = w.x + w.width + margin;
            const wEndY = w.y + w.height + margin;

            const cols = Math.ceil((wEndX - wStartX) / tileSize);
            const rows = Math.ceil((wEndY - wStartY) / tileSize);

            for (let c = 0; c < cols; c++) {
                for (let r = 0; r < rows; r++) {
                    const drawX = wStartX + c * tileSize;
                    const drawY = wStartY + r * tileSize;

                    if (drawX + tileSize < camera.x || drawX > camera.x + sw || 
                        drawY + tileSize < camera.y || drawY > camera.y + sh) {
                        continue;
                    }

                    if (drawX >= -tileSize && drawX <= currentMapWidth && drawY >= -tileSize && drawY <= currentMapHeight) {
                        
                        const hX = Math.floor(drawX);
                        const hY = Math.floor(drawY);
                        
                        const variant = getHash(hX + 1000, hY + 1000, 3);
                        const rotationStep = getHash(hX + 2000, hY + 2000, 4);
                        const angle = rotationStep * (Math.PI / 2);

                        ctx.save();
                        ctx.translate(Math.round(drawX + tileSize / 2), Math.round(drawY + tileSize / 2));
                        ctx.rotate(angle);
                        ctx.drawImage(baseImages[variant], -tileSize / 2, -tileSize / 2, tileSize, tileSize);
                        ctx.restore();
                    }
                }
            }
        }

        // ========================================================
        // LAYER 3: WASSER (Überzeichnet Mid & Base-Tiles, absolut nahtlos!)
        // ========================================================
        const waterTileSize = 72; // Skaliert von 24px auf 72px (3x)
        
        for (let p of puddles) {
            // Camera Culling
            if (p.x + p.w < camera.x || p.x > camera.x + sw || p.y + p.h < camera.y || p.y > camera.y + sh) continue;

            const cols = Math.ceil(p.w / waterTileSize);
            const rows = Math.ceil(p.h / waterTileSize);

            for (let c = 0; c < cols; c++) {
                for (let r = 0; r < rows; r++) {
                    let drawX = p.x + c * waterTileSize;
                    let drawY = p.y + r * waterTileSize;
                    
                    // An den Rand "snappen" für perfekten Abschluss
                    if (c === cols - 1) drawX = p.x + p.w - waterTileSize;
                    if (r === rows - 1) drawY = p.y + p.h - waterTileSize;

                    // FIX GEGEN FRAGMENTE: Ganzzahlen erzwingen!
                    drawX = Math.floor(drawX);
                    drawY = Math.floor(drawY);

                    let imgToDraw = null;

                    // Ecken 
                    if (c === 0 && r === 0) imgToDraw = assets.images.wasser_ecke_ol;
                    else if (c === cols - 1 && r === 0) imgToDraw = assets.images.wasser_ecke_or;
                    else if (c === 0 && r === rows - 1) imgToDraw = assets.images.wasser_ecke_ul;
                    else if (c === cols - 1 && r === rows - 1) imgToDraw = assets.images.wasser_ecke_ur;
                    
                    // Ränder
                    else if (r === 0) imgToDraw = assets.images.wasser_mid_o;
                    else if (r === rows - 1) imgToDraw = assets.images.wasser_mid_u;
                    else if (c === 0) imgToDraw = assets.images.wasser_side_l;
                    else if (c === cols - 1) imgToDraw = assets.images.wasser_side_r;
                    
                    // Mitte
                    else imgToDraw = assets.images.wasser_mid;

                    if (imgToDraw) {
                        // FIX GEGEN FRAGMENTE: Die +1 beim Skalieren erzeugt einen winzigen Overlap, der Lücken schließt!
                        ctx.drawImage(imgToDraw, drawX, drawY, waterTileSize + 1, waterTileSize + 1);
                    }
                }
            }
        }

    } else {
        ctx.fillStyle = mapTheme.bg; 
        ctx.fillRect(camera.x, camera.y, sw, sh);
    }
}