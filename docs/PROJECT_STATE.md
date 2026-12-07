# Project C – Project State

- **Aktuelle Version / Tag:** `v0.83`
- **Repository:** `https://github.com/Timon0209/project-c-game`
- **Tech-Stack:** Node.js (`server.js`, Express, Socket.io), HTML5 Canvas / ES Modules, Web Audio API, VS Code
- **Letzte Änderung:** Vollständige Sichtung der bisherigen Codebasis inkl. `camera.js`, `collision.js`, `assets.js` und `audioEngine.js`

## Aktive Aufgabe / Nächstes Ziel
- [Nächsten konkreten Bug oder Feature-Schritt hier eintragen]

## Bekannte Bugs & potenzielle Auffälligkeiten (aus Code-Check)
- `server.js`: `playerReload` prüft `socket.roomId` statt `socket.currentRoom` (ggf. Broadcast statt Raum-Event).
- Türen (`main.js`, `walls.js`, `vision.js`, `maps.js`): Tür-Rendering und Datenfelder (`currentAngle` vs. `w.isOpen`) auf Doppelarbeit oder Inkonsistenzen prüfen.
- `collision.js`: Scheint verwaist (`checkCollisions(projectiles, enemies)` wird in `main.js` / `projectiles.js` nicht genutzt, wo Treffer über `projectiles.js` und `server.js` laufen).
- `audioEngine.js` & `ui.js`: `checkAudioOcclusion` berücksichtigt `state.doors` noch nicht; `sysConfig.vol` (`ui.js`) wird noch nicht auf `masterGain` angewendet.
- `assets.js`: `assets.total` ist fest auf `37` gesetzt; fehlende/nicht geladene Bild-Assets blockieren `assets.loaded === assets.total`.
- [Eigene im Browser beobachtete Bugs hier ergänzen]

## Arbeitsregeln für neue Chats
- Pro Bug oder Feature einen frischen Chat starten.
- Nur `docs/PROJECT_STATE.md`, `docs/ARCHITECTURE.md` (bei Bedarf) sowie die 2–5 direkt betroffenen Code-Dateien mitschicken.
- Nach jedem getesteten Fix/Feature committen und auf GitHub pushen.