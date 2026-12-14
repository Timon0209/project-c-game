// map.js
import { currentMapWidth, currentMapHeight, puddles, mapTheme, walls } from './walls.js';
import { assets } from './assets.js';
import { camera } from './camera.js';
import { player } from './player.js';
import { state } from './state.js';
import { MAPS } from './maps.js';

const waterBufferCanvas = document.createElement('canvas');
const waterBufferCtx = waterBufferCanvas.getContext('2d');
const staticMapCanvas = document.createElement('canvas');
const staticMapCtx = staticMapCanvas.getContext('2d');
let cachedMapKey = '';

const WATER_OUTLINE_COLOR = '#151b1e';
const WATER_OUTLINE_TB = 6;
const WATER_OUTLINE_LR = WATER_OUTLINE_TB / 2;
const WATER_EFFECT_SCALE = 3;
const WATER_EDGE_SCALE = 3;
const WAKE_ANGLE_OFFSET = 0;
const DETAIL_CHANCE_OPEN = 0.06;
const DETAIL_WALL_STEP = 2;
const DETAIL_WALL_UNDER = 0.5;
const DETAIL_WALL_SPREAD = 0.5;
const DETAIL_WALL_FALLOFF = 3;
const DETAIL_ANGLE_OFFSET = -Math.PI / 2;

const waterEffectsByPuddle = new WeakMap();
const wakeEffectsByPuddle = new WeakMap();
const actorWaterState = new Map();
let lastWaterTime = 0;

function getHash(x, y, max) {
    let h = Math.abs(Math.imul(x, 374761393) ^ Math.imul(y, 668265263));
    return h % max;
}

function createWaterEffect(p, randomAge = false) {
    const maxAge = 4 + Math.random() * 3;
    return {
        x: Math.random() * p.w,
        y: Math.random() * p.h,
        vx: 8 + Math.random() * 8,
        vy: (Math.random() - 0.5) * 3,
        spriteIndex: Math.floor(Math.random() * 3),
        age: randomAge ? Math.random() * maxAge : 0,
        maxAge
    };
}

function getPuddleEffects(p) {
    let list = waterEffectsByPuddle.get(p);
    if (!list) {
        const count = Math.max(3, Math.floor((p.w * p.h) / 30000));
        list = Array.from({ length: count }, () => createWaterEffect(p, true));
        waterEffectsByPuddle.set(p, list);
    }
    return list;
}

function getWakeEffects(p) {
    let list = wakeEffectsByPuddle.get(p);
    if (!list) {
        list = [];
        wakeEffectsByPuddle.set(p, list);
    }
    return list;
}

function spawnWakeRing(p, relX, relY, count, speedMin = 28, speedMax = 48) {
    const wakes = getWakeEffects(p);
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        const spawnDist = 10 + Math.random() * 6;
        wakes.push({
            x: relX + Math.cos(angle) * spawnDist,
            y: relY + Math.sin(angle) * spawnDist,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            angle,
            spriteIndex: Math.floor(Math.random() * 3),
            age: 0,
            maxAge: 0.75 + Math.random() * 0.45
        });
    }
}

function spawnBowWake(p, relX, relY, moveAngle) {
    const wakes = getWakeEffects(p);
    for (const side of [-1, 1]) {
        const spawnAngle = moveAngle + side * (0.35 + Math.random() * 0.35);
        const spawnDist = 14 + Math.random() * 8;
        const pushAngle = moveAngle + side * (0.65 + Math.random() * 0.5);
        const speed = 26 + Math.random() * 18;
        wakes.push({
            x: relX + Math.cos(spawnAngle) * spawnDist,
            y: relY + Math.sin(spawnAngle) * spawnDist,
            vx: Math.cos(pushAngle) * speed,
            vy: Math.sin(pushAngle) * speed,
            angle: pushAngle,
            spriteIndex: Math.floor(Math.random() * 3),
            age: 0,
            maxAge: 0.7 + Math.random() * 0.35
        });
    }
}

function updatePlayerWaterWakes(dt) {
    const actors = [];
    if (state.gameStarted && !state.isDead && (player.z || 0) === 0) {
        actors.push({ id: 'local', x: player.x, y: player.y });
    }
    for (const id in state.serverPlayers) {
        if (id === state.myId) continue;
        const sp = state.serverPlayers[id];
        if (!sp.isDead && (sp.z || 0) === 0) {
            actors.push({ id, x: sp.x, y: sp.y });
        }
    }

    for (const a of actors) {
        let activePuddle = null;
        for (const p of puddles) {
            if (a.x >= p.x && a.x <= p.x + p.w && a.y >= p.y && a.y <= p.y + p.h) {
                activePuddle = p;
                break;
            }
        }

        let track = actorWaterState.get(a.id);
        if (!track) {
            track = { puddle: null, timer: 0, lastX: a.x, lastY: a.y };
            actorWaterState.set(a.id, track);
        }

        const dx = a.x - track.lastX;
        const dy = a.y - track.lastY;
        const movedDist = Math.hypot(dx, dy);
        track.lastX = a.x;
        track.lastY = a.y;

        if (activePuddle) {
            const relX = a.x - activePuddle.x;
            const relY = a.y - activePuddle.y;

            if (track.puddle !== activePuddle) {
                spawnWakeRing(activePuddle, relX, relY, 5, 32, 52);
                track.timer = 0;
            } else if (movedDist > 0.5) {
                track.timer += dt;
                if (track.timer >= 0.11) {
                    track.timer = 0;
                    spawnBowWake(activePuddle, relX, relY, Math.atan2(dy, dx));
                }
            }
        }
        track.puddle = activePuddle;
    }
}

function pickDetailIndex(seedX, seedY) {
    const roll = getHash(seedX, seedY, 51);
    if (roll === 0) return 2;
    const others = [0, 1, 3, 4, 5];
    return others[Math.floor((roll - 1) / 10)];
}

function drawWallEdgeDetails(ctx, w, tileSize, detailImages) {
    const underWall = tileSize * DETAIL_WALL_UNDER;
    const maxDist = tileSize * DETAIL_WALL_SPREAD;

    const edges = [
        { x: w.x, y: w.y, len: w.width, horizontal: true, nx: 0, ny: -1, angle: -Math.PI / 2 },
        { x: w.x, y: w.y + w.height, len: w.width, horizontal: true, nx: 0, ny: 1, angle: Math.PI / 2 },
        { x: w.x, y: w.y, len: w.height, horizontal: false, nx: -1, ny: 0, angle: Math.PI },
        { x: w.x + w.width, y: w.y, len: w.height, horizontal: false, nx: 1, ny: 0, angle: 0 }
    ];

    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
        const edge = edges[eIdx];
        const endIdx = Math.ceil(edge.len / DETAIL_WALL_STEP);
        const edgeSeed = Math.floor(w.x) * 13 + Math.floor(w.y) * 31 + eIdx * 997;

        for (let i = 0; i <= endIdx; i++) {
            const along = i * DETAIL_WALL_STEP +
                (getHash(i + edgeSeed, eIdx + 17, 1000) / 1000) * DETAIL_WALL_STEP;
            if (along < 0 || along > edge.len) continue;

            const u = getHash(i + edgeSeed + 311, eIdx + 53, 1000) / 1000;
            const dist = -underWall + Math.pow(u, DETAIL_WALL_FALLOFF) * (underWall + maxDist);

            const cx = (edge.horizontal ? edge.x + along : edge.x) + edge.nx * dist;
            const cy = (edge.horizontal ? edge.y : edge.y + along) + edge.ny * dist;
            if (cx < 0 || cx > currentMapWidth || cy < 0 || cy > currentMapHeight) continue;

            const img = detailImages[pickDetailIndex(i + edgeSeed + 701, eIdx + 97)];
            const dw = img.width * 4;
            const dh = img.height * 4;

            ctx.save();
            ctx.translate(Math.round(cx), Math.round(cy));
            ctx.rotate(edge.angle + DETAIL_ANGLE_OFFSET);
            ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
        }
    }
}

function drawWaterCorner(ctx, img, x, y, size, angle) {
    ctx.save();
    ctx.translate(x + size / 2, y + size / 2);
    ctx.rotate(angle);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
}

function drawBaseStrip(ctx, x, y, width, height, tileSize, baseImages) {
    const x1 = Math.max(0, x);
    const y1 = Math.max(0, y);
    const x2 = Math.min(currentMapWidth, x + width);
    const y2 = Math.min(currentMapHeight, y + height);
    if (x2 <= x1 || y2 <= y1) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(Math.floor(x1), Math.floor(y1), Math.ceil(x2 - x1), Math.ceil(y2 - y1));
    ctx.clip();

    const cols = Math.ceil((x2 - x) / tileSize);
    const rows = Math.ceil((y2 - y) / tileSize);

    for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
            const drawX = Math.floor(x + c * tileSize);
            const drawY = Math.floor(y + r * tileSize);
            if (drawX + tileSize < x1 || drawX > x2 || drawY + tileSize < y1 || drawY > y2) continue;

            const variant = getHash(drawX + 1000, drawY + 1000, 3);
            ctx.drawImage(baseImages[variant], drawX, drawY, tileSize, tileSize);
        }
    }

    ctx.restore();
}

function bakeStaticMap(midImages, baseImages, detailImages) {
    staticMapCanvas.width = currentMapWidth;
    staticMapCanvas.height = currentMapHeight;
    staticMapCtx.imageSmoothingEnabled = false;

    const tileSize = midImages[0].width * 4;
    const cols = Math.ceil(currentMapWidth / tileSize);
    const rows = Math.ceil(currentMapHeight / tileSize);

    // LAYER 1: MID-TILES
    for (let c = 0; c <= cols; c++) {
        for (let r = 0; r <= rows; r++) {
            const drawX = c * tileSize;
            const drawY = r * tileSize;
            const variant = getHash(c, r, 3);
            const angle = getHash(c + 5000, r + 5000, 4) * (Math.PI / 2);

            staticMapCtx.save();
            staticMapCtx.translate(Math.round(drawX + tileSize / 2), Math.round(drawY + tileSize / 2));
            staticMapCtx.rotate(angle);
            staticMapCtx.drawImage(midImages[variant], -tileSize / 2, -tileSize / 2, tileSize, tileSize);
            staticMapCtx.restore();
        }
    }

    // LAYER 2: BASE-TILES
    for (const w of walls) {
        drawBaseStrip(staticMapCtx, w.x, w.y - tileSize, w.width, tileSize, tileSize, baseImages);
        drawBaseStrip(staticMapCtx, w.x, w.y + w.height, w.width, tileSize, tileSize, baseImages);
        drawBaseStrip(staticMapCtx, w.x - tileSize, w.y, tileSize, w.height, tileSize, baseImages);
        drawBaseStrip(staticMapCtx, w.x + w.width, w.y, tileSize, w.height, tileSize, baseImages);

        drawBaseStrip(staticMapCtx, w.x - tileSize, w.y - tileSize, tileSize, tileSize, tileSize, baseImages);
        drawBaseStrip(staticMapCtx, w.x + w.width, w.y - tileSize, tileSize, tileSize, tileSize, baseImages);
        drawBaseStrip(staticMapCtx, w.x - tileSize, w.y + w.height, tileSize, tileSize, tileSize, baseImages);
        drawBaseStrip(staticMapCtx, w.x + w.width, w.y + w.height, tileSize, tileSize, tileSize, baseImages);
    }

    // LAYER 2.5: BODEN-DETAILS
    for (let c = 0; c <= cols; c++) {
        for (let r = 0; r <= rows; r++) {
            if (getHash(c + 7000, r + 7000, 1000) / 1000 < DETAIL_CHANCE_OPEN) {
                const img = detailImages[pickDetailIndex(c + 8000, r + 8000)];
                const angle = getHash(c + 9000, r + 9000, 4) * (Math.PI / 2);
                const dw = img.width * 4;
                const dh = img.height * 4;

                staticMapCtx.save();
                staticMapCtx.translate(Math.round(c * tileSize + tileSize / 2), Math.round(r * tileSize + tileSize / 2));
                staticMapCtx.rotate(angle);
                staticMapCtx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
                staticMapCtx.restore();
            }
        }
    }

    for (const w of walls) {
        drawWallEdgeDetails(staticMapCtx, w, tileSize, detailImages);
    }
}

export function drawMap(ctx) {
    const sw = window.innerWidth;
    const sh = window.innerHeight;

    const now = performance.now();
    const dt = lastWaterTime ? Math.min((now - lastWaterTime) / 1000, 0.1) : 0;
    lastWaterTime = now;

    const midImages = [assets.images.tile_boden_mid1, assets.images.tile_boden_mid2, assets.images.tile_boden_mid3];
    const baseImages = [assets.images.tile_boden_base, assets.images.tile_boden_base2, assets.images.tile_boden_base3];
    const detailImages = [
        assets.images.boden_detail1, assets.images.boden_detail2, assets.images.boden_detail3,
        assets.images.boden_detail4, assets.images.boden_detail5, assets.images.boden_detail6
    ];
    const waterBase = assets.images.wasser_base;
    const waterEdge = assets.images.wasser_edge;
    const waterEffects = [assets.images.wasser_effekt1, assets.images.wasser_effekt2, assets.images.wasser_effekt3];

    const allLoaded = assets && assets.loaded === assets.total &&
                      midImages.every(Boolean) && baseImages.every(Boolean) &&
                      detailImages.every(Boolean) &&
                      waterBase && waterEdge && waterEffects.every(Boolean);

    if (!allLoaded) {
        ctx.fillStyle = mapTheme.bg;
        ctx.fillRect(camera.x, camera.y, sw, sh);
        return;
    }

    const mapKey = `${state.currentMapName || ''}|${currentMapWidth}x${currentMapHeight}|${walls.length}`;
    if (cachedMapKey !== mapKey) {
        bakeStaticMap(midImages, baseImages, detailImages);
        cachedMapKey = mapKey;
    }

    if (camera.x < 0 || camera.y < 0 || camera.x + sw > currentMapWidth || camera.y + sh > currentMapHeight) {
        ctx.fillStyle = mapTheme.bg;
        ctx.fillRect(camera.x, camera.y, sw, sh);
    }

    const sx = Math.max(0, Math.floor(camera.x));
    const sy = Math.max(0, Math.floor(camera.y));
    const ex = Math.min(currentMapWidth, Math.ceil(camera.x + sw));
    const ey = Math.min(currentMapHeight, Math.ceil(camera.y + sh));
    const cw = ex - sx;
    const ch = ey - sy;
    if (cw > 0 && ch > 0) {
        ctx.drawImage(staticMapCanvas, sx, sy, cw, ch, sx, sy, cw, ch);
    }

    // LAYER 3: WASSER (Offscreen-Maske mit Wasser_Edge + source-atop für Effekte & Stroke)
    updatePlayerWaterWakes(dt);

    for (const p of puddles) {
        if (p.x + p.w < camera.x || p.x > camera.x + sw || p.y + p.h < camera.y || p.y > camera.y + sh) continue;

        const px = Math.floor(p.x);
        const py = Math.floor(p.y);
        const pw = Math.floor(p.w);
        const ph = Math.floor(p.h);
        if (pw <= 0 || ph <= 0) continue;

        const e = Math.floor(Math.min(waterEdge.width * WATER_EDGE_SCALE, pw / 2, ph / 2));

        if (waterBufferCanvas.width < pw) waterBufferCanvas.width = pw;
        if (waterBufferCanvas.height < ph) waterBufferCanvas.height = ph;

        waterBufferCtx.imageSmoothingEnabled = false;
        waterBufferCtx.clearRect(0, 0, pw, ph);

        waterBufferCtx.save();
        waterBufferCtx.beginPath();
        waterBufferCtx.moveTo(e, 0);
        waterBufferCtx.lineTo(pw - e, 0);
        waterBufferCtx.lineTo(pw - e, e);
        waterBufferCtx.lineTo(pw, e);
        waterBufferCtx.lineTo(pw, ph - e);
        waterBufferCtx.lineTo(pw - e, ph - e);
        waterBufferCtx.lineTo(pw - e, ph);
        waterBufferCtx.lineTo(e, ph);
        waterBufferCtx.lineTo(e, ph - e);
        waterBufferCtx.lineTo(0, ph - e);
        waterBufferCtx.lineTo(0, e);
        waterBufferCtx.lineTo(e, e);
        waterBufferCtx.closePath();
        waterBufferCtx.clip();

        waterBufferCtx.drawImage(waterBase, 0, 0, pw, ph);
        waterBufferCtx.restore();

        drawWaterCorner(waterBufferCtx, waterEdge, pw - e, 0, e, 0);
        drawWaterCorner(waterBufferCtx, waterEdge, pw - e, ph - e, e, Math.PI / 2);
        drawWaterCorner(waterBufferCtx, waterEdge, 0, ph - e, e, Math.PI);
        drawWaterCorner(waterBufferCtx, waterEdge, 0, 0, e, -Math.PI / 2);

        waterBufferCtx.save();
        waterBufferCtx.globalCompositeOperation = 'source-atop';

        const effects = getPuddleEffects(p);
        for (let i = 0; i < effects.length; i++) {
            const ef = effects[i];
            ef.age += dt;
            ef.x += ef.vx * dt;
            ef.y += ef.vy * dt;

            if (ef.age >= ef.maxAge || ef.x > pw + 50) {
                effects[i] = createWaterEffect(p, false);
                continue;
            }

            const img = waterEffects[ef.spriteIndex];
            const w = img.width * WATER_EFFECT_SCALE;
            const h = img.height * WATER_EFFECT_SCALE;
            waterBufferCtx.globalAlpha = Math.max(0, Math.sin((ef.age / ef.maxAge) * Math.PI) * 0.7);
            waterBufferCtx.drawImage(img, Math.floor(ef.x - w / 2), Math.floor(ef.y - h / 2), w, h);
        }

        const wakes = getWakeEffects(p);
        const damp = Math.pow(0.18, dt);
        for (let i = wakes.length - 1; i >= 0; i--) {
            const ef = wakes[i];
            ef.age += dt;
            if (ef.age >= ef.maxAge) {
                wakes.splice(i, 1);
                continue;
            }
            ef.x += ef.vx * dt;
            ef.y += ef.vy * dt;
            ef.vx *= damp;
            ef.vy *= damp;

            const progress = ef.age / ef.maxAge;
            const img = waterEffects[ef.spriteIndex];
            const scale = WATER_EFFECT_SCALE * (0.75 + 0.45 * progress);
            const w = img.width * scale;
            const h = img.height * scale;

            waterBufferCtx.save();
            waterBufferCtx.globalAlpha = Math.max(0, Math.sin(progress * Math.PI) * 0.85);
            waterBufferCtx.translate(Math.floor(ef.x), Math.floor(ef.y));
            waterBufferCtx.rotate(ef.angle + WAKE_ANGLE_OFFSET);
            waterBufferCtx.drawImage(img, -w / 2, -h / 2, w, h);
            waterBufferCtx.restore();
        }

        waterBufferCtx.globalAlpha = 1;
        waterBufferCtx.fillStyle = WATER_OUTLINE_COLOR;
        waterBufferCtx.fillRect(0, 0, pw, WATER_OUTLINE_TB);
        waterBufferCtx.fillRect(0, ph - WATER_OUTLINE_TB, pw, WATER_OUTLINE_TB);
        waterBufferCtx.fillRect(0, 0, WATER_OUTLINE_LR, ph);
        waterBufferCtx.fillRect(pw - WATER_OUTLINE_LR, 0, WATER_OUTLINE_LR, ph);

        waterBufferCtx.restore();

        ctx.drawImage(waterBufferCanvas, 0, 0, pw, ph, px, py, pw, ph);
    }
}

// --- HOHE PARALLAX-EBENE (DECKEN-SILHOUETTEN) ---
const overheadCanvas = document.createElement('canvas');
const overheadCtx = overheadCanvas.getContext('2d');
const darkenedOverheadCache = new WeakMap();
let cachedOverheadKey = '';
let overheadItems = [];

const OVERHEAD_DEPTH_MAIN = 1;
const OVERHEAD_DEPTH_HIGH = 1;
const OVERHEAD_ALPHA = 0.96;
const OVERHEAD_FADE_INNER = 36;
const OVERHEAD_FADE_OUTER = 95;
const OVERHEAD_COLOR_FILL = '#060808';
const OVERHEAD_ASSET_DARKEN = 0.45;
const MAX_OVERHEAD_TEX_SIZE = 256;
const OVERHEAD_GRID_TILE = 44;

function getDarkenedOverheadAsset(key) {
    const img = assets.images[key];
    if (!img || !img.complete || img.naturalWidth <= 0) return null;

    let cached = darkenedOverheadCache.get(img);
    if (cached) return cached;

    const scale = Math.min(1, MAX_OVERHEAD_TEX_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const cCtx = c.getContext('2d');
    cCtx.imageSmoothingEnabled = false;
    cCtx.drawImage(img, 0, 0, c.width, c.height);

    cCtx.globalCompositeOperation = 'source-atop';
    cCtx.fillStyle = `rgba(6, 8, 8, ${OVERHEAD_ASSET_DARKEN})`;
    cCtx.fillRect(0, 0, c.width, c.height);

    darkenedOverheadCache.set(img, c);
    return c;
}

function buildOverheadStructures() {
    overheadItems = [];

    const mapDef = MAPS[state.currentMapName];
    if (mapDef && Array.isArray(mapDef.overhead)) {
        for (const item of mapDef.overhead) {
            const isCable = item.isCable || item.asset === 'kabel1' || item.asset === 'kabel2';
            const isGrid = item.tile2d || item.asset === 'gitter1' || item.asset === 'gitter2';
            overheadItems.push({
                depth: OVERHEAD_DEPTH_MAIN,
                horizontal: item.horizontal ?? ((item.w || 0) >= (item.h || 0)),
                isCable,
                tile2d: isGrid,
                layer: item.asset === 'ventilator' ? 4 : (item.asset ? 2 : 3),
                ...item
            });
        }
    }

    const highWalls = walls.filter(w => !w.isLow && !w.type);
    const beams = [];
    const cables = [];
    const ventilators = [];
    const spanStep = 190;

    const ccw = (ax, ay, bx, by, cx, cy) => (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
    const segmentsIntersect = (ax, ay, bx, by, cx, cy, dx, dy) =>
        ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
        ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy);

    const canPlaceCable = (x1, y1, x2, y2) => {
        for (const cable of cables) {
            if (Math.hypot(cable.x1 - x1, cable.y1 - y1) < 50 || Math.hypot(cable.x2 - x1, cable.y2 - y1) < 50 ||
                Math.hypot(cable.x1 - x2, cable.y1 - y2) < 50 || Math.hypot(cable.x2 - x2, cable.y2 - y2) < 50) {
                return false;
            }
            if (segmentsIntersect(x1, y1, x2, y2, cable.x1, cable.y1, cable.x2, cable.y2)) return false;
        }
        return true;
    };

    const addCable = (x1, y1, x2, y2, seed) => {
        if (!canPlaceCable(x1, y1, x2, y2)) return false;
        const cable = {
            isCable: true,
            x1, y1, x2, y2,
            thickness: 44 + getHash(seed, 71, 32),
            flipY: getHash(seed, 73, 2) === 0,
            asset: getHash(seed, 63, 2) === 0 ? 'kabel1' : 'kabel2',
            depth: OVERHEAD_DEPTH_HIGH, layer: 1
        };
        cables.push(cable);
        overheadItems.push(cable);
        return true;
    };

    for (let i = 0; i < highWalls.length; i++) {
        const w = highWalls[i];
        const isHoriz = w.width >= w.height;
        const seedBase = Math.floor(w.x) * 19 + Math.floor(w.y) * 37 + i * 101;

        overheadItems.push({
            x: w.x, y: w.y, w: w.width, h: w.height,
            depth: OVERHEAD_DEPTH_MAIN, layer: 3
        });

        const longLen = isHoriz ? w.width : w.height;
        if (longLen >= 80) {
            const ledgeCount = Math.min(7, Math.max(1, Math.floor(longLen / 150)));
            for (let k = 0; k < ledgeCount; k++) {
                const s = seedBase + k * 43;
                if (getHash(s, 11, 100) >= 82) continue;

                const side = getHash(s, 17, 2) === 0 ? -1 : 1;
                const asset = getHash(s, 19, 2) === 0 ? 'gitter1' : 'gitter2';
                const isWidePad = getHash(s, 21, 100) < 35;
                const protrude = isWidePad
                    ? 48 + getHash(s, 23, 56)
                    : 18 + getHash(s, 23, 26);
                const segLen = Math.min(longLen * 0.55, 60 + getHash(s, 29, 110));
                const along = ((k + 0.5) / ledgeCount) * longLen - segLen / 2;

                if (isHoriz) {
                    const lx = Math.max(w.x, Math.min(w.x + w.width - segLen, w.x + along));
                    const ly = side < 0 ? w.y - protrude : w.y + w.height;
                    overheadItems.push({
                        x: lx, y: ly, w: segLen, h: protrude,
                        asset, tile2d: true, depth: OVERHEAD_DEPTH_MAIN, layer: 0
                    });
                } else {
                    const lx = side < 0 ? w.x - protrude : w.x + w.width;
                    const ly = Math.max(w.y, Math.min(w.y + w.height - segLen, w.y + along));
                    overheadItems.push({
                        x: lx, y: ly, w: protrude, h: segLen,
                        asset, tile2d: true, depth: OVERHEAD_DEPTH_MAIN, layer: 0
                    });
                }
            }
        }

        if (longLen >= 100) {
            const stubCount = Math.min(5, Math.max(1, Math.floor(longLen / 210)));
            for (let k = 0; k < stubCount; k++) {
                const s = seedBase + k * 59;
                const roll = getHash(s, 31, 100);
                if (roll >= 58) continue;

                const side = getHash(s, 37, 2) === 0 ? -1 : 1;
                const isHeavy = roll < 14;
                const asset = isHeavy ? 'balken2' : 'balken1';
                const thick = isHeavy
                    ? 48 + getHash(s, 47, 18)
                    : 12 + getHash(s, 47, 24);
                const reach = isHeavy
                    ? 55 + getHash(s, 41, 55)
                    : 32 + getHash(s, 41, 48);
                const pos = ((k + 0.5) / stubCount) * longLen - thick / 2;

                const beam = isHoriz
                    ? {
                        x: Math.max(w.x, Math.min(w.x + w.width - thick, w.x + pos)),
                        y: side < 0 ? w.y - reach : w.y + w.height,
                        w: thick, h: reach,
                        asset, horizontal: false, depth: OVERHEAD_DEPTH_HIGH, layer: 2
                    }
                    : {
                        x: side < 0 ? w.x - reach : w.x + w.width,
                        y: Math.max(w.y, Math.min(w.y + w.height - thick, w.y + pos)),
                        w: reach, h: thick,
                        asset, horizontal: true, depth: OVERHEAD_DEPTH_HIGH, layer: 2
                    };

                overheadItems.push(beam);
                beams.push(beam);
            }
        }

        if (longLen >= 220 && getHash(seedBase, 51, 100) < 12) {
            const side = getHash(seedBase, 53, 2) === 0 ? -1 : 1;
            const size = 115 + getHash(seedBase, 57, 45);
            const along = size * 0.5 + (getHash(seedBase, 59, 100) / 100) * Math.max(1, longLen - size);
            const vx = isHoriz
                ? w.x + along - size / 2
                : (side < 0 ? w.x - size * 0.55 : w.x + w.width - size * 0.45);
            const vy = isHoriz
                ? (side < 0 ? w.y - size * 0.55 : w.y + w.height - size * 0.45)
                : w.y + along - size / 2;
            const vcx = vx + size / 2;
            const vcy = vy + size / 2;
            const tooClose = ventilators.some(v => Math.hypot(v.cx - vcx, v.cy - vcy) < 450);
            if (!tooClose) {
                ventilators.push({ cx: vcx, cy: vcy });
                overheadItems.push({
                    x: vx, y: vy, w: size, h: size,
                    asset: 'ventilator', depth: OVERHEAD_DEPTH_HIGH, layer: 4
                });
            }
        }

        for (let j = 0; j < highWalls.length; j++) {
            if (i === j) continue;
            const o = highWalls[j];

            const gapX = o.x - (w.x + w.width);
            if (gapX >= 80 && gapX <= 750) {
                const ovStart = Math.max(w.y, o.y);
                const ovEnd = Math.min(w.y + w.height, o.y + o.height);
                const ovLen = ovEnd - ovStart;
                if (ovLen >= 50) {
                    const count = Math.min(6, Math.max(1, Math.floor(ovLen / spanStep)));
                    for (let k = 0; k < count; k++) {
                        const s = seedBase + j * 53 + k * 97;
                        const roll = getHash(s, 61, 100);
                        if (roll >= 82) continue;

                        const segPos = ovStart + ((k + 0.5) / count) * ovLen;
                        if (roll < 20 && gapX <= 520) {
                            const asset = getHash(s, 63, 2) === 0 ? 'gitter1' : 'gitter2';
                            const thick = 48 + getHash(s, 67, 64);
                            overheadItems.push({
                                x: w.x + w.width, y: segPos - thick / 2,
                                w: gapX, h: thick,
                                asset, tile2d: true, depth: OVERHEAD_DEPTH_HIGH, layer: 0
                            });
                        } else if (roll < 26 && gapX <= 480) {
                            const y1 = getHash(s, 69, 2) === 0 ? ovStart : ovEnd;
                            const y2 = getHash(s, 71, 2) === 0 ? ovStart : ovEnd;
                            addCable(w.x + w.width - 6, y1, o.x + 6, y2, s);
                        } else {
                            const isHeavy = roll >= 64;
                            const asset = isHeavy ? 'balken2' : 'balken1';
                            const thick = isHeavy
                                ? 48 + getHash(s, 67, 24)
                                : 14 + getHash(s, 67, 26);
                            const beam = {
                                x: w.x + w.width, y: segPos - thick / 2,
                                w: gapX, h: thick,
                                asset, horizontal: true, depth: OVERHEAD_DEPTH_HIGH, layer: 2
                            };
                            overheadItems.push(beam);
                            beams.push(beam);
                        }
                    }
                }
            }

            const gapY = o.y - (w.y + w.height);
            if (gapY >= 80 && gapY <= 750) {
                const ovStart = Math.max(w.x, o.x);
                const ovEnd = Math.min(w.x + w.width, o.x + o.width);
                const ovLen = ovEnd - ovStart;
                if (ovLen >= 50) {
                    const count = Math.min(6, Math.max(1, Math.floor(ovLen / spanStep)));
                    for (let k = 0; k < count; k++) {
                        const s = seedBase + j * 79 + k * 113;
                        const roll = getHash(s, 83, 100);
                        if (roll >= 82) continue;

                        const segPos = ovStart + ((k + 0.5) / count) * ovLen;
                        if (roll < 20 && gapY <= 520) {
                            const asset = getHash(s, 85, 2) === 0 ? 'gitter1' : 'gitter2';
                            const thick = 48 + getHash(s, 89, 64);
                            overheadItems.push({
                                x: segPos - thick / 2, y: w.y + w.height,
                                w: thick, h: gapY,
                                asset, tile2d: true, depth: OVERHEAD_DEPTH_HIGH, layer: 0
                            });
                        } else if (roll < 26 && gapY <= 480) {
                            const x1 = getHash(s, 91, 2) === 0 ? ovStart : ovEnd;
                            const x2 = getHash(s, 93, 2) === 0 ? ovStart : ovEnd;
                            addCable(x1, w.y + w.height - 6, x2, o.y + 6, s);
                        } else {
                            const isHeavy = roll >= 64;
                            const asset = isHeavy ? 'balken2' : 'balken1';
                            const thick = isHeavy
                                ? 48 + getHash(s, 89, 24)
                                : 14 + getHash(s, 89, 26);
                            const beam = {
                                x: segPos - thick / 2, y: w.y + w.height,
                                w: thick, h: gapY,
                                asset, horizontal: false, depth: OVERHEAD_DEPTH_HIGH, layer: 2
                            };
                            overheadItems.push(beam);
                            beams.push(beam);
                        }
                    }
                }
            }
        }
    }

    const getBeamEnds = b => b.horizontal
        ? [{ x: b.x, y: b.y + b.h * 0.5 }, { x: b.x + b.w, y: b.y + b.h * 0.5 }]
        : [{ x: b.x + b.w * 0.5, y: b.y }, { x: b.x + b.w * 0.5, y: b.y + b.h }];

    for (let i = 0; i < beams.length; i++) {
        const endsA = getBeamEnds(beams[i]);
        let addedForBeam = false;

        for (let j = i + 1; j < beams.length && !addedForBeam; j++) {
            const s = Math.floor(beams[i].x) * 13 + Math.floor(beams[i].y) * 29 + i * 71 + j * 131;
            if (getHash(s, 107, 100) >= 14) continue;

            const endsB = getBeamEnds(beams[j]);
            for (const pA of endsA) {
                for (const pB of endsB) {
                    const dist = Math.hypot(pB.x - pA.x, pB.y - pA.y);
                    if (dist < 120 || dist > 420) continue;
                    if (addCable(pA.x, pA.y, pB.x, pB.y, s)) {
                        addedForBeam = true;
                        break;
                    }
                }
                if (addedForBeam) break;
            }
        }
    }

    for (const w of walls) {
        if (w.type === 'metal_bars') {
            overheadItems.push({
                x: w.x, y: w.y, w: w.width, h: w.height,
                depth: OVERHEAD_DEPTH_MAIN, layer: 3
            });
        }
    }

    overheadItems.sort((a, b) => (a.layer || 0) - (b.layer || 0));
}

export function drawOverhead(ctx, canvas) {
    const mapKey = `${state.currentMapName || ''}|${currentMapWidth}x${currentMapHeight}|${walls.length}`;
    if (cachedOverheadKey !== mapKey) {
        buildOverheadStructures();
        cachedOverheadKey = mapKey;
    }
    if (overheadItems.length === 0) return;

    const sw = canvas.width;
    const sh = canvas.height;
    if (overheadCanvas.width !== sw || overheadCanvas.height !== sh) {
        overheadCanvas.width = sw;
        overheadCanvas.height = sh;
    }

    overheadCtx.imageSmoothingEnabled = false;
    overheadCtx.globalCompositeOperation = 'source-over';
    overheadCtx.clearRect(0, 0, sw, sh);
    overheadCtx.fillStyle = OVERHEAD_COLOR_FILL;

    const halfW = sw / 2;
    const halfH = sh / 2;
    const camCX = camera.x + halfW;
    const camCY = camera.y + halfH;
    const pMult = (state.gameStarted && !state.isDead) ? (camera.perspectiveMult ?? 1) : 1;

    for (const item of overheadItems) {
        const scale = 1 + (item.depth || OVERHEAD_DEPTH_MAIN) * pMult;

        if (item.isCable) {
            const x1 = item.x1 !== undefined ? item.x1 : item.x;
            const y1 = item.y1 !== undefined ? item.y1 : (item.y + (item.h || 0) * 0.5);
            const x2 = item.x2 !== undefined ? item.x2 : (item.x + (item.w || 0));
            const y2 = item.y2 !== undefined ? item.y2 : (item.y + (item.h || 0) * 0.5);

            const sx1 = Math.round((x1 - camCX) * scale + halfW);
            const sy1 = Math.round((y1 - camCY) * scale + halfH);
            const sx2 = Math.round((x2 - camCX) * scale + halfW);
            const sy2 = Math.round((y2 - camCY) * scale + halfH);
            const len = Math.hypot(sx2 - sx1, sy2 - sy1);
            if (len < 2) continue;

            const th = Math.max(14, Math.min(len * 0.45, Math.round((item.thickness || 52) * scale)));
            if (Math.max(sx1, sx2) + th < 0 || Math.min(sx1, sx2) - th > sw ||
                Math.max(sy1, sy2) + th < 0 || Math.min(sy1, sy2) - th > sh) {
                continue;
            }

            const tex = getDarkenedOverheadAsset(item.asset);
            if (!tex) continue;

            overheadCtx.save();
            overheadCtx.translate(sx1, sy1);
            overheadCtx.rotate(Math.atan2(sy2 - sy1, sx2 - sx1));
            if (item.flipY) overheadCtx.scale(1, -1);
            overheadCtx.drawImage(tex, 0, -th / 2, len, th);
            overheadCtx.restore();
            continue;
        }

        const sx1 = Math.round((item.x - camCX) * scale + halfW);
        const sy1 = Math.round((item.y - camCY) * scale + halfH);
        const sx2 = Math.round((item.x + item.w - camCX) * scale + halfW);
        const sy2 = Math.round((item.y + item.h - camCY) * scale + halfH);

        if (sx2 < 0 || sx1 > sw || sy2 < 0 || sy1 > sh) continue;

        const rw = sx2 - sx1;
        const rh = sy2 - sy1;
        if (rw <= 0 || rh <= 0) continue;

        const tex = item.asset ? getDarkenedOverheadAsset(item.asset) : null;
        if (!tex) {
            overheadCtx.fillRect(sx1, sy1, rw, rh);
            continue;
        }

        if (item.asset === 'ventilator') {
            overheadCtx.drawImage(tex, sx1, sy1, rw, rh);
            continue;
        }

        if (item.tile2d) {
            const tileH = Math.max(12, Math.round(OVERHEAD_GRID_TILE * scale));
            const tileW = Math.max(12, Math.round(tileH * (tex.width / tex.height)));
            const vx1 = Math.max(0, sx1);
            const vy1 = Math.max(0, sy1);
            const vx2 = Math.min(sw, sx2);
            const vy2 = Math.min(sh, sy2);
            if (vx2 <= vx1 || vy2 <= vy1) continue;

            const startX = sx1 + Math.floor((vx1 - sx1) / tileW) * tileW;
            const startY = sy1 + Math.floor((vy1 - sy1) / tileH) * tileH;

            overheadCtx.save();
            overheadCtx.beginPath();
            overheadCtx.rect(vx1, vy1, vx2 - vx1, vy2 - vy1);
            overheadCtx.clip();
            for (let x = startX; x < vx2; x += tileW) {
                for (let y = startY; y < vy2; y += tileH) {
                    overheadCtx.drawImage(tex, x, y, tileW + 1, tileH + 1);
                }
            }
            overheadCtx.restore();
            continue;
        }

        const ratio = tex.width / tex.height;
        if (item.horizontal) {
            const tileW = Math.max(8, Math.round(rh * ratio));
            const visStart = Math.max(0, -sx1);
            const visEnd = Math.min(rw, sw - sx1);
            let offset = visStart;

            while (offset < visEnd) {
                const tileOffset = offset % tileW;
                const drawW = Math.min(tileW - tileOffset, visEnd - offset);
                if (drawW <= 0.1) break;
                const srcX = (tileOffset / tileW) * tex.width;
                const srcW = (drawW / tileW) * tex.width;
                overheadCtx.drawImage(tex, srcX, 0, srcW, tex.height, sx1 + offset, sy1, drawW + 1, rh);
                offset += drawW;
            }
        } else {
            const tileLen = Math.max(8, Math.round(rw * ratio));
            const visStart = Math.max(0, -sy1);
            const visEnd = Math.min(rh, sh - sy1);

            overheadCtx.save();
            overheadCtx.translate(sx1 + rw, sy1);
            overheadCtx.rotate(Math.PI / 2);

            let offset = visStart;
            while (offset < visEnd) {
                const tileOffset = offset % tileLen;
                const drawLen = Math.min(tileLen - tileOffset, visEnd - offset);
                if (drawLen <= 0.1) break;
                const srcX = (tileOffset / tileLen) * tex.width;
                const srcW = (drawLen / tileLen) * tex.width;
                overheadCtx.drawImage(tex, srcX, 0, srcW, tex.height, offset, 0, drawLen + 1, rw);
                offset += drawLen;
            }
            overheadCtx.restore();
        }
    }

    if (state.gameStarted && !state.isDead) {
        const px = Math.round(player.x - camera.x);
        const py = Math.round(player.y - camera.y);
        const fadeGrad = overheadCtx.createRadialGradient(
            px, py, OVERHEAD_FADE_INNER,
            px, py, OVERHEAD_FADE_OUTER
        );
        fadeGrad.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
        fadeGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
        fadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        overheadCtx.globalCompositeOperation = 'destination-out';
        overheadCtx.fillStyle = fadeGrad;
        overheadCtx.beginPath();
        overheadCtx.arc(px, py, OVERHEAD_FADE_OUTER, 0, Math.PI * 2);
        overheadCtx.fill();
    }

    ctx.save();
    ctx.globalAlpha = OVERHEAD_ALPHA;
    ctx.drawImage(overheadCanvas, Math.round(camera.x), Math.round(camera.y));
    ctx.restore();
}
