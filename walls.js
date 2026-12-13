// walls.js
import { MAPS } from './maps.js';
import { state } from './state.js'; 
import { assets } from './assets.js';
import { getVisionPolygon } from './vision.js';

const BARS_STRIP_THICKNESS = 12;
const C4_SCALE = 2;
const BARS_PARALLAX_DEPTH = 1;
const BARS_TILE_WORLD_LEN = 200;
const WALL_PARALLAX_DEPTH = 1;
const WALL_TILE_WORLD_LEN = 200;
const PARALLAX_MIN_SLICES = 8;
const PARALLAX_MAX_SLICES = 24;
const PARALLAX_SLICE_PX = 6;
const MAX_PARALLAX_TEX_SIZE = 256;
const PARALLAX_SHADE_START = 0.1;
const WALL_STRIP_TILES = 12;

let cachedBarEdges = null;
let cachedHighWalls = null;
let shadedBarsCanvas = null;
let shadedBarsSrc = null;
let shadedWallStrip = null;
let shadedWallKey = '';
let shadedWallTileCount = 1;

export const walls = [];
export const puddles = [];
export const elevations = []; 
export const spawns = { red: [], blue: [], ffa: [] };
export const interactables = [];
export const hackZones = []; 

export let currentMapWidth = 3000;
export let currentMapHeight = 2000;
export let mapTheme = { bg: "#2c3330", grid: "rgba(20, 25, 22, 0.6)" };

MAPS['dust'] = {
    width: 3800,
    height: 3800,
    backgroundColor: "#d1c7a3", 
    gridColor: "rgba(139, 115, 85, 0.2)",
    walls: [
        { x: 900, y: 3350, width: 1100, height: 50, isLow: false },
        { x: 100, y: 3700, width: 3450, height: 100, isLow: false },
        { x: 2175, y: 1800, width: 1050, height: 250, isLow: false },
        { x: 500, y: 1900, width: 900, height: 117, isLow: false },
        { x: 500, y: 1500, width: 900, height: 200, isLow: false },
        { x: 25, y: 1500, width: 197, height: 200, isLow: false },
        { x: 115, y: 1025, width: 650, height: 275, isLow: false },
        { x: 2600, y: 1150, width: 650, height: 415, isLow: false },
        { x: 3018, y: 0, width: 807, height: 648, isLow: false },
        { x: 1675, y: 623, width: 1099, height: 124, isLow: false },
        { x: 0, y: 0, width: 924, height: 100, isLow: false },
        { x: 1800, y: 1100, width: 653, height: 50, isLow: false },
        { x: 924, y: 0, width: 2094, height: 450, isLow: false },
        { x: 1000, y: 1025, width: 500, height: 50, isLow: false },
        { x: 1875, y: 1475, width: 325, height: 50, isLow: false },
        { x: 1500, y: 1475, width: 230, height: 50, isLow: false },
        { x: 1000, y: 623, width: 500, height: 239, isLow: false },
        { x: 100, y: 747, width: 650, height: 115, isLow: false },
        { x: 2225, y: 1475, width: 62, height: 325, isLow: false }, 
        { x: 1475, y: 2300, width: 908, height: 1050, isLow: false }, 
        { x: -82, y: 2161, width: 182, height: 1639, isLow: false },  
        { x: 2200, y: 2337, width: 800, height: 824, isLow: false },  
        { x: 3000, y: 2400, width: 85, height: 600, isLow: false },   
        { x: 3550, y: 1967, width: 250, height: 1833, isLow: false }, 
        { x: 3018, y: 648, width: 282, height: 395, isLow: false },   
        { x: 1400, y: 1075, width: 100, height: 1225, isLow: false }, 
        { x: 925, y: 48, width: 50, height: 352, isLow: false },      
        { x: -25, y: 77, width: 50, height: 2096, isLow: false },     
        { x: 3775, y: 648, width: 50, height: 1319, isLow: false },   
        { x: 2000, y: 3350, width: 700, height: 50, isLow: true }, 
        { x: 1615, y: 1858, width: 275, height: 267, isLow: true }, 
        { x: 100, y: 2166, width: 275, height: 34, isLow: true },   
        { x: 525, y: 2166, width: 675, height: 34, isLow: true },   
        { x: 672, y: 2781, width: 252, height: 200, isLow: true }   
    ],
    spawns: {
        red: [ { x: 1573, y: 3550 } ], 
        blue: [ { x: 2126, y: 950 } ], 
        ffa: [ { x: 1573, y: 3550 }, { x: 2126, y: 950 }, { x: 2000, y: 2000 } ]
    },
    hackZones: [
        { label: 'A', x: 300, y: 123, width: 279, height: 277 },
        { label: 'B', x: 3366, y: 673, width: 279, height: 277 }
    ]
};

export function loadMap(mapName) {
    const mapData = MAPS[mapName];
    if (!mapData) return;

    walls.length = 0; mapData.walls.forEach(w => walls.push({ ...w })); 
    cachedBarEdges = null;
    cachedHighWalls = null;
    puddles.length = 0; if (mapData.puddles) puddles.push(...mapData.puddles);
    
    elevations.length = 0; 
    if (mapData.elevations) mapData.elevations.forEach(e => elevations.push({ ...e }));

    spawns.red = mapData.spawns.red || []; spawns.blue = mapData.spawns.blue || []; spawns.ffa = mapData.spawns.ffa || [];
    interactables.length = 0; if (mapData.interactables) interactables.push(...mapData.interactables);

    hackZones.length = 0;
    if (mapData.hackZones) mapData.hackZones.forEach(z => hackZones.push({ ...z }));

    currentMapWidth = mapData.width; currentMapHeight = mapData.height;
    mapTheme.bg = mapData.backgroundColor; mapTheme.grid = mapData.gridColor;
}

export function damageWall(index, amount) {
    const w = walls[index];
    if (w && w.type === 'window' && !w.isBroken) {
        w.hp -= amount;
        if (w.hp <= 0) { w.isBroken = true; w.isLow = true; }
    }
}

export function drawElevations(ctx) {
    for (const e of elevations) {
        ctx.fillStyle = "rgba(231, 76, 60, 0.15)"; 
        ctx.fillRect(e.x, e.y, e.width, e.height);
        
        ctx.strokeStyle = "rgba(231, 76, 60, 0.8)";
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 10]);
        ctx.strokeRect(e.x, e.y, e.width, e.height);
        ctx.setLineDash([]);
        
        ctx.fillStyle = "rgba(231, 76, 60, 0.5)";
        ctx.font = "bold 28px 'VT323', monospace";
        ctx.textAlign = "center";
        ctx.fillText("HIGH GROUND", e.x + e.width / 2, e.y + e.height / 2);
    }
}

export function drawWalls(ctx) {
    for (const z of hackZones) {
        ctx.fillStyle = "rgba(255, 248, 54, 0.1)"; 
        ctx.fillRect(z.x, z.y, z.width, z.height);
        ctx.strokeStyle = "rgba(255, 248, 54, 0.6)"; 
        ctx.lineWidth = 3; 
        ctx.setLineDash([15, 10]);
        ctx.strokeRect(z.x, z.y, z.width, z.height);
        ctx.setLineDash([]);
        
        ctx.fillStyle = "rgba(255, 248, 54, 0.8)";
        ctx.font = "bold 60px 'VT323', monospace";
        ctx.textAlign = "center";
        ctx.fillText(`SITE ${z.label}`, z.x + z.width / 2, z.y + z.height / 2 + 20);
    }

    for (const w of walls) {
        // NEU: Tür-Renderer!
        if (w.type === 'door') {
            ctx.save();
            // Wenn die Tür offen ist, rotieren wir sie visuell um 90 Grad am Scharnier (oben links)
            if (w.isOpen) {
                ctx.translate(w.x, w.y);
                ctx.rotate(Math.PI / 2);
                
                // Eine offene Tür zeichnen wir etwas durchsichtig, damit man merkt, dass man durchlaufen kann
                ctx.fillStyle = "rgba(139, 69, 19, 0.4)"; 
                ctx.fillRect(0, 0, w.width, w.height);
                ctx.strokeStyle = "rgba(101, 50, 14, 0.8)"; 
                ctx.lineWidth = 2; 
                ctx.strokeRect(0, 0, w.width, w.height);
            } else {
                // Geschlossene Tür ist massiv!
                ctx.fillStyle = "#8B4513"; 
                ctx.fillRect(w.x, w.y, w.width, w.height);
                ctx.strokeStyle = "#65320e"; 
                ctx.lineWidth = 4; 
                ctx.strokeRect(w.x, w.y, w.width, w.height);
                
                // Türgriff
                ctx.fillStyle = "#bdc3c7";
                ctx.fillRect(w.x + w.width/2 - 4, w.y + w.height - 20, 8, 12);
            }
            ctx.restore();
        }
        else if (w.type === 'window') {
            if (w.isBroken) {
                ctx.fillStyle = "rgba(100, 150, 200, 0.1)"; ctx.fillRect(w.x, w.y, w.width, w.height);
                ctx.strokeStyle = "rgba(100, 150, 200, 0.5)"; ctx.lineWidth = 2; ctx.strokeRect(w.x, w.y, w.width, w.height);
                ctx.fillStyle = "rgba(135, 206, 250, 0.4)";
                ctx.beginPath(); ctx.moveTo(w.x + 5, w.y + w.height); ctx.lineTo(w.x + 20, w.y + w.height - 15); ctx.lineTo(w.x + 35, w.y + w.height); ctx.fill();
            } else {
                ctx.fillStyle = "rgba(135, 206, 250, 0.25)"; ctx.fillRect(w.x, w.y, w.width, w.height);
                ctx.strokeStyle = "rgba(135, 206, 250, 0.7)"; ctx.lineWidth = 2; ctx.strokeRect(w.x, w.y, w.width, w.height);
                ctx.strokeStyle = "rgba(255, 255, 255, 0.3)"; ctx.lineWidth = 4;
                ctx.beginPath(); ctx.moveTo(w.x + 10, w.y + 10); ctx.lineTo(w.x + w.width - 10, w.y + w.height - 10); ctx.stroke();
            }
        } 
        else if (w.type === 'metal_bars') {
            const barsWallImg = assets.images.bars_wall;
            if (barsWallImg && barsWallImg.complete && barsWallImg.naturalWidth > 0) {
                ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
                ctx.fillRect(w.x, w.y, w.width, w.height);
                continue;
            }
            const barsImg = assets.images.bars;
            if (barsImg && barsImg.complete && barsImg.naturalWidth > 0) {
                const isVertical = w.height > w.width;
                const length = isVertical ? w.height : w.width;
                const thickness = isVertical ? w.width : w.height;
                const stripH = Math.min(BARS_STRIP_THICKNESS, thickness);
                const tileW = Math.max(1, (barsImg.width / barsImg.height) * stripH);

                ctx.save();
                ctx.beginPath();
                ctx.rect(w.x, w.y, w.width, w.height);
                ctx.clip();

                if (isVertical) {
                    ctx.translate(w.x + w.width, w.y);
                    ctx.rotate(Math.PI / 2);
                } else {
                    ctx.translate(w.x, w.y);
                }

                if (thickness > stripH * 2) {
                    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
                    ctx.fillRect(0, 0, length, thickness);

                    for (let x = 0; x < length; x += tileW) {
                        const drawX = Math.floor(x);
                        const drawW = Math.ceil(tileW) + 1;
                        ctx.drawImage(barsImg, drawX, 0, drawW, stripH);
                    }

                    ctx.save();
                    ctx.translate(0, thickness);
                    ctx.scale(1, -1);
                    for (let x = 0; x < length; x += tileW) {
                        const drawX = Math.floor(x);
                        const drawW = Math.ceil(tileW) + 1;
                        ctx.drawImage(barsImg, drawX, 0, drawW, stripH);
                    }
                    ctx.restore();
                } else {
                    const offsetY = Math.floor((thickness - stripH) / 2);
                    for (let x = 0; x < length; x += tileW) {
                        ctx.drawImage(barsImg, Math.floor(x), offsetY, Math.ceil(tileW) + 1, stripH);
                    }
                }
                ctx.restore();
            } else {
                ctx.fillStyle = "rgba(0, 0, 0, 0.4)"; ctx.fillRect(w.x, w.y, w.width, w.height);
                ctx.fillStyle = "#7f8c8d";
                for(let i = 0; i < w.width; i += 25) { ctx.fillRect(w.x + i + 8, w.y, 8, w.height); }
                ctx.strokeStyle = "#2c3e50"; ctx.lineWidth = 4; ctx.strokeRect(w.x, w.y, w.width, w.height);
            }
        }
        else if (w.isLow) {
            ctx.fillStyle = "#3a423f"; ctx.fillRect(w.x, w.y, w.width, w.height);
            ctx.strokeStyle = "#5a3a29"; ctx.lineWidth = 4; ctx.strokeRect(w.x, w.y, w.width, w.height);
            ctx.fillStyle = "rgba(90, 58, 41, 0.25)"; ctx.fillRect(w.x + 5, w.y + 5, w.width - 10, w.height - 10);
        } else {
            ctx.fillStyle = "#1a1f1d"; ctx.fillRect(w.x, w.y, w.width, w.height);
            ctx.strokeStyle = "#28302d"; ctx.lineWidth = 3; ctx.strokeRect(w.x, w.y, w.width, w.height);
        }
    }
}

export function drawInteractables(ctx) {
    for (const item of interactables) {
        ctx.fillStyle = item.color; ctx.beginPath(); ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.3)"; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = "rgba(0, 0, 0, 0.4)"; ctx.beginPath(); ctx.arc(item.x, item.y, item.radius - 8, 0, Math.PI * 2); ctx.fill();
    }
}

export function drawBomb(ctx) {
    if (state.roomMode === 'sabotage' && state.match && state.match.bomb && state.match.bomb.isDropped) {
        const b = state.match.bomb;

        const c4Img = assets.images.c4;
        if (c4Img && c4Img.complete && c4Img.naturalWidth > 0) {
            const w = Math.round(c4Img.width * C4_SCALE);
            const h = Math.round(c4Img.height * C4_SCALE);
            ctx.drawImage(c4Img, Math.round(b.x - w / 2), Math.round(b.y - h / 2), w, h);
        } else {
            ctx.fillStyle = "#2c3e50";
            ctx.fillRect(b.x - 15, b.y - 10, 30, 20);
            ctx.fillStyle = "#e74c3c";
            ctx.fillRect(b.x - 10, b.y - 5, 20, 10);
        }
    }
}

function isBarEdgeBlocked(w, px, py) {
    const tol = 2;
    for (const o of walls) {
        if (o === w) continue;
        if (o.type === 'door' && o.isOpen) continue;
        if (px >= o.x - tol && px <= o.x + o.width + tol &&
            py >= o.y - tol && py <= o.y + o.height + tol) {
            return true;
        }
    }
    return false;
}

function buildFreeBarEdges() {
    const edges = [];
    for (const w of walls) {
        if (w.type !== 'metal_bars') continue;

        const midX = w.x + w.width / 2;
        const midY = w.y + w.height / 2;

        if (!isBarEdgeBlocked(w, midX, w.y - 2)) {
            edges.push({ horizontal: true, pos: w.y, start: w.x, end: w.x + w.width });
        }
        if (!isBarEdgeBlocked(w, midX, w.y + w.height + 2)) {
            edges.push({ horizontal: true, pos: w.y + w.height, start: w.x, end: w.x + w.width });
        }
        if (!isBarEdgeBlocked(w, w.x - 2, midY)) {
            edges.push({ horizontal: false, pos: w.x, start: w.y, end: w.y + w.height });
        }
        if (!isBarEdgeBlocked(w, w.x + w.width + 2, midY)) {
            edges.push({ horizontal: false, pos: w.x + w.width, start: w.y, end: w.y + w.height });
        }
    }
    return edges;
}

function applyFoWShade(targetCtx, w, h) {
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'source-atop';
    const grad = targetCtx.createLinearGradient(0, h, 0, 0);
    const steps = 10;
    grad.addColorStop(0, 'rgba(6, 8, 8, 0)');
    grad.addColorStop(PARALLAX_SHADE_START, 'rgba(6, 8, 8, 0)');
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const pos = PARALLAX_SHADE_START + t * (1 - PARALLAX_SHADE_START);
        grad.addColorStop(pos, `rgba(6, 8, 8, ${(t * t).toFixed(3)})`);
    }
    targetCtx.fillStyle = grad;
    targetCtx.fillRect(0, 0, w, h);
    targetCtx.restore();
}

function getShadedBarsImage() {
    const img = assets.images.bars_wall;
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    if (shadedBarsCanvas && shadedBarsSrc === img) return shadedBarsCanvas;

    const scale = Math.min(1, MAX_PARALLAX_TEX_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const cCtx = c.getContext('2d');
    cCtx.imageSmoothingEnabled = false;
    cCtx.drawImage(img, 0, 0, c.width, c.height);
    applyFoWShade(cCtx, c.width, c.height);

    shadedBarsCanvas = c;
    shadedBarsSrc = img;
    return c;
}

function getWallSideVariants() {
    const list = [];
    for (let i = 1; i <= 8; i++) {
        const img = assets.images[`wall_side${i}`];
        if (img && img.complete && img.naturalWidth > 0) list.push(img);
    }
    if (list.length === 0) {
        const single = assets.images.wall_side;
        if (single && single.complete && single.naturalWidth > 0) list.push(single);
    }
    return list;
}

function getShadedWallStrip() {
    const variants = getWallSideVariants();
    if (variants.length === 0) return null;

    const key = variants.map(v => `${v.src}|${v.naturalWidth}x${v.naturalHeight}`).join(';');
    if (shadedWallStrip && shadedWallKey === key) return shadedWallStrip;

    const rawW = variants[0].naturalWidth;
    const rawH = variants[0].naturalHeight;
    const scale = Math.min(1, MAX_PARALLAX_TEX_SIZE / Math.max(rawW, rawH));
    const w = Math.max(1, Math.round(rawW * scale));
    const h = Math.max(1, Math.round(rawH * scale));
    const tileCount = variants.length > 1 ? WALL_STRIP_TILES : 1;

    const c = document.createElement('canvas');
    c.width = w * tileCount;
    c.height = h;
    const cCtx = c.getContext('2d');
    cCtx.imageSmoothingEnabled = false;

    if (variants.length === 1) {
        cCtx.drawImage(variants[0], 0, 0, w, h);
    } else {
        // A small preference for wall_side1; adjacent repetitions are intentional.
        const p0Threshold = Math.min(65, Math.round(100 / variants.length) + 15);
        const order = [];
        for (let k = 0; k < tileCount; k++) {
            const roll = Math.abs(Math.imul(k + 1, 2654435761) ^ Math.imul(k + 7, 1597334677)) % 100;
            if (roll < p0Threshold) {
                order.push(0);
            } else {
                const sub = Math.abs(Math.imul(k + 13, 374761393)) % (variants.length - 1);
                order.push(1 + sub);
            }
        }

        for (let k = 0; k < tileCount; k++) {
            cCtx.drawImage(variants[order[k]], k * w, 0, w, h);
        }

        const blendW = Math.round(w * 0.65);
        const bandH = Math.max(1, Math.round(h / 48));
        const alphaSteps = 12;

        for (let k = 0; k < tileCount; k++) {
            const idxCurr = order[k];
            const idxNext = order[(k + 1) % tileCount];
            if (idxCurr === idxNext) continue;

            const imgNext = variants[order[(k + 1) % tileCount]];
            const seamX = (k + 1) * w;

            for (let y = 0; y < h; y += bandH) {
                const jitter = ((Math.abs(Math.imul(y + 1, 668265263) ^ Math.imul(k + 3, 374761393)) % 100) / 100 - 0.5) * 0.22;
                const wave = 0.5
                    + 0.24 * Math.sin(y * 0.09 + k * 2.1)
                    + 0.16 * Math.sin(y * 0.23 + k * 4.7)
                    + 0.10 * Math.sin(y * 0.51 + k * 8.3)
                    + jitter;

                const rowMaxDist = Math.max(6, Math.min(w - 2, Math.round(blendW * Math.max(0.18, wave))));
                const stepW = rowMaxDist / alphaSteps;
                const srcY = (y / h) * rawH;
                const srcBandH = (bandH / h) * rawH;

                for (let st = 0; st < alphaSteps; st++) {
                    const d0 = st * stepW;
                    const dstX = seamX - d0 - stepW;
                    const srcTileX = w - d0 - stepW;
                    if (srcTileX < 0 || dstX < 0) continue;

                    const progress = (st + 0.5) / alphaSteps;
                    cCtx.globalAlpha = 0.5 + 0.5 * Math.cos(Math.PI * progress);
                    cCtx.drawImage(
                        imgNext,
                        (srcTileX / w) * rawW, srcY, (stepW / w) * rawW, srcBandH,
                        dstX, y, stepW + 0.6, bandH
                    );
                }
            }
        }
        cCtx.globalAlpha = 1;
    }

    applyFoWShade(cCtx, c.width, c.height);

    shadedWallStrip = c;
    shadedWallKey = key;
    shadedWallTileCount = tileCount;
    return c;
}

function drawProjectedEdge(ctx, img, edge, camCX, camCY, camLeft, camRight, camTop, camBottom, depth, stripWorldLen, tilePhase) {
    const imgW = img.width;
    const imgH = img.height;
    const distFromCenter = edge.horizontal ? Math.abs(edge.pos - camCY) : Math.abs(edge.pos - camCX);
    const totalDepthPx = distFromCenter * depth;
    if (totalDepthPx < 0.5) return;

    const slices = Math.max(PARALLAX_MIN_SLICES, Math.min(PARALLAX_MAX_SLICES, Math.ceil(totalDepthPx / PARALLAX_SLICE_PX)));

    if (edge.horizontal) {
        const flipY = edge.pos > camCY;
        if (flipY) {
            ctx.save();
            ctx.scale(1, -1);
        }

        for (let s = 0; s < slices; s++) {
            const t0 = s / slices;
            const t1 = (s + 1) / slices;
            const tm = (t0 + t1) * 0.5;

            const scale0 = 1 + depth * t0;
            const scale1 = 1 + depth * t1;
            const scaleM = 1 + depth * tm;

            const py0 = camCY + (edge.pos - camCY) * scale0;
            const py1 = camCY + (edge.pos - camCY) * scale1;
            if (Math.max(py0, py1) < camTop || Math.min(py0, py1) > camBottom) continue;

            const sliceH = Math.abs(py1 - py0);
            if (sliceH < 0.25) continue;

            const startX = camCX + (edge.start - camCX) * scaleM;
            const endX = camCX + (edge.end - camCX) * scaleM;
            if (endX < camLeft || startX > camRight) continue;

            const totalLen = endX - startX;
            const visStart = Math.max(0, camLeft - startX);
            const visEnd = Math.min(totalLen, camRight - startX);
            if (visEnd <= visStart) continue;

            const sy = (1 - t1) * imgH;
            const sh = (t1 - t0) * imgH;
            const tileLen = stripWorldLen * scaleM;
            const drawY = flipY ? -py1 : py1;
            const drawH = Math.ceil(sliceH) + 1;

            let offset = visStart;
            let phase = ((tilePhase + visStart / scaleM) % stripWorldLen + stripWorldLen) % stripWorldLen;
            while (offset < visEnd) {
                const remTile = (stripWorldLen - phase) * scaleM;
                const drawW = Math.min(remTile, visEnd - offset);
                if (drawW <= 0.1) break;
                const sx = (phase / stripWorldLen) * imgW;
                const sw = (drawW / tileLen) * imgW;
                ctx.drawImage(img, sx, sy, sw, sh, Math.floor(startX + offset), drawY, Math.ceil(drawW) + 1, drawH);
                offset += drawW;
                phase = 0;
            }
        }

        if (flipY) ctx.restore();
    } else {
        const flipX = edge.pos < camCX;
        ctx.save();
        ctx.rotate(Math.PI / 2);
        if (flipX) ctx.scale(1, -1);

        for (let s = 0; s < slices; s++) {
            const t0 = s / slices;
            const t1 = (s + 1) / slices;
            const tm = (t0 + t1) * 0.5;

            const scale0 = 1 + depth * t0;
            const scale1 = 1 + depth * t1;
            const scaleM = 1 + depth * tm;

            const px0 = camCX + (edge.pos - camCX) * scale0;
            const px1 = camCX + (edge.pos - camCX) * scale1;
            if (Math.max(px0, px1) < camLeft || Math.min(px0, px1) > camRight) continue;

            const sliceH = Math.abs(px1 - px0);
            if (sliceH < 0.25) continue;

            const startY = camCY + (edge.start - camCY) * scaleM;
            const endY = camCY + (edge.end - camCY) * scaleM;
            if (endY < camTop || startY > camBottom) continue;

            const totalLen = endY - startY;
            const visStart = Math.max(0, camTop - startY);
            const visEnd = Math.min(totalLen, camBottom - startY);
            if (visEnd <= visStart) continue;

            const sy = (1 - t1) * imgH;
            const sh = (t1 - t0) * imgH;
            const tileLen = stripWorldLen * scaleM;
            const drawY = flipX ? px1 : -px1;
            const drawH = Math.ceil(sliceH) + 1;

            let offset = visStart;
            let phase = ((tilePhase + visStart / scaleM) % stripWorldLen + stripWorldLen) % stripWorldLen;
            while (offset < visEnd) {
                const remTile = (stripWorldLen - phase) * scaleM;
                const drawW = Math.min(remTile, visEnd - offset);
                if (drawW <= 0.1) break;
                const sx = (phase / stripWorldLen) * imgW;
                const sw = (drawW / tileLen) * imgW;
                ctx.drawImage(img, sx, sy, sw, sh, Math.floor(startY + offset), drawY, Math.ceil(drawW) + 1, drawH);
                offset += drawW;
                phase = 0;
            }
        }

        ctx.restore();
    }
}

export function drawParallaxBars(ctx, camera, canvas) {
    const img = getShadedBarsImage();
    if (!img) return;

    if (!cachedBarEdges) cachedBarEdges = buildFreeBarEdges();
    if (cachedBarEdges.length === 0) return;

    const camLeft = camera.x;
    const camRight = camera.x + canvas.width;
    const camTop = camera.y;
    const camBottom = camera.y + canvas.height;
    const camCX = camLeft + canvas.width / 2;
    const camCY = camTop + canvas.height / 2;
    const maxScale = 1 + BARS_PARALLAX_DEPTH;

    const visibleEdges = [];
    for (const e of cachedBarEdges) {
        const minX = e.horizontal ? e.start : e.pos;
        const maxX = e.horizontal ? e.end : e.pos;
        const minY = e.horizontal ? e.pos : e.start;
        const maxY = e.horizontal ? e.pos : e.end;

        const pMinX = camCX + (minX - camCX) * maxScale;
        const pMaxX = camCX + (maxX - camCX) * maxScale;
        const pMinY = camCY + (minY - camCY) * maxScale;
        const pMaxY = camCY + (maxY - camCY) * maxScale;

        if (Math.max(maxX, pMaxX) < camLeft || Math.min(minX, pMinX) > camRight ||
            Math.max(maxY, pMaxY) < camTop || Math.min(minY, pMinY) > camBottom) {
            continue;
        }

        const nx = Math.max(minX, Math.min(camCX, maxX));
        const ny = Math.max(minY, Math.min(camCY, maxY));
        const distSq = (nx - camCX) * (nx - camCX) + (ny - camCY) * (ny - camCY);
        visibleEdges.push({ edge: e, distSq });
    }

    if (visibleEdges.length === 0) return;
    visibleEdges.sort((a, b) => b.distSq - a.distSq);

    for (const { edge } of visibleEdges) {
        drawProjectedEdge(ctx, img, edge, camCX, camCY, camLeft, camRight, camTop, camBottom, BARS_PARALLAX_DEPTH, BARS_TILE_WORLD_LEN, 0);
    }
}

export function drawParallaxWalls(ctx, camera, canvas, player) {
    const img = getShadedWallStrip();
    if (!img) return;

    const poly = getVisionPolygon();
    if (!poly || poly.length < 3) return;

    if (!cachedHighWalls) cachedHighWalls = walls.filter(w => !w.isLow && !w.type);
    if (cachedHighWalls.length === 0) return;

    const camLeft = camera.x;
    const camRight = camera.x + canvas.width;
    const camTop = camera.y;
    const camBottom = camera.y + canvas.height;
    const camCX = camLeft + canvas.width / 2;
    const camCY = camTop + canvas.height / 2;
    const maxScale = 1 + WALL_PARALLAX_DEPTH;
    const stripWorldLen = WALL_TILE_WORLD_LEN * shadedWallTileCount;
    const tol = 1.5;

    const visibleEdges = [];

    for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % poly.length];

        const isHoriz = Math.abs(p1.y - p2.y) < tol;
        const isVert = Math.abs(p1.x - p2.x) < tol;
        if (!isHoriz && !isVert) continue;

        if (isHoriz) {
            const y = (p1.y + p2.y) * 0.5;
            const segMin = Math.min(p1.x, p2.x);
            const segMax = Math.max(p1.x, p2.x);
            if (segMax - segMin < 1) continue;

            for (const w of cachedHighWalls) {
                const ovStart = Math.max(segMin, w.x);
                const ovEnd = Math.min(segMax, w.x + w.width);
                if (ovEnd - ovStart < 1) continue;

                const isNorth = Math.abs(y - w.y) < tol && player.y < w.y && camCY < w.y;
                const isSouth = Math.abs(y - (w.y + w.height)) < tol && player.y > w.y + w.height && camCY > w.y + w.height;
                if (!isNorth && !isSouth) continue;

                const pos = isNorth ? w.y : w.y + w.height;
                const pPos = camCY + (pos - camCY) * maxScale;
                const pStart = camCX + (ovStart - camCX) * maxScale;
                const pEnd = camCX + (ovEnd - camCX) * maxScale;
                if (Math.max(ovEnd, pEnd) < camLeft || Math.min(ovStart, pStart) > camRight ||
                    Math.max(pos, pPos) < camTop || Math.min(pos, pPos) > camBottom) {
                    continue;
                }

                const nx = Math.max(ovStart, Math.min(camCX, ovEnd));
                const distSq = (nx - camCX) * (nx - camCX) + (pos - camCY) * (pos - camCY);
                const seedOffset = Math.abs(Math.imul(Math.floor(w.x), 374761393) ^ Math.imul(Math.floor(w.y), 668265263)) % stripWorldLen;
                visibleEdges.push({ horizontal: true, pos, start: ovStart, end: ovEnd, origin: w.x, seedOffset, distSq });
            }
        } else {
            const x = (p1.x + p2.x) * 0.5;
            const segMin = Math.min(p1.y, p2.y);
            const segMax = Math.max(p1.y, p2.y);
            if (segMax - segMin < 1) continue;

            for (const w of cachedHighWalls) {
                const ovStart = Math.max(segMin, w.y);
                const ovEnd = Math.min(segMax, w.y + w.height);
                if (ovEnd - ovStart < 1) continue;

                const isWest = Math.abs(x - w.x) < tol && player.x < w.x && camCX < w.x;
                const isEast = Math.abs(x - (w.x + w.width)) < tol && player.x > w.x + w.width && camCX > w.x + w.width;
                if (!isWest && !isEast) continue;

                const pos = isWest ? w.x : w.x + w.width;
                const pPos = camCX + (pos - camCX) * maxScale;
                const pStart = camCY + (ovStart - camCY) * maxScale;
                const pEnd = camCY + (ovEnd - camCY) * maxScale;
                if (Math.max(pos, pPos) < camLeft || Math.min(pos, pPos) > camRight ||
                    Math.max(ovEnd, pEnd) < camTop || Math.min(ovStart, pStart) > camBottom) {
                    continue;
                }

                const ny = Math.max(ovStart, Math.min(camCY, ovEnd));
                const distSq = (pos - camCX) * (pos - camCX) + (ny - camCY) * (ny - camCY);
                const seedOffset = Math.abs(Math.imul(Math.floor(w.x), 374761393) ^ Math.imul(Math.floor(w.y), 668265263)) % stripWorldLen;
                visibleEdges.push({ horizontal: false, pos, start: ovStart, end: ovEnd, origin: w.y, seedOffset, distSq });
            }
        }
    }

    if (visibleEdges.length === 0) return;
    visibleEdges.sort((a, b) => b.distSq - a.distSq);

    for (const edge of visibleEdges) {
        const worldOffset = (edge.start - edge.origin) + (edge.seedOffset || 0);
        const tilePhase = ((worldOffset % stripWorldLen) + stripWorldLen) % stripWorldLen;
        drawProjectedEdge(ctx, img, edge, camCX, camCY, camLeft, camRight, camTop, camBottom, WALL_PARALLAX_DEPTH, stripWorldLen, tilePhase);
    }
}