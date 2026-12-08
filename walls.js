// walls.js
import { MAPS } from './maps.js';
import { state } from './state.js'; 
import { assets } from './assets.js';

const BARS_STRIP_THICKNESS = 12;
const C4_SCALE = 2;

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