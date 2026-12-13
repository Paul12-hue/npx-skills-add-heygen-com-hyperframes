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

- **Linker Daumen-Stick (sichtbar, mit Beschriftung):** laufen. Stick ganz nach vorn in die Zone „▲ SPRINT“ schieben = Sprint, noch weiter = Tactical Sprint.
- **Rechte Seite wischen:** umsehen. Auch die Feuer-Buttons drehen beim Halten und Ziehen die Kamera. Eine Zielhilfe bremst das Fadenkreuz über Gegnern leicht ab.
- **Große Buttons mit Symbol und deutscher Beschriftung:** FEUER (zusätzlich links oben), ZIELEN (Tippen schaltet um), SPRUNG, DUCKEN (im Sprint = Slide), NACHLADEN, WAFFE, GRANATE, MESSER. Oben rechts: Scoreboard, Hilfe (?) und Pause. Auf die Waffenleiste tippen wechselt ebenfalls die Waffe.
- Beim ersten Start erklärt eine Hilfe-Karte alle Bedienelemente (jederzeit über „?“ erneut aufrufbar).
- Settings → TOUCH: Blick-Empfindlichkeit, Button-Größe, Deckkraft, Zielhilfe, zweiter Feuer-Button.
- Tipp: In Safari „Zum Home-Bildschirm“ hinzufügen, dann läuft das Spiel im Vollbild.

Wenn ein Browser die Maussperre (Pointer Lock) blockiert, etwa in eingebetteten Vorschauen, läuft das Spiel trotzdem: Die Maus steuert dann ohne Sperre. Esc pausiert.

## Grafik & Physik

- **Grafikstufen** LOW / MEDIUM / HIGH / ULTRA (Settings → Video). Desktop startet auf ULTRA, Tablets auf HIGH. „Auto resolution“ senkt bei Bedarf die Renderauflösung und schaltet notfalls eine Stufe herunter, damit das Spiel flüssig bleibt.
- Physikalischer Himmel mit Wolken, bildbasierte Beleuchtung, Nebel, weiche mitlaufende Schatten, Ambient Occlusion, Bloom, Farbkorrektur und Kantenglättung.
- Detaillierte Oberflächen (Normal- und Rauheitskarten), Gebäudefassaden mit Fenstern, Gras und Bäume im Wind, Pfützen mit Spiegelung.
- **Echte Starrkörperphysik** (cannon-es, g = 9,81 m/s², reale Massen): Fässer, Kisten, Kartons, Pylonen, Tonnen, Eimer und Dosen lassen sich anschießen, umrennen und wegsprengen. Rote Fässer explodieren und lösen Kettenreaktionen aus.
- **Ragdolls:** Getroffene Gegner fallen physikalisch korrekt in Schussrichtung, die Waffe fällt ihnen aus der Hand.
- Granaten prallen und rollen physikalisch, Patronenhülsen fliegen klimpernd auf den Boden.
- Gegner bewegen sich natürlicher: Schrittzyklus mit Hüftbewegung, Seitwärts- und Rückwärtslaufen, Landen, Atmen, Rückstoß, Nachladen und sichtbare Trefferreaktionen (Kopf schnappt bei Kopfschuss zurück).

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
