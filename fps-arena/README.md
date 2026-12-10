# ARENA – Tactical Arena Shooter

Schneller First-Person-Arena-Shooter im Browser (Three.js) mit Bots: kurze, kompetitive Runden.

## Spielen

`dist/index.html` direkt im Browser öffnen (Chrome/Edge/Firefox). Die Datei ist komplett eigenständig, ohne Server und ohne Internet.

Neu bauen:

```bash
npm install
npm run build   # oder: node build.mjs  →  dist/index.html
```

## Steuerung (Standard, im Menü unter Settings → Controls änderbar)

| Aktion | Taste |
|---|---|
| Bewegen | W A S D |
| Sprint / Tactical Sprint | Shift halten / Shift doppelt tippen |
| Springen (Bunny Hop: bei der Landung erneut springen oder Space halten) | Space |
| Ducken / Slide (beim Sprinten) | C (alternativ X) |
| Slide Cancel | Während des Slides springen oder C |
| Schießen / Zielen (ADS) | Linke / rechte Maustaste |
| Nachladen | R |
| Waffe wechseln | 1 / 2, Q, Mausrad |
| Nahkampf | V |
| Equipment (Granate, Flashbang, Stim) | G |
| Scoreboard | Tab |
| Pause | Esc / P |

## iPad / Touch

Auf iPad und anderen Touch-Geräten erscheinen automatisch Bildschirm-Steuerelemente. Am besten im Querformat spielen.

- **Linke Bildschirmhälfte:** Daumen-Stick zum Laufen. Den Stick über den Rand nach vorn schieben, um zu sprinten.
- **Rechte Seite wischen:** umsehen. Auch der FIRE-Button dreht beim Halten und Ziehen die Kamera.
- **Buttons:** FIRE (zweiter Knopf links), AIM (Tippen schaltet um), JUMP, SLIDE (Ducken bzw. Slide), R (Nachladen), ⇄ (Waffe wechseln), G (Equipment), V (Nahkampf), ☰ (Scoreboard), II (Pause).
- Tipp: In Safari „Zum Home-Bildschirm“ hinzufügen, dann läuft das Spiel im Vollbild.

Wenn ein Browser die Maussperre (Pointer Lock) blockiert, etwa in eingebetteten Vorschauen, läuft das Spiel trotzdem: Die Maus steuert dann ohne Sperre. Esc pausiert.

## Inhalt

- **Movement:** Sprint, Tactical Sprint, Slide mit Boost, Slide Cancel, Bunny Hopping mit Chain-Bonus, Air Strafing, Momentum, Coyote Time und Jump Buffer, FOV-Kick, Kamera-Bob und Tilt.
- **11 Waffen:** M4, AK-47, BR-3 Burst, MP5, Vector, Pump Shotgun, Tactical Shotgun, Bolt Sniper, Marksman SR, P9 Pistol, Heavy Pistol. Jede hat eigene Werte für Schaden/Falloff, Feuerrate, Recoil-Muster, Nachladeanimation und synthetisierten Sound. Dazu ADS, Scope, Headshots, Hitmarker, Schadenszahlen und Killfeed.
- **5 Modi:** Team Deathmatch, Free for All, 1v1 Duel (Best of 5/7/10), Gun Game, Hardpoint.
- **Bot-KI** in den Stufen Easy, Normal, Hard und Expert: Reaktionszeit, Zielfehler mit Tracking, Deckung, Flankieren, Sliden, Ausweichen, Granaten, Hören von Schüssen und Navmesh-Pfadsuche.
- **6 Maps:** Downtown (Urban), Depot 9 (Warehouse), Training Town (Nuketown-Stil), Dune Outpost (Desert), Helix Labs (Facility), Skyline (Rooftops).
- **Menüs:** Play, Loadout (Waffen, Equipment, Skins, Fadenkreuz), Weapons (Arsenal mit Werten), Map Select, Settings (Sensitivity, FOV 70–120, Grafik, Lautstärke, Fadenkreuz, FPS-Anzeige, Invert Mouse, Keybinds).

## Code-Struktur (`src/`)

| Datei | Inhalt |
|---|---|
| `main.js` | Bootstrap, Renderer, Spielzustände, Pointer Lock, Loop |
| `game.js` | Match-Logik, Treffer, Schaden, Granaten, Respawns |
| `player.js` | Bewegungsphysik, Kamera, Waffenhandling |
| `gun.js` | Waffen-Zustandsautomat (Feuermodi, Nachladen, Bolt/Pump) |
| `viewmodel.js` | First-Person-Waffe und Animationen |
| `bot.js` | Bot-KI |
| `nav.js` | Automatisch erzeugtes Navigationsgitter und A* |
| `collision.js` | AABB-Kollision, Move-and-Slide, Raycasts |
| `maps.js`, `mapbuilder.js`, `world.js`, `textures.js` | Maps und Rendering der Welt |
| `modes.js` | Spielmodi |
| `hud.js`, `menu.js` | Benutzeroberfläche |
| `audio.js` | Prozedurale WebAudio-Sounds |
| `effects.js`, `models.js` | Partikel, Tracer, Decals, Waffen- und Charaktermodelle |
| `config.js`, `settings.js`, `input.js` | Daten, Einstellungen, Eingabe |
