# Project C – Architecture Overview

## Laufzeit & Gesamtprinzip
- **Server (`server.js`):** Node.js mit Express & Socket.io auf Port `3000`. Verwaltet statische (`0001`–`0009`) und dynamische Lobbys (`hostRoom`), Modi (`ffa`, `tdm`, `knockout`, `sabotage`), Runden-/Match-Timer, C4-Bombenstatus (Sabotage), Kills/Assists/Deaths/Ping sowie 60-Hz-`gameState`- und 1-Hz-`matchUpdate`-Broadcasts.
- **Client (`index.html`, `main.js`):** Läuft im Browser auf einem 2D-Canvas mit 144-Hz-Fixed-Timestep (`update` / `draw`), Terminal-Overlay (`ui.js`) für Lobby-, Loadout-, Keybind- und Systembefehle sowie Ingame-Chat.

## Modul-Übersicht
- **Zustand & Konfiguration:** `state.js` (Client-State inkl. `match`, `doors`, `serverPlayers`, `sysConfig`), `config.js` (`GAME_CONFIG`, `GRENADES`, `WEAPONS`, `ANIM_CONFIG`), `utils.js` (Geometrie-/Kollisionshilfen).
- **UI, Input & HUD:** `index.html`, `ui.js` (Terminal, Befehle, Chat, Pause/Death), `input.js` (`keyMap`, Tastatur/Maus/Pointer-Lock), `hud.js` (Fadenkreuz, Hitmarker, Damage-Indikatoren, HP/Stamina/Munition, Match-HUD, Plant/Defuse, Overlays, Radar-Minimap).
- **Spieler & Bewegung:** `player.js` (Bewegung, Sprint, Slide, Jump, Elevation, Grapple, Kollision mit Wänden/Türen/Elevations/Schild), `playerRenderer.js` (Spieler-Sprites, Animation, Greifhaken).
- **Waffen, Kampf & Gadgets:** `projectiles.js` (Munition, Reload, Streuung, Falloff, Penetration, Treffer/Hitmarker), `melee.js` (Kegel-Nahkampf & Slashes), `grenades.js` (Explosive, Smoke, Flashbang, Feuerzonen), `shield.js` (ausgerüstetes & platziertes Schild).
- **Welt, Sicht, Kamera & Audio:** `maps.js` (`MAPS`), `walls.js` (Wände, Fenster, Gitter, Elevations, HackZones, Bombe), `map.js` (3-Layer-Boden- & Wasser-Tiles), `vision.js` (Raycast-Sichtfeld/-Schatten), `camera.js` (Kamera, Scope-Pan, Screen-Shake), `assets.js` (37 Bild-Assets), `audioEngine.js` (Web Audio API, Busse, Okklusion, Reverb, Ducking, Critical-Lowpass).

## Schnittstellen & Regeln für Teilkontexte
- Öffentliche Funktionsnamen, Socket-Events (`socket.emit` / `socket.on`) und State-Felder möglichst beibehalten; bei nötigen Änderungen betroffene Gegenstellen in Client und Server nennen.
- Bei Teilkontexten fehlende Nachbarmodule explizit benennen statt zu raten.