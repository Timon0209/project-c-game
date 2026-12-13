// ui.js
import { state } from './state.js';
import { player } from './player.js';
import { WEAPONS } from './config.js';
import { keyMap, clearKeys } from './input.js';

const terminal = document.getElementById('terminal');
const output = document.getElementById('output');
const inputContainer = document.getElementById('input-container');
const cmdInput = document.getElementById('cmd-input');
const cmdDisplay = document.getElementById('cmd-display');
const chatBox = document.getElementById('chatBox');
const chatInput = document.getElementById('chatInput');
const chatMessages = document.getElementById('chatMessages');

const termStatus = document.getElementById('term-status');
const uiZone = document.getElementById('ui-zone');
const uiWpn = document.getElementById('ui-wpn');
const uiGrn = document.getElementById('ui-grn');
const uiItm = document.getElementById('ui-itm');
const uiCfg = document.getElementById('ui-cfg');
const subZone = document.getElementById('sub-zone');
const subWpn = document.getElementById('sub-wpn');
const subGrn = document.getElementById('sub-grn');
const subItm = document.getElementById('sub-itm');
const subCfg = document.getElementById('sub-cfg');

const ACTION_ABBR = {
    'up': 'FWD', 'down': 'BCK', 'left': 'LFT', 'right': 'RGT',
    'sprint': 'SPR', 'dash': 'DSH', 'sneak': 'SNK', 'interact': 'INT',
    'reload': 'REL', 'slot1': 'PRM', 'slot2': 'SEC', 'slot3': 'MEL',
    'tactical': 'TAC', 'system': 'SYS', 'swap_shoulder': 'SWP',
    'melee_attack': 'ATK' 
};

export function printLine(text, cssClass = 'sys') {
    const span = document.createElement('span');
    span.className = `line ${cssClass}`;
    span.innerHTML = text;
    output.appendChild(span);
    output.scrollTop = output.scrollHeight;
}

export function setTerminalPrompt(name) {
    document.querySelector('.prompt').innerText = `${name}:~#`;
}

function getKeyStr(actionName) {
    if (keyMap[actionName] && keyMap[actionName].length > 0) {
        return keyMap[actionName].map(k => k === ' ' ? 'SPC' : k.toUpperCase()).join('|');
    }
    return 'UNBOUND';
}

export function updateTerminalHUD() {
    uiZone.innerText = `ZONE: ${state.selectedRoom ? state.selectedRoom.toUpperCase() : 'UNWIRED'}`;
    uiZone.style.color = state.selectedRoom ? "#ff5533" : "#ff0000";
    
    let pCount = Object.keys(state.serverPlayers).length;
    if (pCount === 0 && state.selectedRoom) pCount = 1; 
    
    // NEU: Anzeige im Menü, wenn wir die Bombe haben!
    const amICarrier = state.roomMode === 'sabotage' && state.match && state.match.bomb && state.match.bomb.carrierId === state.myId;
    if (amICarrier) {
        subZone.innerText = state.selectedRoom ? `UPLINK: SECURED | UNITS: ${pCount} | [C4 EQUIPPED]` : `UPLINK: OFFLINE`;
        subZone.style.color = "#f1c40f"; // Gelb hervorheben
    } else {
        subZone.innerText = state.selectedRoom ? `UPLINK: SECURED | UNITS: ${pCount}` : `UPLINK: OFFLINE`;
        subZone.style.color = "";
    }

    uiWpn.innerText = `PRM: ${player.loadout.primary.toUpperCase()} | SEC: ${player.loadout.secondary.toUpperCase()}`;
    const wpnData = WEAPONS[player.loadout.primary];
    if (wpnData) {
        const rpm = Math.round(60000 / wpnData.fireRate);
        const dmgStr = wpnData.pellets ? `${wpnData.damage}x${wpnData.pellets}` : `${wpnData.damage}`;
        subWpn.innerText = `DMG: ${dmgStr} | CAP: ${wpnData.maxAmmo} | RPM: ${rpm}`;
    }

    const tac1 = player.grenadeInventory.primary.type ? player.grenadeInventory.primary.type.toUpperCase() : 'NONE';
    const tac2 = player.grenadeInventory.secondary.type ? player.grenadeInventory.secondary.type.toUpperCase() : 'NONE';
    uiGrn.innerText = `TAC: [LMB] ${tac1} | [RMB] ${tac2}`;
    subGrn.innerText = `INVENTORY MAX: 3 UNITS`;

    uiItm.innerText = `SYS: ${player.loadout.system.toUpperCase()}`;
    if (player.loadout.system === 'shield') subItm.innerText = `TYPE: RIOT SHIELD | CAP: 200`;
    else if (player.loadout.system === 'grapple') subItm.innerText = `TYPE: MOBILITY | CD: 4.0s`;

    uiCfg.innerText = `CFG: BINDS`;
    subCfg.innerText = `TAC: [${getKeyStr('tactical')}] | SYS: [${getKeyStr('system')}] | ATK: [${getKeyStr('melee_attack')}]`;
}

export function showDeathScreen() {
    state.terminalActive = true;
    terminal.style.display = 'block';
    terminal.classList.add('flicker-minimal');
    chatBox.classList.remove('active-game');
    
    import('./audioEngine.js').then(module => module.playAmbience('menu_ambience', 0.4));
    
    termStatus.style.display = 'flex';
    printLine("UNIT DESTROYED. TYPE 'deploy' TO REBOOT.", "err");
    cmdInput.focus();
}

export function initUI(socket, onDeploy) {
    document.addEventListener('click', () => { if (state.terminalActive) cmdInput.focus(); });
    cmdInput.addEventListener('input', () => { cmdDisplay.innerText = cmdInput.value; });

    const bootSequence = [
        { text: "<div class='title-senso'>戦鼠</div>", class: "sys", delay: 500 },
        { text: "WCU TACTICAL ARMOR V8.5", class: "dim", delay: 800 },
        { text: "警告: SYSTEM CALIBRATION COMPLETE.", class: "succ", delay: 600 },
        { text: "SYNCHRONIZING NEURAL LINK... [OK]", class: "dim", delay: 400 },
        { text: "TYPE 'help' FOR DIRECTIVES.", class: "sys", delay: 300 }
    ];

    let bootIndex = 0;
    function runBoot() {
        if (bootIndex < bootSequence.length) {
            printLine(bootSequence[bootIndex].text, bootSequence[bootIndex].class);
            setTimeout(runBoot, bootSequence[bootIndex].delay);
            bootIndex++;
        } else {
            terminal.classList.remove('flicker-intense');
            terminal.classList.add('flicker-minimal');
            
            inputContainer.style.display = 'flex'; 
            termStatus.style.display = 'flex'; 
            updateTerminalHUD(); cmdInput.focus();
        }
    }
    runBoot();

    cmdInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const fullCmdLine = cmdInput.value.trim().toLowerCase();
            const args = fullCmdLine.split(' ').filter(v => v !== '');
            cmdInput.value = ''; cmdDisplay.innerText = '';
            if (args.length === 0) return;

            printLine(`WCU_UNIT:~# ${fullCmdLine.toUpperCase()}`, 'dim');
            const cmd = args[0];

            if (cmd === 'set') {
                if (args.length < 3) { printLine("[ERROR] INCOMPLETE SYNTAX. USAGE: 'set [parameter] [value]'", "err"); return; }
                const param = args[1]; const val = args[2];
                if (param === 'crt') {
                    if (val === 'on') { state.sysConfig.crt = true; document.getElementById('crt-overlay').style.display = 'block'; printLine("[OK] CRT-FILTER: ENABLED", "succ"); }
                    else if (val === 'off') { state.sysConfig.crt = false; document.getElementById('crt-overlay').style.display = 'none'; printLine("[OK] CRT-FILTER: DISABLED", "succ"); }
                    else printLine("[ERROR] INVALID VALUE. USE 'on' OR 'off'.", "err");
                } 
                else if (param === 'vol' || param === 'volume') {
                    const num = parseInt(val);
                    if (!isNaN(num) && num >= 0 && num <= 100) { state.sysConfig.vol = num; printLine(`[OK] AUDIO: ${num}%`, "succ"); }
                    else printLine("[ERROR] INVALID VALUE. USE 0-100.", "err");
                }
                else if (param === 'gore') {
                    if (val === 'on') { state.sysConfig.gore = true; printLine("[OK] GORE MODE: ENABLED", "succ"); }
                    else if (val === 'off') { state.sysConfig.gore = false; printLine("[OK] GORE MODE: DISABLED", "succ"); }
                    else printLine("[ERROR] INVALID VALUE. USE 'on' OR 'off'.", "err");
                }
                else { printLine(`[ERROR] UNKNOWN PARAMETER: '${param.toUpperCase()}'`, "err"); }
                updateTerminalHUD(); return;
            }

            if (cmd === 'bind') {
                if (args.length < 3) { printLine("[ERROR] SYNTAX: 'bind [action] [key]' OR 'bind [action] +/- [key]'", "err"); return; }
                let inputAction = args[1]; let action = inputAction;
                for (const [key, val] of Object.entries(ACTION_ABBR)) { if (val.toLowerCase() === inputAction.toLowerCase()) { action = key; break; } }
                let modifier = args[2]; let newKey = args[3];
                if (modifier !== '+' && modifier !== '-') { newKey = modifier; modifier = '='; }
                if (!newKey) { printLine("[ERROR] MISSING KEY. SYNTAX: 'bind [action] +/- [key]'", "err"); return; }
                if (newKey === 'space') newKey = ' ';

                if (keyMap[action] !== undefined) {
                    const abbr = ACTION_ABBR[action] || action.toUpperCase();
                    const displayKey = newKey.toUpperCase() === ' ' ? 'SPC' : newKey.toUpperCase();
                    if (modifier === '+') { if (!keyMap[action].includes(newKey)) keyMap[action].push(newKey); printLine(`[OK] ADDED '[${displayKey}]' TO '${action.toUpperCase()} (${abbr})'`, "succ"); } 
                    else if (modifier === '-') { keyMap[action] = keyMap[action].filter(k => k !== newKey); printLine(`[OK] REMOVED '[${displayKey}]' FROM '${action.toUpperCase()} (${abbr})'`, "succ"); } 
                    else { keyMap[action] = [newKey]; printLine(`[OK] RE-ROUTED '${action.toUpperCase()} (${abbr})' TO '[${displayKey}]'`, "succ"); }
                } else { printLine(`[ERROR] VALID ACTIONS: up, down, left, right, sprint, dash, sneak, interact, reload, slot1, slot2, slot3, tactical, system, swap_shoulder, melee_attack`, "err"); }
                updateTerminalHUD(); return;
            }

            switch (cmd) {
                case 'help': case 'h': 
                    printLine("=============================================", "dim"); 
                    printLine("   WCU_OS V8.5 COMMAND DIRECTIVE INDEX       ", "info"); 
                    printLine("=============================================", "dim");
                    printLine(" 1. UPLINK & MATCHMAKING", "succ"); 
                    printLine("    scan              - LIST AVAILABLE LOBBIES", "sys"); 
                    printLine("    join [id]         - CONNECT TO LOBBY", "sys");
                    printLine("    host [mode] [map] - CREATE NEW LOBBY", "sys");
                    printLine(" 2. LOADOUT CONFIGURATION", "succ");
                    printLine(`    rifle [R]         - SELECT PRIMARY`, "sys"); 
                    printLine(`    sniper [S]        - SELECT PRIMARY`, "sys"); 
                    printLine(`    shotgun [SG]      - SELECT PRIMARY`, "sys");
                    printLine(`    pistol [P]        - SELECT SECONDARY`, "sys");
                    printLine(`    tac1 [type]       - SET PRIMARY GRENADE (explosive, smoke, flashbang)`, "sys"); 
                    printLine(`    tac2 [type]       - SET SECONDARY GRENADE (explosive, smoke, flashbang)`, "sys");
                    printLine(`    shield [SH]       - SELECT SYSTEM BARRIER`, "sys"); 
                    printLine(`    grapple [G]       - SELECT SYSTEM MOBILITY`, "sys");
                    printLine(" 3. SYSTEM COMMANDS", "succ");
                    printLine("    cfg               - SHOW ACTIVE KEYBINDS", "sys"); 
                    printLine("    set               - MODIFY CORE CONFIGURATIONS", "sys"); 
                    printLine("    clear             - CLEAR TERMINAL OUTPUT", "sys");
                    printLine(" 4. INITIALIZATION", "succ"); 
                    printLine("    deploy [D]        - ENTER COMBAT ZONE", "err"); 
                    printLine("=============================================", "dim");
                    break;
                case 'cfg': case 'config': case 'binds': 
                    printLine("=====================================", "dim"); printLine("   NEURAL KINETIC MAPPING (BINDS)    ", "info"); printLine("=====================================", "dim"); 
                    const actionsToPrint = ['up', 'down', 'left', 'right', 'sprint', 'dash', 'sneak', 'interact', 'reload', 'slot1', 'slot2', 'slot3', 'tactical', 'system', 'swap_shoulder', 'melee_attack']; 
                    actionsToPrint.forEach(act => { if(keyMap[act]) { let fullName = act.toUpperCase(); let abbr = ACTION_ABBR[act] || ''; let formattedName = `${fullName} (${abbr})`.padEnd(18, ' '); let kName = getKeyStr(act); printLine(`  ${formattedName}: [ ${kName} ]`, "sys"); } }); 
                    break;
                
                case 'scan': 
                    printLine("[OK] SCANNING FREQUENCIES...", "dim");
                    socket.emit('requestLobbyList');
                    break;
                case 'host': 
                    if (args.length < 3) { printLine("[ERROR] SYNTAX: host [mode] [map]", "err"); }
                    else { socket.emit('hostRoom', { mode: args[1], map: args[2] }); }
                    break;
                case 'join':
                    if (args.length < 2) { printLine("[ERROR] SYNTAX: join [id]", "err"); }
                    else { socket.emit('joinRoom', args[1]); }
                    break;

                case 'rifle': case 'r': case 'sniper': case 's': case 'shotgun': case 'sg':
                    player.loadout.primary = cmd === 'r' ? 'rifle' : (cmd === 's' ? 'sniper' : (cmd === 'sg' ? 'shotgun' : cmd));
                    printLine(`[OK] PRIMARY WEAPON LOCKED: ${player.loadout.primary.toUpperCase()}`, "succ"); updateTerminalHUD(); break;
                case 'pistol': case 'p': 
                    player.loadout.secondary = 'pistol'; printLine(`[OK] SECONDARY WEAPON LOCKED: PISTOL`, "succ"); updateTerminalHUD(); break;
                
                case 'tac1':
                    if (args.length < 2) { printLine("[ERROR] SYNTAX: tac1 [explosive / smoke / flashbang]", "err"); }
                    else if (['explosive', 'smoke', 'flashbang'].includes(args[1])) {
                        player.grenadeInventory.primary.type = args[1];
                        printLine(`[OK] TAC-SLOT 1 (LMB) SET TO: ${args[1].toUpperCase()}`, "succ"); updateTerminalHUD();
                    } else { printLine("[ERROR] INVALID GRENADE TYPE.", "err"); }
                    break;
                case 'tac2':
                    if (args.length < 2) { printLine("[ERROR] SYNTAX: tac2 [explosive / smoke / flashbang]", "err"); }
                    else if (['explosive', 'smoke', 'flashbang'].includes(args[1])) {
                        player.grenadeInventory.secondary.type = args[1];
                        printLine(`[OK] TAC-SLOT 2 (RMB) SET TO: ${args[1].toUpperCase()}`, "succ"); updateTerminalHUD();
                    } else { printLine("[ERROR] INVALID GRENADE TYPE.", "err"); }
                    break;

                case 'shield': case 'sh': case 'grapple': case 'g': 
                    player.loadout.system = cmd === 'sh' ? 'shield' : (cmd === 'g' ? 'grapple' : cmd); printLine(`[OK] TACTICAL SYSTEM LOCKED: ${player.loadout.system.toUpperCase()}`, "succ"); updateTerminalHUD(); break;
                case 'deploy': case 'd': case 'start': case 'run': 
                    if (!state.selectedRoom) { printLine("[ERROR] NO UPLINK DETECTED. TYPE 'scan' OR 'host' FIRST.", "err"); } 
                    else { 
                        printLine("DEPLOYING COMBAT UNIT...", "err"); 
                        setTimeout(() => { 
                            state.terminalActive = false; terminal.style.display = 'none'; chatBox.classList.add('active-game'); 
                            state.gameStarted = true; state.isDead = false; onDeploy(); 
                        }, 800); 
                    } 
                    break;
                case 'clear': case 'c': case 'cls': output.innerHTML = ''; break;
                default: printLine(`[ERROR] DIRECTIVE '${cmd.toUpperCase()}' UNRECOGNIZED.`, "err");
            }
        }
    });

    window.addEventListener('keydown', (e) => {
        if (!state.gameStarted) return;
        if (e.key === 'Enter' && !state.terminalActive) {
            if (document.activeElement === chatInput) {
                const msg = chatInput.value;
                if (msg.trim().length > 0) socket.emit('chatMessage', msg);
                chatInput.value = ''; chatInput.blur(); chatBox.classList.remove('active'); 
            } else {
                clearKeys(); chatInput.focus(); chatBox.classList.add('active'); chatMessages.scrollTop = chatMessages.scrollHeight;
            }
        }
        if (e.key === 'Escape') { 
            if (document.activeElement === chatInput) { 
                chatInput.blur(); chatBox.classList.remove('active'); 
            } else if (!state.terminalActive) {
                state.terminalActive = true; 
                terminal.style.display = 'block'; 
                chatBox.classList.remove('active-game');
                terminal.classList.remove('flicker-intense'); 
                terminal.classList.add('flicker-minimal');
                termStatus.style.display = 'flex';
                
                import('./audioEngine.js').then(module => module.playAmbience('menu_ambience', 0.4));
                
                printLine("SYSTEM OVERRIDE. TACTICAL PAUSE INITIATED.", "err"); printLine("TYPE 'deploy' TO RESUME COMBAT.", "sys"); cmdInput.focus();
            } else if (state.terminalActive && !state.isDead) {
                state.terminalActive = false; terminal.style.display = 'none'; chatBox.classList.add('active-game');
            }
        }
        if (e.key.toLowerCase() === 'd' && state.terminalActive && document.activeElement !== cmdInput) {
            if (!state.selectedRoom) { printLine("[ERROR] NO UPLINK DETECTED. TYPE 'ffa' OR 'tdm' FIRST.", "err"); } 
            else {
                printLine("DEPLOYING COMBAT UNIT...", "err");
                setTimeout(() => { 
                    state.terminalActive = false; terminal.style.display = 'none'; chatBox.classList.add('active-game'); 
                    state.gameStarted = true; state.isDead = false; onDeploy(); 
                }, 800);
            }
        }
    });

    socket.on('chatMessage', (data) => {
        const el = document.createElement('div');
        el.classList.add('chat-msg');
        if (data.isSystem) el.classList.add('chat-system');
        if (data.isError) el.classList.add('chat-error');
        if (data.isWarning) el.classList.add('chat-warning'); // NEU für C4 Warnungen
        
        let color = "#fd1a00";
        if (data.team === 'blue') color = "#3498db";

        if (data.sender === 'System') el.innerHTML = `<strong>[SYS]:</strong> ${data.text}`;
        else el.innerHTML = `<strong style="color: ${color}">${data.sender}:</strong> ${data.text}`;
        
        chatMessages.appendChild(el);
        setTimeout(() => { if (el) el.classList.add('faded'); }, 10000); 
        while (chatMessages.children.length > 20) chatMessages.removeChild(chatMessages.firstChild);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    });
    
    socket.on('lobbyList', (list) => {
        if (list.length === 0) {
            printLine("NO ACTIVE LOBBIES FOUND. TYPE 'host' TO CREATE ONE.", "info");
        } else {
            printLine("ID   | MODE | MAP            | UNITS | STATUS", "info");
            printLine("---------------------------------------------", "dim");
            list.forEach(r => {
                let status = r.state.toUpperCase();
                let map = r.map.padEnd(14, ' ');
                let mode = r.mode.toUpperCase().padEnd(4, ' ');
                printLine(`#${r.id} | ${mode} | ${map} | ${r.players}/16  | ${status}`, "sys");
            });
        }
    });

    socket.on('joinedTeam', (data) => {
        printLine(`[OK] UPLINK ESTABLISHED: ZONE #${data.id} (${data.mode.toUpperCase()})`, "succ");
        updateTerminalHUD();
    });
}