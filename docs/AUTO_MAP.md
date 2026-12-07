# Project Auto-Scan

## assets.js (54 Zeilen)
- Symbole / Events: loadAssets

## audioEngine.js (305 Zeilen)
- Symbole / Events: startLoopingSound, stopLoopingSound, playAmbience, stopAmbience, initAudio, loadSound, setCriticalHealthState, triggerExplosionDucking, checkAudioOcclusion, playSound

## camera.js (62 Zeilen)
- Symbole / Events: triggerShake, updateCamera

## collision.js (35 Zeilen)
- Symbole / Events: checkCollisions

## config.js (53 Zeilen)

## grenades.js (400 Zeilen)
- Symbole / Events: resetGrenades, throwGrenade, throwForeignGrenade, checkBlastLOS, getSmokeRayCastDist, calculateSmokePolygon, updateGrenades, drawGrenades

## hud.js (477 Zeilen)
- Symbole / Events: drawHUD, drawOverlays, drawMinimap

## index.html (208 Zeilen)

## input.js (135 Zeilen)
- Symbole / Events: adjustVirtualMouse, setupInput, isActionPressed, clearKeys, keydown, keyup, mousedown, mouseup, mousemove, contextmenu, beforeunload

## main.js (880 Zeilen)
- Symbole / Events: resizeCanvas, hasLineOfSight, isSightBlockedBySmoke, isPlayerInSmoke, isOnLowWall, getGrappleOrigin, update, drawScoreboard, draw, gameLoop, resize, mousedown, newZipline, pingServer, pongClient, reportPing, connect, init, gameState, joinedTeam, doorUpdated, resetDoors, enemyShot, enemyReload, enemyGrenade

## map.js (163 Zeilen)
- Symbole / Events: getHash, drawMap

## maps.js (134 Zeilen)

## melee.js (81 Zeilen)
- Symbole / Events: addForeignSlash, resetMelee, meleeAttack, updateMelee, drawMelee

## package-lock.json (1120 Zeilen)

## package.json (17 Zeilen)

## player.js (362 Zeilen)
- Symbole / Events: getMapSpawn, refillGrenades, resetPlayer, checkWallCollision, pushOutToNearestEdge, updatePlayer

## playerRenderer.js (338 Zeilen)
- Symbole / Events: drawGrappleRope, drawPlayer, drawOtherPlayer

## projectiles.js (498 Zeilen)
- Symbole / Events: getAmmo, getIsReloading, getBarrelPosition, resetAmmo, getReloadProgress, reload, cancelReload, getCurrentSpread, shoot, updateProjectiles, addForeignTracer, drawProjectiles, clearProjectiles

## scripts/pack-context.mjs (24 Zeilen)

## scripts/scan-project.mjs (43 Zeilen)
- Symbole / Events: walk

## server.js (514 Zeilen)
- Symbole / Events: spawnDummies, endTdmMatch, reviveAll, joinRoomLogic, chatMessage, joinedTeam, init, requestLobbyList, lobbyList, hostRoom, playerReload, joinRoom, respawn, updatePlayer, damageWall, doorAction, sabotageAction, playerHit, shieldHit, interactObject, pingServer, pongClient, reportPing, flashbangTriggered, flashbangDetonated

## shield.js (86 Zeilen)
- Symbole / Events: getShieldSegment, drawShield

## state.js (41 Zeilen)

## ui.js (346 Zeilen)
- Symbole / Events: printLine, setTerminalPrompt, getKeyStr, updateTerminalHUD, showDeathScreen, initUI, runBoot, click, input, keydown, requestLobbyList, hostRoom, joinRoom, chatMessage, lobbyList, joinedTeam

## utils.js (46 Zeilen)
- Symbole / Events: distToSegment, circleRectCollision, pointInPolygon, lerpAngle

## vision.js (187 Zeilen)
- Symbole / Events: drawVision

## walls.js (213 Zeilen)
- Symbole / Events: loadMap, damageWall, drawElevations, drawWalls, drawInteractables, drawBomb
