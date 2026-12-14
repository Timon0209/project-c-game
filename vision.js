import { smokeClouds } from './grenades.js';
import { state } from './state.js';
import { pointInPolygon } from './utils.js';

const fogCanvas = document.createElement('canvas');
const fogCtx = fogCanvas.getContext('2d');

const VISION_RADIUS = 1200;
const SHADOW_PARALLAX_DEPTH = 1;
const SHADOW_GRAD_START_RATIO = 0.1;
const SHADOW_GRAD_END_RATIO = 1.0;
const SHADOW_GRAD_STEPS = 20;
let lastVisionPolygon = [];
let lastVisionOrigin = { x: 0, y: 0 };

export function isInVision(x, y) {
    if (lastVisionPolygon.length < 3) return false;
    if (Math.hypot(x - lastVisionOrigin.x, y - lastVisionOrigin.y) > VISION_RADIUS) return false;
    return pointInPolygon(x, y, lastVisionPolygon);
}

export function getVisionPolygon() {
    return lastVisionPolygon;
}

export function drawVision(ctx, player, walls, camera, canvas) {
    if (fogCanvas.width !== canvas.width || fogCanvas.height !== canvas.height) {
        fogCanvas.width = canvas.width;
        fogCanvas.height = canvas.height;
    }
    const segments = [];
    const pointsOfInterest = [];

    const boxSize = 2500; 
    const bounds = {
        minX: player.x - boxSize,
        minY: player.y - boxSize,
        maxX: player.x + boxSize,
        maxY: player.y + boxSize
    };

    segments.push({ a: { x: bounds.minX, y: bounds.minY }, b: { x: bounds.maxX, y: bounds.minY } });
    segments.push({ a: { x: bounds.maxX, y: bounds.minY }, b: { x: bounds.maxX, y: bounds.maxY } });
    segments.push({ a: { x: bounds.maxX, y: bounds.maxY }, b: { x: bounds.minX, y: bounds.maxY } });
    segments.push({ a: { x: bounds.minX, y: bounds.maxY }, b: { x: bounds.minX, y: bounds.minY } });

    pointsOfInterest.push(
        { x: bounds.minX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.maxY }
    );

    for (const w of walls) {
        if (w.isLow || w.type === 'window' || w.type === 'metal_bars') continue;
        if (w.x > bounds.maxX || w.x + w.width < bounds.minX || w.y > bounds.maxY || w.y + w.height < bounds.minY) continue;

        const corners = [
            { x: w.x, y: w.y },
            { x: w.x + w.width, y: w.y },
            { x: w.x + w.width, y: w.y + w.height },
            { x: w.x, y: w.y + w.height }
        ];

        segments.push({ a: corners[0], b: corners[1] });
        segments.push({ a: corners[1], b: corners[2] });
        segments.push({ a: corners[2], b: corners[3] });
        segments.push({ a: corners[3], b: corners[0] });

        pointsOfInterest.push(...corners);
    }

    // NEU: Türen werfen dynamische Schatten, je nachdem in welchem Winkel sie gerade stehen
    for (const id in state.doors) {
        const d = state.doors[id];
        if (d.currentAngle === undefined) continue;

        const perp = d.currentAngle + Math.PI / 2;
        const lX = Math.cos(d.currentAngle) * d.width;
        const lY = Math.sin(d.currentAngle) * d.width;
        const tX = Math.cos(perp) * (d.thickness / 2);
        const tY = Math.sin(perp) * (d.thickness / 2);

        const corners = [
            { x: d.x + tX, y: d.y + tY },
            { x: d.x - tX, y: d.y - tY },
            { x: d.x + lX - tX, y: d.y + lY - tY },
            { x: d.x + lX + tX, y: d.y + lY + tY }
        ];

        segments.push({ a: corners[0], b: corners[1] });
        segments.push({ a: corners[1], b: corners[2] });
        segments.push({ a: corners[2], b: corners[3] });
        segments.push({ a: corners[3], b: corners[0] });

        pointsOfInterest.push(...corners);
    }

    for (const s of smokeClouds) {
        if (!s.polygon || s.polygon.length === 0) continue;
        for (let j = 0; j < s.polygon.length; j++) {
            const p1 = s.polygon[j];
            const p2 = s.polygon[(j + 1) % s.polygon.length];
            segments.push({ a: { x: p1.x, y: p1.y }, b: { x: p2.x, y: p2.y } });
            pointsOfInterest.push(p1);
        }
    }

    const uniqueAngles = [];
    for (const pt of pointsOfInterest) {
        const angle = Math.atan2(pt.y - player.y, pt.x - player.x);
        uniqueAngles.push(angle - 0.00001, angle, angle + 0.00001);
    }

    uniqueAngles.sort((a, b) => a - b);

    const polygonPoints = [];
    for (let i = 0; i < uniqueAngles.length; i++) {
        const angle = uniqueAngles[i];
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);

        let closestDist = Infinity;
        let closestPt = null;

        for (const seg of segments) {
            const r_px = player.x; const r_py = player.y;
            const r_dx = dx; const r_dy = dy;
            const s_px = seg.a.x; const s_py = seg.a.y;
            const s_dx = seg.b.x - seg.a.x; const s_dy = seg.b.y - seg.a.y;

            const T2 = r_dx * s_dy - r_dy * s_dx;
            if (T2 === 0) continue; 

            const T1 = (s_px - r_px) * s_dy - (s_py - r_py) * s_dx;
            const U1 = (s_px - r_px) * r_dy - (s_py - r_py) * r_dx;

            const t = T1 / T2;
            const u = U1 / T2;

            if (t > 0 && t < closestDist && u >= 0 && u <= 1) {
                closestDist = t;
                closestPt = { x: r_px + r_dx * t, y: r_py + r_dy * t };
            }
        }
        if (closestPt) polygonPoints.push(closestPt);
    }
lastVisionPolygon = polygonPoints;
    lastVisionOrigin = { x: player.x, y: player.y };
    fogCtx.globalCompositeOperation = "source-over";
    fogCtx.fillStyle = "#060808";
    fogCtx.fillRect(0, 0, canvas.width, canvas.height);

    if (polygonPoints.length >= 3) {
        const halfW = canvas.width / 2;
        const halfH = canvas.height / 2;
        const pts = polygonPoints.map(p => ({
            dx: (p.x - camera.x) - halfW,
            dy: (p.y - camera.y) - halfH
        }));

        const effectiveDepth = SHADOW_PARALLAX_DEPTH * (camera.perspectiveMult ?? 1);
        const ratioSpan = SHADOW_GRAD_END_RATIO - SHADOW_GRAD_START_RATIO;

        for (let s = SHADOW_GRAD_STEPS - 1; s >= 0; s--) {
            const t = s / SHADOW_GRAD_STEPS;
            const ratio = SHADOW_GRAD_START_RATIO + t * ratioSpan;
            const scale = 1 + effectiveDepth * ratio;
            const eased = t * t;

            const r = Math.round(33 + (6 - 33) * eased);
            const g = Math.round(25 + (8 - 25) * eased);
            const b = Math.round(25 + (8 - 25) * eased);

            fogCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
            fogCtx.beginPath();
            fogCtx.moveTo(halfW + pts[0].dx * scale, halfH + pts[0].dy * scale);
            for (let i = 1; i < pts.length; i++) {
                fogCtx.lineTo(halfW + pts[i].dx * scale, halfH + pts[i].dy * scale);
            }
            fogCtx.closePath();
            fogCtx.fill();
        }
    } else {
        fogCtx.fillStyle = "#211919";
        fogCtx.fillRect(0, 0, canvas.width, canvas.height);
    }

    fogCtx.globalCompositeOperation = "destination-out";

    let acousticGrad = fogCtx.createRadialGradient(
        Math.round(player.x - camera.x), Math.round(player.y - camera.y), 0,
        Math.round(player.x - camera.x), Math.round(player.y - camera.y), 150
    );
    acousticGrad.addColorStop(0, "rgba(255, 255, 255, 1)");
    acousticGrad.addColorStop(0.8, "rgba(255, 255, 255, 0.4)");
    acousticGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

    fogCtx.fillStyle = acousticGrad;
    fogCtx.beginPath();
    fogCtx.arc(Math.round(player.x - camera.x), Math.round(player.y - camera.y), 150, 0, Math.PI * 2);
    fogCtx.fill();

    let visionGrad = fogCtx.createRadialGradient(
        Math.round(player.x - camera.x), Math.round(player.y - camera.y), 0,
        Math.round(player.x - camera.x), Math.round(player.y - camera.y), VISION_RADIUS
    );
    visionGrad.addColorStop(0, "rgba(255, 255, 255, 1)");
    visionGrad.addColorStop(0.7, "rgba(255, 255, 255, 0.9)");
    visionGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

    fogCtx.fillStyle = visionGrad;
    if (polygonPoints.length > 0) {
        fogCtx.beginPath();
        fogCtx.moveTo(polygonPoints[0].x - camera.x, polygonPoints[0].y - camera.y);
        for (let i = 1; i < polygonPoints.length; i++) {
            fogCtx.lineTo(polygonPoints[i].x - camera.x, polygonPoints[i].y - camera.y);
        }
        fogCtx.closePath();
        fogCtx.fill();
    }

    ctx.drawImage(fogCanvas, camera.x, camera.y);

    if (polygonPoints.length > 0) {
        ctx.save();
        ctx.strokeStyle = "#1a1414";
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(polygonPoints[0].x, polygonPoints[0].y);
        for (let i = 1; i < polygonPoints.length; i++) {
            ctx.lineTo(polygonPoints[i].x, polygonPoints[i].y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
    }
}