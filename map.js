// map.js
import { currentMapWidth, currentMapHeight, puddles, mapTheme, walls } from './walls.js';
import { assets } from './assets.js';
import { camera } from './camera.js';
import { player } from './player.js';
import { state } from './state.js';

const waterBufferCanvas = document.createElement('canvas');
const waterBufferCtx = waterBufferCanvas.getContext('2d');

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

function drawWallEdgeDetails(ctx, w, tileSize, detailImages, sw, sh) {
    const underWall = tileSize * DETAIL_WALL_UNDER;
    const maxDist = tileSize * DETAIL_WALL_SPREAD;
    const pad = maxDist + tileSize;

    const edges = [
        { x: w.x, y: w.y, len: w.width, horizontal: true, nx: 0, ny: -1, angle: -Math.PI / 2 },
        { x: w.x, y: w.y + w.height, len: w.width, horizontal: true, nx: 0, ny: 1, angle: Math.PI / 2 },
        { x: w.x, y: w.y, len: w.height, horizontal: false, nx: -1, ny: 0, angle: Math.PI },
        { x: w.x + w.width, y: w.y, len: w.height, horizontal: false, nx: 1, ny: 0, angle: 0 }
    ];

    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
        const edge = edges[eIdx];
        let visStart;
        let visEnd;

        if (edge.horizontal) {
            if (edge.y + pad < camera.y || edge.y - pad > camera.y + sh) continue;
            visStart = Math.max(0, camera.x - pad - edge.x);
            visEnd = Math.min(edge.len, camera.x + sw + pad - edge.x);
        } else {
            if (edge.x + pad < camera.x || edge.x - pad > camera.x + sw) continue;
            visStart = Math.max(0, camera.y - pad - edge.y);
            visEnd = Math.min(edge.len, camera.y + sh + pad - edge.y);
        }
        if (visEnd <= visStart) continue;

        const startIdx = Math.floor(visStart / DETAIL_WALL_STEP);
        const endIdx = Math.ceil(visEnd / DETAIL_WALL_STEP);
        const edgeSeed = Math.floor(w.x) * 13 + Math.floor(w.y) * 31 + eIdx * 997;

        for (let i = startIdx; i <= endIdx; i++) {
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

function drawBaseStrip(ctx, x, y, width, height, tileSize, baseImages, sw, sh) {
    const x1 = Math.max(0, x);
    const y1 = Math.max(0, y);
    const x2 = Math.min(currentMapWidth, x + width);
    const y2 = Math.min(currentMapHeight, y + height);
    if (x2 <= x1 || y2 <= y1) return;

    if (x2 < camera.x || x1 > camera.x + sw || y2 < camera.y || y1 > camera.y + sh) return;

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

    const tileSize = midImages[0].width * 4;

    const startCol = Math.floor(camera.x / tileSize);
    const endCol = startCol + Math.ceil(sw / tileSize) + 1;
    const startRow = Math.floor(camera.y / tileSize);
    const endRow = startRow + Math.ceil(sh / tileSize) + 1;

    // LAYER 1: MID-TILES (Basisfläche)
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

    // LAYER 2: BASE-TILES (Direkt bündig an den Wänden, einheitlich ausgerichtet)
    const visibleWalls = walls.filter(w =>
        w.x < camera.x + sw + tileSize && w.x + w.width > camera.x - tileSize &&
        w.y < camera.y + sh + tileSize && w.y + w.height > camera.y - tileSize
    );

    for (const w of visibleWalls) {
        drawBaseStrip(ctx, w.x, w.y - tileSize, w.width, tileSize, tileSize, baseImages, sw, sh);
        drawBaseStrip(ctx, w.x, w.y + w.height, w.width, tileSize, tileSize, baseImages, sw, sh);
        drawBaseStrip(ctx, w.x - tileSize, w.y, tileSize, w.height, tileSize, baseImages, sw, sh);
        drawBaseStrip(ctx, w.x + w.width, w.y, tileSize, w.height, tileSize, baseImages, sw, sh);

        drawBaseStrip(ctx, w.x - tileSize, w.y - tileSize, tileSize, tileSize, tileSize, baseImages, sw, sh);
        drawBaseStrip(ctx, w.x + w.width, w.y - tileSize, tileSize, tileSize, tileSize, baseImages, sw, sh);
        drawBaseStrip(ctx, w.x - tileSize, w.y + w.height, tileSize, tileSize, tileSize, baseImages, sw, sh);
        drawBaseStrip(ctx, w.x + w.width, w.y + w.height, tileSize, tileSize, tileSize, baseImages, sw, sh);
    }

    // LAYER 2.5: BODEN-DETAILS (Sehr selten frei, gehäuft & nach außen gerichtet an Wänden)
    for (let c = startCol; c <= endCol; c++) {
        for (let r = startRow; r <= endRow; r++) {
            const drawX = c * tileSize;
            const drawY = r * tileSize;
            if (drawX < -tileSize || drawX > currentMapWidth || drawY < -tileSize || drawY > currentMapHeight) continue;

            if (getHash(c + 7000, r + 7000, 1000) / 1000 < DETAIL_CHANCE_OPEN) {
                const img = detailImages[pickDetailIndex(c + 8000, r + 8000)];
                const angle = getHash(c + 9000, r + 9000, 4) * (Math.PI / 2);
                const dw = img.width * 4;
                const dh = img.height * 4;

                ctx.save();
                ctx.translate(Math.round(drawX + tileSize / 2), Math.round(drawY + tileSize / 2));
                ctx.rotate(angle);
                ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
                ctx.restore();
            }
        }
    }

    for (const w of visibleWalls) {
        drawWallEdgeDetails(ctx, w, tileSize, detailImages, sw, sh);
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
