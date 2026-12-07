const express = require('express'); const http = require('http'); const { Server } = require('socket.io');
const app = express(); const server = http.createServer(app); const io = new Server(server); app.use(express.static(__dirname));

const MATCH_TIME = 120; 
const BOMB_TIME = 40;   
const SCORE_LIMIT = 50; 

const createMatch = () => ({ 
    state: 'waiting', timeRemaining: MATCH_TIME, scoreRed: 0, scoreBlue: 0, winner: null, round: 1,
    isSabotageActive: false, sabotageTimer: 0, activeZoneIndex: -1,
    bomb: { carrierId: null, isDropped: false, x: 0, y: 0 } 
});

const rooms = {
    '0001': { id: '0001', mode: 'tdm', map: 'sewer', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0002': { id: '0002', mode: 'knockout', map: 'knockout_1', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0003': { id: '0003', mode: 'tdm', map: 'shooting_range', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0004': { id: '0004', mode: 'ffa', map: 'sewer', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0005': { id: '0005', mode: 'knockout', map: 'sewer', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0006': { id: '0006', mode: 'tdm', map: 'knockout_1', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0007': { id: '0007', mode: 'ffa', map: 'knockout_1', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0008': { id: '0008', mode: 'knockout', map: 'shooting_range', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() },
    '0009': { id: '0009', mode: 'sabotage', map: 'dust', players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: null, match: createMatch() }
};

const STATIC_ROOMS = ['0001', '0002', '0003', '0004', '0005', '0006', '0007', '0008', '0009'];

function spawnDummies(roomId) {
    const dummyPositions = [ { id: 'dummy_10px', x: 450, y: 300, name: 'DUMMY (10px)' }, { id: 'dummy_40px', x: 850, y: 300, name: 'DUMMY (40px)' }, { id: 'dummy_100px', x: 1250, y: 300, name: 'DUMMY (100px)' }, { id: 'dummy_200px', x: 1650, y: 300, name: 'DUMMY (200px)' } ];
    dummyPositions.forEach(d => { rooms[roomId].players[d.id] = { name: d.name, x: d.x, y: d.y, angle: Math.PI / 2, weapon: 'none', isSneaking: false, isSliding: false, shieldDeployed: false, shieldEquipped: false, shieldBroken: false, shieldX: 0, shieldY: 0, shieldAngle: 0, isDead: false, team: 'dummy', hp: 1000, shieldHp: 0, shieldBrokenTime: 0, grappleState: 'idle', grappleX: 0, grappleY: 0, z: 0, kills: 0, deaths: 0, ping: 0, isDummy: true, elevation: 0 }; }); 
}

function endTdmMatch(roomId, winner) { let match = rooms[roomId].match; match.state = 'ended'; match.winner = winner; match.timeRemaining = 10; io.to(roomId).emit('chatMessage', { sender: 'System', text: `MATCH BEENDET. GEWINNER: ${winner.toUpperCase()}`, isSystem: true }); }

function reviveAll(roomId) {
    if (!rooms[roomId]) return;
    for (let id in rooms[roomId].players) {
        let p = rooms[roomId].players[id];
        if (!p.isDummy) { p.hp = 100; p.isDead = false; p.shieldHp = 200; p.shieldBroken = false; }
    }
}

function joinRoomLogic(socket, roomId) {
    if (!rooms[roomId]) { socket.emit('chatMessage', { sender: 'System', text: `ERROR: LOBBY #${roomId} NICHT GEFUNDEN.`, isError: true }); return; }
    if (socket.currentRoom) { 
        const oldRoom = socket.currentRoom;
        socket.leave(oldRoom); 
        if (rooms[oldRoom] && rooms[oldRoom].players[socket.id]) { 
            if (['tdm', 'knockout', 'sabotage'].includes(rooms[oldRoom].mode)) { if (rooms[oldRoom].players[socket.id].team === 'red') rooms[oldRoom].redTeamCount--; else rooms[oldRoom].blueTeamCount--; } 
            delete rooms[oldRoom].players[socket.id]; 
            
            if (rooms[oldRoom].mode === 'sabotage' && rooms[oldRoom].match.bomb.carrierId === socket.id) {
                 rooms[oldRoom].match.bomb.carrierId = null;
                 rooms[oldRoom].match.bomb.isDropped = true;
                 io.to(oldRoom).emit('chatMessage', { sender: 'System', text: `C4 FALLENGELASSEN (SPIELER DISCONNECT)!`, isSystem: true, isWarning: true });
            }

            if (rooms[oldRoom].hostId === socket.id) {
                const remaining = Object.keys(rooms[oldRoom].players).filter(id => !rooms[oldRoom].players[id].isDummy);
                rooms[oldRoom].hostId = remaining.length > 0 ? remaining[0] : null;
                if (rooms[oldRoom].hostId) io.to(rooms[oldRoom].hostId).emit('chatMessage', { sender: 'System', text: `DU BIST JETZT DER HOST. TIPPE /START UM ZU BEGINNEN.`, isSystem: true });
            }
            let realPlayersLeft = Object.values(rooms[oldRoom].players).filter(p => !p.isDummy).length; 
            if (realPlayersLeft === 0 && !STATIC_ROOMS.includes(oldRoom)) delete rooms[oldRoom];
        } 
    }
    socket.currentRoom = roomId; socket.join(roomId); const room = rooms[roomId];
    if (!room.hostId) room.hostId = socket.id;

    let team = 'none'; if (['tdm', 'knockout', 'sabotage'].includes(room.mode)) { if (room.redTeamCount <= room.blueTeamCount) { team = 'red'; room.redTeamCount++; } else { team = 'blue'; room.blueTeamCount++; } }
    
    let startDead = (room.mode === 'sabotage' || room.mode === 'knockout') && room.match.state === 'playing';

    room.players[socket.id] = { name: socket.pName, x: -1000, y: -1000, angle: 0, weapon: 'rifle', isSneaking: false, isSliding: false, shieldDeployed: false, shieldEquipped: false, shieldBroken: false, shieldX: 0, shieldY: 0, shieldAngle: 0, isDead: startDead, team: team, hp: 100, shieldHp: 200, shieldBrokenTime: 0, grappleState: 'idle', grappleX: 0, grappleY: 0, z: 0, kills: 0, deaths: 0, ping: 0, elevation: 0 };
    socket.emit('joinedTeam', { id: roomId, mode: room.mode, team: team, map: room.map, doors: room.doors }); 
    io.to(roomId).emit('chatMessage', { sender: 'System', text: `${socket.pName} IST DER LOBBY BEIGETRETEN.`, isSystem: true });
    
    if (room.hostId === socket.id) { socket.emit('chatMessage', { sender: 'System', text: `DU BIST DER HOST. TIPPE /START UM DAS SPIEL ZU BEGINNEN.`, isSystem: true }); }
}

io.on('connection', (socket) => {
    const unitId = Math.floor(Math.random() * 9000) + 1000; socket.pName = `WCU${unitId}_HOUND`; socket.emit('init', { name: socket.pName });
    socket.on('requestLobbyList', () => { const list = Object.keys(rooms).map(id => { const r = rooms[id]; let realPlayers = Object.values(r.players).filter(p => !p.isDummy).length; return { id: id, mode: r.mode, map: r.map, players: realPlayers, state: r.match.state }; }); socket.emit('lobbyList', list); });
    socket.on('hostRoom', (data) => { 
        const validModes = ['ffa', 'tdm', 'knockout', 'sabotage']; const validMaps = ['sewer', 'shooting_range', 'knockout_1', 'dust']; 
        if (!validModes.includes(data.mode) || !validMaps.includes(data.map)) { socket.emit('chatMessage', { sender: 'System', text: `HOST ERROR: Ungültiger Modus oder Map.`, isError: true }); return; } 
        const roomId = Math.floor(Math.random() * 9000) + 1000 + ""; 
        rooms[roomId] = { id: roomId, mode: data.mode, map: data.map, players: {}, doors: {}, redTeamCount: 0, blueTeamCount: 0, hostId: socket.id, match: createMatch() }; 
        if (data.map === 'shooting_range') spawnDummies(roomId); joinRoomLogic(socket, roomId); 
    });
    socket.on('playerReload', (data) => { const room = socket.roomId; if (room) socket.to(room).emit('enemyReload', { id: socket.id, x: data.x, y: data.y, weapon: data.weapon }); else socket.broadcast.emit('enemyReload', { id: socket.id, x: data.x, y: data.y, weapon: data.weapon }); });
    socket.on('joinRoom', (roomId) => { joinRoomLogic(socket, roomId); });
    
    socket.on('respawn', (data) => { 
        if (socket.currentRoom && rooms[socket.currentRoom].players[socket.id]) { 
            const rm = rooms[socket.currentRoom];
            if ((rm.mode === 'sabotage' || rm.mode === 'knockout') && rm.match.state === 'playing') {
                return;
            }
            const p = rm.players[socket.id]; p.hp = 100; p.isDead = false; p.shieldHp = 200; p.shieldBroken = false; p.x = data.x; p.y = data.y; 
        } 
    });
    
    socket.on('updatePlayer', (data) => { if (socket.currentRoom && rooms[socket.currentRoom].players[socket.id]) { Object.assign(rooms[socket.currentRoom].players[socket.id], data); } });
    socket.on('damageWall', (wallIndex, damage) => { const cr = socket.currentRoom; if (cr) { io.to(cr).emit('wallDamaged', { index: wallIndex, damage: damage }); } });

    // VERBESSERUNG: Tür-Richtung wird gespeichert und übermittelt
    socket.on('doorAction', (data) => {
        const cr = socket.currentRoom;
        if (!cr || !rooms[cr]) return;
        const room = rooms[cr];
        
        if (!room.doors[data.id]) {
            room.doors[data.id] = { isOpen: false, isKicked: false, openDirection: 1 };
        }
        
        room.doors[data.id].isOpen = data.isOpen;
        room.doors[data.id].isKicked = data.isKicked || false;
        room.doors[data.id].openDirection = data.direction || 1;
        
        io.to(cr).emit('doorUpdated', { 
            id: data.id, isOpen: data.isOpen, isKicked: data.isKicked, 
            direction: data.direction, x: data.x, y: data.y 
        });
    });

    socket.on('sabotageAction', (actionData) => {
        const cr = socket.currentRoom;
        if (!cr || rooms[cr].mode !== 'sabotage') return;
        const room = rooms[cr];
        const p = room.players[socket.id];
        if (!p || p.isDead || room.match.state !== 'playing') return;

        if (actionData.type === 'plant') {
            if (p.team !== 'red') return;
            if (room.match.bomb && room.match.bomb.carrierId !== socket.id) return; 

            if (!room.match.isSabotageActive) {
                room.match.isSabotageActive = true;
                room.match.activeZoneIndex = actionData.zoneIndex;
                room.match.sabotageTimer = BOMB_TIME;
                
                room.match.bomb.carrierId = null;
                room.match.bomb.isDropped = false; 

                io.to(cr).emit('chatMessage', { sender: 'System', text: `C4 WURDE PLATZIERT! 40 SEKUNDEN BIS DETONATION!`, isError: true });
            }
        } else if (actionData.type === 'defuse') {
            if (p.team !== 'blue') return;
            if (room.match.isSabotageActive) {
                room.match.isSabotageActive = false;
                room.match.state = 'round_end';
                room.match.timeRemaining = 6;
                room.match.scoreBlue++;
                io.to(cr).emit('chatMessage', { sender: 'System', text: `[SUCCESS] C4 ENTSCHÄRFT! BLUE TEAM WINS THE ROUND.`, isSystem: true });
            }
        }
    });

    socket.on('playerHit', (targetId, damage) => {
        const cr = socket.currentRoom;
        if (cr) {
            const shooter = rooms[cr].players[socket.id]; const target = rooms[cr].players[targetId];
            if (!target || target.isDead) return; 
            if (['tdm', 'knockout', 'sabotage'].includes(rooms[cr].mode) && shooter && target && shooter.team === target.team && socket.id !== targetId) return; 
            
            if (!target.damageDealt) target.damageDealt = {};
            if (!target.damageDealt[socket.id]) target.damageDealt[socket.id] = 0;
            target.damageDealt[socket.id] += damage;

            target.hp -= damage;
            target.lastHitTime = Date.now(); 
            if (target.isDummy) { 
                socket.emit('chatMessage', { sender: 'System', text: `🎯 [HIT] ${target.name}: ${damage.toFixed(1)} DMG`, isSystem: true }); 
                setTimeout(() => { if (rooms[cr] && rooms[cr].players[targetId]) rooms[cr].players[targetId].hp = 1000; }, 100); 
                return; 
            }
            if (target.hp <= 0) { 
                target.hp = 0; target.isDead = true; target.deaths = (target.deaths || 0) + 1;
                
                if (rooms[cr].mode === 'sabotage' && rooms[cr].match.bomb && rooms[cr].match.bomb.carrierId === targetId) {
                    rooms[cr].match.bomb.carrierId = null;
                    rooms[cr].match.bomb.isDropped = true;
                    rooms[cr].match.bomb.x = target.x;
                    rooms[cr].match.bomb.y = target.y;
                    io.to(cr).emit('chatMessage', { sender: 'System', text: `C4 FALLENGELASSEN!`, isSystem: true, isWarning: true });
                }

                let assisterNames = [];
                for (let attackerId in target.damageDealt) {
                    if (attackerId !== socket.id && target.damageDealt[attackerId] >= 40) {
                        const assister = rooms[cr].players[attackerId];
                        if (assister) {
                            assister.assists = (assister.assists || 0) + 1;
                            assisterNames.push(assister.name);
                        }
                    }
                }

                if (shooter && socket.id !== targetId) { 
                    shooter.kills = (shooter.kills || 0) + 1; 
                    
                    let killText = `${shooter.name} HAT ${target.name} AUSGESCHALTET.`;
                    if (assisterNames.length > 0) killText = `${shooter.name} [+ ${assisterNames.join(', ')}] HABEN ${target.name} AUSGESCHALTET.`;
                    
                    io.to(cr).emit('chatMessage', { sender: 'System', text: killText, isSystem: true }); 
                    
                    if (rooms[cr].mode === 'tdm' && rooms[cr].match.state === 'playing') { 
                        let match = rooms[cr].match; 
                        if (shooter.team === 'red') match.scoreRed++; else if (shooter.team === 'blue') match.scoreBlue++; 
                        if (match.scoreRed >= SCORE_LIMIT) endTdmMatch(cr, 'red'); else if (match.scoreBlue >= SCORE_LIMIT) endTdmMatch(cr, 'blue'); 
                    } 
                }
                target.damageDealt = {}; 
            }
        }
    });

    socket.on('shieldHit', (targetId, damage) => { const cr = socket.currentRoom; if (cr) { const shooter = rooms[cr].players[socket.id]; const target = rooms[cr].players[targetId]; if (!target || target.shieldBroken) return; if (['tdm', 'knockout', 'sabotage'].includes(rooms[cr].mode) && shooter && target && shooter.team === target.team && socket.id !== targetId) return; target.shieldHp -= damage; if (target.shieldHp <= 0) { target.shieldHp = 0; target.shieldBroken = true; target.shieldBrokenTime = Date.now(); target.shieldDeployed = false; target.shieldEquipped = false; } } });
    socket.on('interactObject', (itemId) => { const cr = socket.currentRoom; if (cr) { io.to(cr).emit('chatMessage', { sender: 'System', text: `${socket.pName} HAS ACCESSED [${itemId.toUpperCase()}]`, isSystem: true }); if (itemId === 'btn_reset') { for (let id in rooms[cr].players) { if (rooms[cr].players[id].isDummy) rooms[cr].players[id].hp = 1000; } io.to(cr).emit('chatMessage', { sender: 'System', text: 'DUMMY TARGETS REBOOTED.', isSystem: true }); } } });
    socket.on('pingServer', (clientTimestamp) => { socket.emit('pongClient', clientTimestamp); });
    socket.on('reportPing', (pingValue) => { if (socket.currentRoom && rooms[socket.currentRoom].players[socket.id]) rooms[socket.currentRoom].players[socket.id].ping = pingValue; });
    
    socket.on('chatMessage', (msg) => {
        const cr = socket.currentRoom; if (!cr) return; msg = msg.trim(); if (msg.length === 0) return;
        if (msg.startsWith('/')) {
            const args = msg.substring(1).split(' '); const cmd = args[0].toLowerCase();
            if (cmd === 'suicide' && rooms[cr].players[socket.id] && !rooms[cr].players[socket.id].isDead) { 
                rooms[cr].players[socket.id].hp = 0; rooms[cr].players[socket.id].isDead = true; rooms[cr].players[socket.id].deaths += 1; 
                
                if (rooms[cr].mode === 'sabotage' && rooms[cr].match.bomb && rooms[cr].match.bomb.carrierId === socket.id) {
                    rooms[cr].match.bomb.carrierId = null;
                    rooms[cr].match.bomb.isDropped = true;
                    rooms[cr].match.bomb.x = rooms[cr].players[socket.id].x;
                    rooms[cr].match.bomb.y = rooms[cr].players[socket.id].y;
                    io.to(cr).emit('chatMessage', { sender: 'System', text: `C4 FALLENGELASSEN!`, isSystem: true, isWarning: true });
                }
                
                io.to(cr).emit('chatMessage', { sender: 'System', text: `${socket.pName} HAT DEN FREITOD GEWÄHLT.`, isSystem: true }); 
            } 
            else if (cmd === 'start') {
                if (rooms[cr].hostId !== socket.id) { socket.emit('chatMessage', { sender: 'System', text: `NUR DER HOST KANN DAS SPIEL STARTEN.`, isError: true }); return; }
                let realPlayerCount = Object.values(rooms[cr].players).filter(p => !p.isDummy).length;
                if (realPlayerCount < 2 && rooms[cr].map !== 'shooting_range') { socket.emit('chatMessage', { sender: 'System', text: `FEHLER: MINDESTENS 2 SPIELER BENÖTIGT.`, isError: true }); return; }
                if (rooms[cr].match.state === 'playing' || rooms[cr].match.state === 'starting') { socket.emit('chatMessage', { sender: 'System', text: `DAS SPIEL LÄUFT BEREITS.`, isError: true }); return; }
                
                rooms[cr].match.state = 'starting'; 
                rooms[cr].match.scoreRed = 0; rooms[cr].match.scoreBlue = 0;
                rooms[cr].match.timeRemaining = 3; 
                
                if (rooms[cr].mode === 'knockout' || rooms[cr].mode === 'sabotage') {
                    rooms[cr].match.round = 1; io.to(cr).emit('chatMessage', { sender: 'System', text: `PREPARE FOR BATTLE!`, isSystem: true });
                } else {
                    io.to(cr).emit('chatMessage', { sender: 'System', text: `MATCH STARTING...`, isSystem: true });
                }
                
                rooms[cr].doors = {}; io.to(cr).emit('resetDoors');
                
                reviveAll(cr); 
                io.to(cr).emit('matchUpdate', rooms[cr].match); 
                io.to(cr).emit('forceRespawn');
            }
            return;
        }
        const p = rooms[cr].players[socket.id]; let prefix = p.name; if (['tdm', 'knockout', 'sabotage'].includes(rooms[cr].mode)) prefix = `[${p.team === 'red' ? 'ROT' : 'BLAU'}] ${prefix}`; io.to(cr).emit('chatMessage', { sender: prefix, text: msg, team: (rooms[cr].mode === 'tdm' || rooms[cr].mode === 'knockout' || rooms[cr].mode === 'sabotage') ? p.team : 'none' });
    });

    socket.on('flashbangTriggered', (data) => { const cr = socket.currentRoom; if (cr) { io.to(cr).emit('flashbangTriggered', data); } });
    socket.on('flashbangDetonated', (data) => { const cr = socket.currentRoom; if (cr) { io.to(cr).emit('flashbangDetonated', data); } });
    
    socket.on('fireShot', (tracerData) => { if (socket.currentRoom) socket.to(socket.currentRoom).emit('enemyShot', tracerData); });
    socket.on('throwGrenade', (data) => { if (socket.currentRoom) socket.to(socket.currentRoom).emit('enemyGrenade', data); });
    socket.on('swingMelee', (data) => { if (socket.currentRoom) socket.to(socket.currentRoom).emit('enemyMelee', data); });

    socket.on('disconnect', () => {
        const cr = socket.currentRoom;
        if (cr && rooms[cr].players[socket.id]) {
            if (['tdm', 'knockout', 'sabotage'].includes(rooms[cr].mode)) { if (rooms[cr].players[socket.id].team === 'red') rooms[cr].redTeamCount--; else rooms[cr].blueTeamCount--; }
            delete rooms[cr].players[socket.id]; io.to(cr).emit('chatMessage', { sender: 'System', text: `${socket.pName} HAT DIE VERBINDUNG VERLOREN.`, isSystem: true });
            
            if (rooms[cr].mode === 'sabotage' && rooms[cr].match.bomb && rooms[cr].match.bomb.carrierId === socket.id) {
                 rooms[cr].match.bomb.carrierId = null;
                 rooms[cr].match.bomb.isDropped = true;
                 io.to(cr).emit('chatMessage', { sender: 'System', text: `C4 FALLENGELASSEN (SPIELER DISCONNECT)!`, isSystem: true, isWarning: true });
            }

            if (rooms[cr].hostId === socket.id) {
                const remaining = Object.keys(rooms[cr].players).filter(id => !rooms[cr].players[id].isDummy);
                rooms[cr].hostId = remaining.length > 0 ? remaining[0] : null;
                if (rooms[cr].hostId) io.to(rooms[cr].hostId).emit('chatMessage', { sender: 'System', text: `DU BIST JETZT DER HOST. TIPPE /START UM ZU BEGINNEN.`, isSystem: true });
            }

            let realPlayersLeft = Object.values(rooms[cr].players).filter(p => !p.isDummy).length;
            if (realPlayersLeft === 0 && !STATIC_ROOMS.includes(cr)) delete rooms[cr];
        }
    });
});

setInterval(() => { 
    for (let roomId in rooms) { 
        let room = rooms[roomId];
        
        if (room.mode === 'sabotage' && room.match.state === 'playing' && room.match.bomb && room.match.bomb.isDropped) {
            for (let id in room.players) {
                let p = room.players[id];
                if (p.team === 'red' && !p.isDead && !p.isDummy) {
                    let dist = Math.hypot(p.x - room.match.bomb.x, p.y - room.match.bomb.y);
                    if (dist <= 40) { 
                        room.match.bomb.isDropped = false;
                        room.match.bomb.carrierId = id;
                        io.to(roomId).emit('chatMessage', { sender: 'System', text: `${p.name} HAT DAS C4 AUFGEHOBEN.`, isSystem: true });
                        break; 
                    }
                }
            }
        }
        
        io.to(roomId).emit('gameState', room.players); 
    } 
}, 1000 / 60);

setInterval(() => {
    for (let roomId in rooms) {
        let room = rooms[roomId]; let realPlayerCount = Object.values(room.players).filter(p => !p.isDummy).length;
        
        if (room.mode === 'sabotage') {
            if (room.match.state === 'starting') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) { 
                    room.match.state = 'playing'; 
                    room.match.timeRemaining = MATCH_TIME; 
                    room.match.isSabotageActive = false;
                    room.match.activeZoneIndex = -1;
                    
                    let redPlayers = Object.keys(room.players).filter(id => !room.players[id].isDummy && room.players[id].team === 'red');
                    if (redPlayers.length > 0) {
                        let randomRed = redPlayers[Math.floor(Math.random() * redPlayers.length)];
                        room.match.bomb = { carrierId: randomRed, isDropped: false, x: 0, y: 0 };
                    } else {
                        room.match.bomb = { carrierId: null, isDropped: false, x: 0, y: 0 };
                    }

                    io.to(roomId).emit('chatMessage', { sender: 'System', text: `RUNDE ${room.match.round} LÄUFT! ELIMINIEREN ODER ZERSTÖREN!`, isSystem: true }); 
                }
            }
            else if (room.match.state === 'playing') {
                if (realPlayerCount < 2) { 
                    room.match.state = 'waiting'; 
                    io.to(roomId).emit('chatMessage', { sender: 'System', text: 'SPIELER HAT VERLASSEN. ZURÜCK ZUM WARMUP...', isSystem: true }); 
                } else {
                    let redAlive = 0; let blueAlive = 0;
                    for (let id in room.players) {
                        if (!room.players[id].isDummy) {
                            if (room.players[id].team === 'red' && !room.players[id].isDead) redAlive++;
                            if (room.players[id].team === 'blue' && !room.players[id].isDead) blueAlive++;
                        }
                    }
                    
                    if (redAlive === 0 || blueAlive === 0) {
                        if (!room.match.isSabotageActive) {
                            if (redAlive === 0 && blueAlive > 0) {
                                room.match.scoreBlue++;
                                room.match.state = 'round_end'; room.match.timeRemaining = 6;
                                io.to(roomId).emit('chatMessage', { sender: 'System', text: `ANGREIFER ELIMINIERT! BLUE WINS.`, isSystem: true });
                            }
                            else if (blueAlive === 0 && redAlive > 0) {
                                room.match.scoreRed++;
                                room.match.state = 'round_end'; room.match.timeRemaining = 6;
                                io.to(roomId).emit('chatMessage', { sender: 'System', text: `VERTEIDIGER ELIMINIERT! RED WINS.`, isSystem: true });
                            }
                        } else {
                            if (blueAlive === 0) {
                                room.match.scoreRed++;
                                room.match.state = 'round_end'; room.match.timeRemaining = 6;
                                io.to(roomId).emit('chatMessage', { sender: 'System', text: `VERTEIDIGER ELIMINIERT! RED WINS.`, isSystem: true });
                            }
                        }
                    } 
                    
                    if (room.match.isSabotageActive) {
                        room.match.sabotageTimer--;
                        if (room.match.sabotageTimer <= 0 && room.match.state === 'playing') {
                            room.match.scoreRed++;
                            room.match.state = 'round_end'; room.match.timeRemaining = 6;
                            io.to(roomId).emit('chatMessage', { sender: 'System', text: `[BOOM] C4 DETONIERT! RED TEAM WINS THE ROUND.`, isSystem: true });
                        }
                    } else {
                        room.match.timeRemaining--;
                        if (room.match.timeRemaining <= 0 && room.match.state === 'playing') {
                            room.match.scoreBlue++;
                            room.match.state = 'round_end'; room.match.timeRemaining = 6;
                            io.to(roomId).emit('chatMessage', { sender: 'System', text: `ZEIT ABGELAUFEN! BLUE TEAM WINS THE ROUND.`, isSystem: true });
                        }
                    }

                    if (room.match.state === 'round_end' && (room.match.scoreRed >= 6 || room.match.scoreBlue >= 6)) {
                        let win = room.match.scoreRed >= 6 ? 'red' : 'blue'; 
                        endTdmMatch(roomId, win);
                    }
                }
            } else if (room.match.state === 'round_end') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) {
                    room.match.state = 'starting'; room.match.round++; room.match.timeRemaining = 3; 
                    room.match.isSabotageActive = false; room.match.activeZoneIndex = -1;
                    room.match.bomb = { carrierId: null, isDropped: false, x: 0, y: 0 };
                    
                    rooms[roomId].doors = {}; io.to(roomId).emit('resetDoors');

                    reviveAll(roomId); io.to(roomId).emit('forceRespawn'); 
                }
            } else if (room.match.state === 'ended') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) { 
                    room.match.state = 'waiting'; room.match.scoreRed = 0; room.match.scoreBlue = 0; room.match.round = 1;
                    room.match.isSabotageActive = false; room.match.activeZoneIndex = -1;
                    room.match.bomb = { carrierId: null, isDropped: false, x: 0, y: 0 };
                    
                    rooms[roomId].doors = {}; io.to(roomId).emit('resetDoors');

                    reviveAll(roomId); io.to(roomId).emit('forceRespawn'); io.to(roomId).emit('chatMessage', { sender: 'System', text: 'WARMUP. HOST MUSS /START EINGEBEN.', isSystem: true });
                }
            }
        }
        else if (room.mode === 'tdm') {
            if (room.match.state === 'starting') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) { room.match.state = 'playing'; room.match.timeRemaining = MATCH_TIME; io.to(roomId).emit('chatMessage', { sender: 'System', text: 'MATCH STARTS!', isSystem: true }); }
            }
            else if (room.match.state === 'playing') {
                if (realPlayerCount < 2) { room.match.state = 'waiting'; io.to(roomId).emit('chatMessage', { sender: 'System', text: 'SPIELER HAT VERLASSEN. ZURÜCK ZUM WARMUP...', isSystem: true }); } 
                else { room.match.timeRemaining--; if (room.match.timeRemaining <= 0) { let win = room.match.scoreRed > room.match.scoreBlue ? 'red' : (room.match.scoreBlue > room.match.scoreRed ? 'blue' : 'draw'); endTdmMatch(roomId, win); } }
            } else if (room.match.state === 'ended') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) { room.match.state = 'waiting'; room.match.timeRemaining = MATCH_TIME; room.match.scoreRed = 0; room.match.scoreBlue = 0; room.match.winner = null; reviveAll(roomId); io.to(roomId).emit('forceRespawn'); io.to(roomId).emit('chatMessage', { sender: 'System', text: 'WARMUP. HOST MUSS /START EINGEBEN.', isSystem: true }); }
            }
        } 
        else if (room.mode === 'knockout') {
            if (room.match.state === 'starting') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) { room.match.state = 'playing'; room.match.timeRemaining = 300; io.to(roomId).emit('chatMessage', { sender: 'System', text: `RUNDE ${room.match.round} LÄUFT!`, isSystem: true }); }
            }
            else if (room.match.state === 'playing') {
                if (realPlayerCount < 2) { 
                    room.match.state = 'waiting'; 
                    io.to(roomId).emit('chatMessage', { sender: 'System', text: 'SPIELER HAT VERLASSEN. ZURÜCK ZUM WARMUP...', isSystem: true }); 
                } else {
                    room.match.timeRemaining--;
                    let redAlive = 0; let blueAlive = 0;
                    for (let id in room.players) {
                        if (!room.players[id].isDummy) {
                            if (room.players[id].team === 'red' && !room.players[id].isDead) redAlive++;
                            if (room.players[id].team === 'blue' && !room.players[id].isDead) blueAlive++;
                        }
                    }
                    if (redAlive === 0 || blueAlive === 0) {
                        if (redAlive === 0 && blueAlive > 0) room.match.scoreBlue++;
                        else if (blueAlive === 0 && redAlive > 0) room.match.scoreRed++;

                        if (room.match.scoreRed >= 2 || room.match.scoreBlue >= 2) {
                            let win = room.match.scoreRed >= 2 ? 'red' : 'blue'; endTdmMatch(roomId, win);
                        } else {
                            room.match.state = 'round_end'; room.match.timeRemaining = 6;
                            io.to(roomId).emit('chatMessage', { sender: 'System', text: `RUNDE BEENDET! RED [${room.match.scoreRed}] - [${room.match.scoreBlue}] BLU`, isSystem: true });
                        }
                    } else if (room.match.timeRemaining <= 0) {
                        room.match.state = 'round_end'; room.match.timeRemaining = 6;
                        io.to(roomId).emit('chatMessage', { sender: 'System', text: `ZEIT ABGELAUFEN! RUNDE UNENTSCHIEDEN.`, isSystem: true });
                    }
                }
            } else if (room.match.state === 'round_end') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) {
                    room.match.state = 'starting'; room.match.round++; room.match.timeRemaining = 3; 
                    
                    rooms[roomId].doors = {}; io.to(roomId).emit('resetDoors');

                    reviveAll(roomId); io.to(roomId).emit('forceRespawn'); 
                }
            } else if (room.match.state === 'ended') {
                room.match.timeRemaining--;
                if (room.match.timeRemaining <= 0) { 
                    room.match.state = 'waiting'; room.match.scoreRed = 0; room.match.scoreBlue = 0; room.match.round = 1;
                    
                    rooms[roomId].doors = {}; io.to(roomId).emit('resetDoors');

                    reviveAll(roomId); io.to(roomId).emit('forceRespawn'); io.to(roomId).emit('chatMessage', { sender: 'System', text: 'WARMUP. HOST MUSS /START EINGEBEN.', isSystem: true });
                }
            }
        }

        const now = Date.now(); for (const id in room.players) { const p = room.players[id]; if (p.shieldBroken && now - p.shieldBrokenTime >= 5000) { p.shieldBroken = false; p.shieldHp = 200; } }
        
        io.to(roomId).emit('matchUpdate', room.match);
    }
}, 1000);

setInterval(() => {
    const now = Date.now();
    for (const roomName in rooms) {
        const room = rooms[roomName];
        if (!room) continue; 
        for (const id in room.players) {
            const p = room.players[id];
            if (p.isDummy || p.isDead || p.hp >= 100) continue;
            if (p.lastHitTime && now - p.lastHitTime > 6000) {
                p.hp += 5; 
                if (p.hp > 100) p.hp = 100; 
            }
        }
    }
}, 1000); 

const PORT = 3000; server.listen(PORT, () => { console.log(`SERVER PROJECT C LÄUFT! C4-BOMB CARRIER AKTIV.`); });