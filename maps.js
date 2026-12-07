// maps.js
export const MAPS = {
    'sewer': {
        width: 3000, height: 2000,
        backgroundColor: "#1a221f", gridColor: "rgba(10, 15, 12, 0.6)",
        puddles: [{x: 200, y: 300, w: 400, h: 200}, {x: 1500, y: 800, w: 300, h: 500}, {x: 800, y: 1400, w: 500, h: 150}],
        elevations: [{ x: 300, y: 700, width: 350, height: 500 }],
        walls: [
            { x: 0, y: 0, width: 3000, height: 50, isLow: false }, { x: 0, y: 1950, width: 3000, height: 50, isLow: false },
            { x: 0, y: 0, width: 50, height: 2000, isLow: false }, { x: 2950, y: 0, width: 50, height: 2000, isLow: false },
            { x: 500, y: 300, width: 50, height: 400, isLow: false }, { x: 500, y: 1300, width: 50, height: 400, isLow: false },
            { x: 2450, y: 300, width: 50, height: 400, isLow: false }, { x: 2450, y: 1300, width: 50, height: 400, isLow: false },
            { x: 1200, y: 800, width: 150, height: 50, isLow: false }, { x: 1350, y: 800, width: 150, height: 50, isLow: false, type: 'window', hp: 50, isBroken: false }, 
            { x: 1500, y: 800, width: 150, height: 50, isLow: false, type: 'metal_bars' }, { x: 1650, y: 800, width: 150, height: 50, isLow: false, type: 'window', hp: 50, isBroken: false }, 
            { x: 1800, y: 800, width: 150, height: 50, isLow: false }, { x: 1200, y: 1150, width: 200, height: 50, isLow: false },
            { x: 1400, y: 1150, width: 300, height: 50, isLow: false, type: 'metal_bars' }, { x: 1700, y: 1150, width: 200, height: 50, isLow: false },
            { x: 425, y: 900, width: 100, height: 50, isLow: true, elevation: 1 },
            { x: 800, y: 600, width: 100, height: 100, isLow: true }, { x: 2100, y: 600, width: 100, height: 100, isLow: true },
            { x: 800, y: 1300, width: 100, height: 100, isLow: true }, { x: 2100, y: 1300, width: 100, height: 100, isLow: true },
            { x: 1450, y: 950, width: 100, height: 100, isLow: true }
        ],
        // NEU: Test-Tür für die Sewer Map
        doors: [
            { 
                id: 'door_1', 
                x: 1000, y: 500,      // Position des Scharniers
                width: 120,           // Länge der Tür
                thickness: 15,        // Dicke der Tür
                closedAngle: 0,       // Winkel, wenn Tür zu (0 = waagerecht nach rechts)
                openAngle: -Math.PI/2,// Winkel, wenn Tür offen (-90 Grad = nach oben geklappt)
                isOpen: false,        // Startet geschlossen
                isLocked: false       // Kann vorerst immer geöffnet werden
            }
        ],
        spawns: { red: [{x: 200, y: 1000}, {x: 200, y: 500}, {x: 200, y: 1500}], blue: [{x: 2800, y: 1000}, {x: 2800, y: 500}, {x: 2800, y: 1500}], ffa: [{x: 1500, y: 200}, {x: 1500, y: 1800}, {x: 300, y: 300}, {x: 2700, y: 1700}] },
        interactables: [{ id: 'term_A', type: 'terminal', x: 1500, y: 1000, radius: 40, color: '#f39c12', label: 'UPLINK ALPHA' }]
    },
    'shooting_range': {
        width: 2000, height: 1200, backgroundColor: "#1e272e", gridColor: "rgba(255, 255, 255, 0.05)", puddles: [], elevations: [],
        walls: [
            { x: 0, y: 0, width: 2000, height: 50, isLow: false }, { x: 0, y: 1150, width: 2000, height: 50, isLow: false },
            { x: 0, y: 0, width: 50, height: 1200, isLow: false }, { x: 1950, y: 0, width: 50, height: 1200, isLow: false },
            { x: 400, y: 200, width: 10, height: 200, isLow: false }, { x: 800, y: 200, width: 40, height: 200, isLow: false },
            { x: 1200, y: 200, width: 100, height: 200, isLow: false }, { x: 1600, y: 200, width: 200, height: 200, isLow: false },
            { x: 600, y: 800, width: 150, height: 50, isLow: true }, { x: 1000, y: 800, width: 150, height: 50, isLow: true },
            { x: 1400, y: 800, width: 50, height: 150, isLow: false }
        ],
        spawns: { red: [{x: 200, y: 600}], blue: [{x: 200, y: 800}], ffa: [{x: 200, y: 400}, {x: 200, y: 600}, {x: 200, y: 800}, {x: 200, y: 1000}] },
        interactables: [{ id: 'btn_reset', type: 'button', x: 200, y: 200, radius: 25, color: '#e74c3c', label: 'RESET DUMMIES' }]
    },
    'knockout_1': {
        width: 2240, height: 2240,
        backgroundColor: "#1a221f", gridColor: "rgba(10, 15, 12, 0.6)",
        puddles: [],
        elevations: [
            { x: 1601, y: 1358, width: 320, height: 562 },
            { x: 319, y: 320, width: 320, height: 562 }
        ],
        walls: [
            { x: 0, y: 1920, width: 1441, height: 80, isLow: false },
            { x: 1601, y: 1920, width: 320, height: 80, isLow: false },
            { x: 240, y: 1119, width: 80, height: 400, isLow: false },
            { x: 240, y: 1759, width: 80, height: 161, isLow: false },
            { x: 1921, y: 1119, width: 79, height: 881, isLow: false },
            { x: 320, y: 1319, width: 80, height: 39, isLow: false },
            { x: 400, y: 878, width: 40, height: 81, isLow: false },
            { x: 559, y: 1319, width: 121, height: 39, isLow: false },
            { x: 400, y: 959, width: 280, height: 40, isLow: false },
            { x: 680, y: 799, width: 41, height: 240, isLow: false },
            { x: 680, y: 1199, width: 41, height: 241, isLow: false },
            { x: 720, y: 1398, width: 80, height: 42, isLow: false },
            { x: 881, y: 1398, width: 240, height: 42, isLow: false },
            { x: 1201, y: 1398, width: 319, height: 42, isLow: false },
            { x: 1362, y: 1239, width: 24, height: 159, isLow: false },
            { x: 883, y: 1440, width: 24, height: 159, isLow: false },
            { x: 843, y: 1576, width: 40, height: 23, isLow: false },
            { x: 799, y: 240, width: 1441, height: 80, isLow: false },
            { x: 319, y: 240, width: 320, height: 80, isLow: false },
            { x: 1920, y: 721, width: 80, height: 400, isLow: false },
            { x: 1920, y: 320, width: 80, height: 161, isLow: false },
            { x: 240, y: 240, width: 79, height: 881, isLow: false },
            { x: 1840, y: 882, width: 80, height: 39, isLow: false },
            { x: 1800, y: 1281, width: 40, height: 81, isLow: false },
            { x: 1560, y: 882, width: 121, height: 39, isLow: false },
            { x: 1560, y: 1241, width: 280, height: 40, isLow: false },
            { x: 1519, y: 1201, width: 41, height: 240, isLow: false },
            { x: 1519, y: 800, width: 41, height: 241, isLow: false },
            { x: 1440, y: 800, width: 80, height: 42, isLow: false },
            { x: 1119, y: 800, width: 240, height: 42, isLow: false },
            { x: 720, y: 800, width: 319, height: 42, isLow: false },
            { x: 854, y: 842, width: 24, height: 159, isLow: false },
            { x: 1333, y: 641, width: 24, height: 159, isLow: false },
            { x: 1357, y: 641, width: 40, height: 23, isLow: false },
            { x: 1265, y: 1158, width: 15, height: 41, isLow: false },
            { x: 960, y: 1041, width: 15, height: 41, isLow: false },

            { x: 480, y: 1759, width: 79, height: 81, isLow: true },
            { x: 1015, y: 1641, width: 40, height: 79, isLow: true },
            { x: 520, y: 1158, width: 79, height: 81, isLow: true },
            { x: 856, y: 1192, width: 159, height: 15, isLow: true },
            { x: 999, y: 1207, width: 16, height: 72, isLow: true },
            { x: 1265, y: 1199, width: 15, height: 40, isLow: true },
            { x: 1265, y: 1119, width: 15, height: 39, isLow: true },
            { x: 1681, y: 400, width: 79, height: 81, isLow: true },
            { x: 1185, y: 520, width: 40, height: 79, isLow: true },
            { x: 1641, y: 1001, width: 79, height: 81, isLow: true },
            { x: 1225, y: 1033, width: 159, height: 15, isLow: true },
            { x: 1225, y: 961, width: 16, height: 72, isLow: true },
            { x: 960, y: 1001, width: 15, height: 40, isLow: true },
            { x: 960, y: 1082, width: 15, height: 39, isLow: true },

            { x: 1601, y: 1358, width: 16, height: 562, isLow: true, elevation: 1 },
            { x: 1601, y: 1358, width: 240, height: 19, isLow: true, elevation: 1 },
            { x: 623, y: 320, width: 16, height: 562, isLow: true, elevation: 1 },
            { x: 399, y: 863, width: 240, height: 19, isLow: true, elevation: 1 },

            { x: 259, y: 1519, width: 41, height: 161, isLow: false, type: 'window', hp: 50, isBroken: false },
            { x: 800, y: 1398, width: 81, height: 42, isLow: false, type: 'window', hp: 50, isBroken: false },
            { x: 1940, y: 560, width: 41, height: 160, isLow: false, type: 'window', hp: 50, isBroken: false },
            { x: 1359, y: 761, width: 81, height: 42, isLow: false, type: 'window', hp: 50, isBroken: false },

            { x: 259, y: 1680, width: 41, height: 79, isLow: false, type: 'metal_bars' },
            { x: 1121, y: 1398, width: 80, height: 42, isLow: false, type: 'metal_bars' },
            { x: 1940, y: 481, width: 41, height: 79, isLow: false, type: 'metal_bars' },
            { x: 1039, y: 762, width: 80, height: 42, isLow: false, type: 'metal_bars' }
        ],
        spawns: {
            red: [{x: 1700, y: 2200}, {x: 1800, y: 2200}, {x: 1900, y: 2200}],
            blue: [{x: 340, y: 40}, {x: 440, y: 40}, {x: 540, y: 40}],
            ffa: [{x: 1800, y: 2200}, {x: 440, y: 40}, {x: 1120, y: 1120}, {x: 1500, y: 1700}, {x: 700, y: 500}]
        },
        interactables: []
    }
};