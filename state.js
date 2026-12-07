// state.js
export const state = {
    serverPlayers: {},
    myId: null, 
    myTeam: 'none',
    zipLines: [],
    gameStarted: false,
    isDead: false,
    terminalActive: true,
    selectedRoom: null, 
    roomMode: null,     
    activeFlashbangs: [],
    flashbangVisuals: [],
    lastSystemTime: 0,
    sysConfig: { crt: true, vol: 100, gore: true },
    
    isPlanting: false,          
    plantProgress: 0,           
    
    // NEU: Hier speichern wir den Zustand und die Winkel aller Türen im aktuellen Raum
    doors: {}, 

    match: { 
        state: 'playing', 
        timeRemaining: 0, 
        scoreRed: 0, 
        scoreBlue: 0, 
        winner: null,
        
        isSabotageActive: false, 
        sabotageTimer: 0,        
        activeZoneIndex: -1,
        
        bomb: { 
            carrierId: null, 
            isDropped: false, 
            x: 0, 
            y: 0 
        }
    }
};