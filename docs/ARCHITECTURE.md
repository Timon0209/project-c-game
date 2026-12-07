# Project C – Architecture Overview

## Laufzeit & Datenfluss
- **Server (`server.js`):** Startet den Node-Server und verwaltet Verbindungen/Spielzustände.
- **Client / Game-Loop (`main.js`):** Initialisiert das Spiel im Browser, steuert den Loop und verbindet Module.

## Modul-Gruppen
- **Steuerung & Bewegung:** `input.js`, `player.js`, `camera.js`, `vision.js`
- **Welt & Kollision:** `map.js`, `walls.js`, `collision.js`
- **Ausrüstung & Kampf:** `projectiles.js`, `grenades.js`, `melee.js`, `shield.js`

## Wichtige Invarianten & Schnittstellen
- [Hier kurz notieren, was immer gelten muss, z. B. Koordinatensystem, Hitbox-Einheiten oder Event-Namen]