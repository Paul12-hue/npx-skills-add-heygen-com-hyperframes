# ARENA – Tactical Arena Shooter

Schneller First-Person-Arena-Shooter im Browser (Three.js) mit Bots: kurze, kompetitive Runden.

## Spielen

Den Ordner `dist/` über einen Webserver ausliefern und `index.html` öffnen (Chrome/Edge/Firefox/Safari), z. B. `cd dist && python3 -m http.server`. Die fotogescannten Modelle und Texturen liegen in `dist/assets/` (ca. 50 MB) und werden pro Map nachgeladen. Fehlen sie, läuft das Spiel mit den prozeduralen Ersatzgrafiken weiter.

Neu bauen:

```bash
npm install
python3 tools/fetch_assets.py   # lädt die Scans (Poly Haven, CC0) nach public/assets/ (nur einmal nötig)
npm run build                   # oder: node build.mjs  →  dist/index.html + dist/assets/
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

## Handy

- **Speicher:** Handy-Browser beenden einen Tab ohne Fehlermeldung, wenn ihm der Speicher ausgeht. Deshalb werden Modell- und Oberflächentexturen auf Handys und Tablets auf höchstens 512 px verkleinert (Menü vorher ca. 430 MB Texturen, jetzt ca. 30–110 MB). Beim Start eines Einsatzes wird die Menü-Welt vor dem Laden freigegeben.
- **Grafikstufe:** Handys starten auf MEDIUM, Tablets auf HIGH. Wird das Spiel beim Laden vom Browser beendet, startet es beim nächsten Mal automatisch eine Stufe niedriger und sagt das an.
- **Layout:** Menü, Hilfe und HUD werden auf kleinen Bildschirmen als Ganzes verkleinert; die Touch-Knöpfe passen sich der Bildschirmhöhe an.

## iPad / Touch

Auf iPad und anderen Touch-Geräten erscheinen automatisch Bildschirm-Steuerelemente. Am besten im Querformat spielen.

**Einfache Steuerung (Standard):**

- **Linker Daumen:** laufen. Ganz nach vorn schieben = sprinten.
- **Rechter Daumen:** wischen = umsehen. Sobald ein Gegner im Fadenkreuz ist, **schießt du automatisch** (Anzeige „AUTO-FEUER“). Nachladen passiert ebenfalls automatisch.
- **Kein Feuerknopf mehr:** Geschossen wird immer automatisch, sobald ein Gegner im Fadenkreuz ist. Große Knöpfe: ZIELEN (Visier an/aus), SPRUNG, DUCKEN (im Sprint = rutschen). Dazu ein kleiner WAFFE-Knopf; auch ein Tipp auf die Waffenanzeige wechselt die Waffe.

**Profi-Steuerung:** Settings → TOUCH → „Einfache Steuerung“ ausschalten. Dann gibt es zusätzlich NACHLADEN, GRANATE, MESSER, Scoreboard und Tactical Sprint (Stick über den Rand hinaus); geschossen wird auch hier automatisch. Dort lassen sich Blick-Empfindlichkeit, Button-Größe, Deckkraft und Zielhilfe einstellen.

- Tipp: In Safari „Zum Home-Bildschirm“ hinzufügen, dann läuft das Spiel im Vollbild.

Wenn ein Browser die Maussperre (Pointer Lock) blockiert, etwa in eingebetteten Vorschauen, läuft das Spiel trotzdem: Die Maus steuert dann ohne Sperre. Esc pausiert.

## Grafik & Physik

- **Fotogescannte Welt:** Wände, Böden, Straßen, Ziegel, Putz, Holz, Wellblech, Sand und Gras nutzen echte Foto-Scans mit Farb-, Normal-, Rauheits- und Höhenkarten. **Parallax-Occlusion-Mapping** gibt den Oberflächen echte Tiefe: Fugen, Steine und Bretter liegen räumlich vertieft und verdecken sich je nach Blickwinkel (HIGH/ULTRA).
- **Echte, unterschiedliche Häuser passend zur Umgebung** (`houses.js`): Die Spielgebäude bekommen Architektur statt Kastenform.
  - Downtown: Bürohaus mit Steingewänden und Glasvordächern, Mietshaus mit Eisenbalkonen, Klimageräten und Wassertank auf dem Dach, Eckladen „MARKT“ mit gestreiften Markisen und Schild, Kiosk mit Dachschild.
  - Vorstadt: zwei verschiedene Einfamilienhäuser, eines mit Schiefer-Satteldach, weißen Fensterläden und Kamin, das andere mit Ziegel-Walmdach, grünen Läden und Holzbalkon. Dazu Dachüberstand, Dachrinnen, Fallrohre, Blumenkästen und Vordächer; die Bauernhöfe draußen haben echte Satteldächer, Fenster und Türen.
  - Wüste: Lehmbau mit herausragenden Holzbalken, Holzstürzen, Gittern vor den Fenstern, Wasserspeiern und Sonnensegeln.
  - Labore: dunkle Alurahmen, Glas, Metallblenden und Glasvordächer.
  - Fenster haben Rahmen, Sprossen, Fensterbänke und spiegelndes Glas.
- **Echte Gebäudefassaden** aus gescannten Fassaden-Bausätzen (Wohnhaus und Fabrik): Fenster mit spiegelndem Glas, Türen, Sockel, Gesimse und Dachkränze.
- **Gescannte Objekte:** Fässer, Militär- und Holzkisten, Kartons, Mülltonnen, Kanister, Reifen, Gasflaschen, Kunststoffkisten, Müllsäcke, Werkzeug- und Munitionskisten, alle physikalisch beweglich, mit ihren echten Maßen. Dazu Hydranten, Verteilerkästen, Betonbarrieren, Felsen und Büsche; geparkte Autos unter Abdeckplanen.
- **Realistische Soldaten:** gerigte Soldatenmodelle (Haut-/Knochenanimation). Jeder Soldat sieht anders aus und hebt sich farbig von der Karte ab: 5 Uniformfarben pro Team (dein Team: Kobalt, Arktis, Türkis, Marine, Himmel; Gegner: Rot, Orange, Schwarz-Rot, Signalgelb, Weinrot), dazu ein Kantenlicht in Teamfarbe, dazu unterschiedliche Ausrüstung (Rucksack oder Funkgerät mit Antenne, Nachtsichtgerät, Headset, Brusttaschen, Holster), Visierfarbe und Statur. Teamfarbene Armbinden zeigen, wer zu welcher Seite gehört. Die Arme halten die Waffe per Inverser Kinematik; Ragdolls bewegen das echte Skelett.
- **Keine Klötzchen-Welt:** Die Levelgeometrie wird als echte abgerundete Körper erzeugt. Putz, Lehm, Sandsäcke, Fels, Dünen und Hügel haben weiche Kanten und eine leicht unebene, organische Oberfläche; Stahl und Holz bleiben scharfkantig. Kisten-Stapel bestehen aus gescannten Holzkisten.
- **Offene Welt statt Außenwand:** Der Spielbereich endet an einer unsichtbaren Grenze. Dahinter geht die Welt weiter: in der Stadt Ringstraße mit Bordsteinen, Markierungen, geparkten Autos, Häuserblöcken und Skyline; beim Dorf Hügel, Feldwege und Bauernhöfe; in der Wüste Dünen, Felsformationen, Ruinen und Tafelberge.
- **Filmischer Look:** AgX-Tonemapping, eigene Farbstimmung pro Map (goldene Stunde, staubiges Grenzland, bedeckt, Neon, Industrie), Filmkorn, Vignette und Schärfe.
- **First-Person-Arme** mit geformten Ärmeln, Bündchen und Handschuhen mit Fingern, die Griff und Handschutz umschließen.
- **Gescannte Waffen:** Repetier-Scharfschützengewehr und Dienstpistole sind echte Scans; die übrigen Waffen haben Polymer- und spiegelnde Metalloberflächen. Die Waffe in der Hand wird von einer Studio-Umgebung, einem Glanz- und einem Kantenlicht beleuchtet, damit Stahl und Aluminium sichtbar glänzen.

- **Grafikstufen** LOW / MEDIUM / HIGH / ULTRA (Settings → Video). Desktop startet auf ULTRA, Tablets auf HIGH. Jede Stufe rendert in voller Bildschirmauflösung (bis 2×, also immer scharf); niedrigere Stufen sparen über kleinere Texturen und weniger Effekte. „Auto quality“ schaltet eine Stufe herunter, wenn das Spiel länger ruckelt.
- Physikalischer Himmel mit Wolken, bildbasierte Beleuchtung, Nebel, weiche mitlaufende Schatten, Ambient Occlusion, Bloom, Farbkorrektur und Kantenglättung.
- Detaillierte Oberflächen (Normal- und Rauheitskarten, auf ULTRA in 1024er-Auflösung), Kanten mit abgerundeter Lichtkante, Gebäudefassaden mit Fenstern, Gras und Bäume im Wind, Pfützen.
- **Echte Umgebungsspiegelungen** (HIGH/ULTRA am Computer): Die Karte selbst wird beim Laden in eine Umgebungskarte aufgenommen. Glas, Autolack, Pfützen und Waffen spiegeln so Häuser, Straßen und Himmel statt nur den Himmel.
- ULTRA: echte Bildschirmraum-Spiegelungen (SSR) auf Böden, Pfützen, Autolack und Glas; Lichtstrahlen (God Rays), wenn man in Richtung Sonne schaut.
- Offene Rotpunktvisiere mit leuchtendem Punkt: Beim Zielen sieht man klar durch die Optik.
- **Echte Starrkörperphysik** (cannon-es, g = 9,81 m/s², reale Massen): Fässer, Kisten, Kartons, Pylonen, Tonnen, Eimer und Dosen lassen sich anschießen, umrennen und wegsprengen. Rote Fässer explodieren und lösen Kettenreaktionen aus.
- **Ragdolls:** Getroffene Gegner fallen physikalisch korrekt in Schussrichtung, die Waffe fällt ihnen aus der Hand.
- Granaten prallen und rollen physikalisch, Patronenhülsen fliegen klimpernd auf den Boden.
- Gegner bewegen sich natürlicher: Gangzyklus mit Fersenaufsatz und Abrollen, die Füße bleiben am Boden, der Oberkörper neigt sich nach vorn, dreht und wiegt mit, Waffe federt im Schritt. Dazu Hüftbewegung, Seitwärts- und Rückwärtslaufen, Landen, Atmen, Rückstoß, Nachladen und sichtbare Trefferreaktionen (Kopf schnappt bei Kopfschuss zurück).

## Inhalt

- **Movement:** Sprint, Tactical Sprint, Slide mit Boost, Slide Cancel, Bunny Hopping mit Chain-Bonus, Air Strafing, Momentum, Coyote Time und Jump Buffer, FOV-Kick, Kamera-Bob und Tilt.
- **11 Waffen:** M4, AK-47, BR-3 Burst, MP5, Vector, Pump Shotgun, Tactical Shotgun, Bolt Sniper, Marksman SR, P9 Pistol, Heavy Pistol. Jede hat eigene Werte für Schaden/Falloff, Feuerrate, Recoil-Muster, Nachladeanimation und synthetisierten Sound. Dazu ADS, Scope, Headshots, Hitmarker, Schadenszahlen und Killfeed.
- **7 Missionen** statt klassischer Spielmodi. Dein Trupp kämpft gegen die verteidigende Seite, die Verstärkung nachschickt. Du hast 3, 5 oder 9 Leben und ein Zeitlimit:
  - Jede Mission läuft in 5–7 Etappen mit Funksprüchen, Zwischenzielen, Etappen-Timern und Hinterhalten (Feinde rücken außer Sicht 14–24 m entfernt nach). Dauer etwa 12–16 Minuten.
  - **Geiselbefreiung:** Laptop mit dem Aufenthaltsort hacken → 4 Wachen ausschalten → Geisel befreien → zur Landezone eskortieren (Hinterhalt) → Landezone 40 s halten → in den Hubschrauber.
  - **Bombe entschärfen:** Codes vom Laptop holen → Bombe A entschärfen → Bombe B gegen einen 110-s-Timer entschärfen → zur Extraktion.
  - **Daten sichern:** Drei Terminals hacken → 35 s Upload verteidigen → Festplatte zur Extraktion bringen.
  - **Zielperson ausschalten:** Aufenthaltsort am Laptop suchen → 3 Leibwächter ausschalten → den Kommandanten (260 HP) ausschalten → Foto als Beweis → zur Extraktion.
  - **Bankeinbruch:** Sicherungskasten sabotieren → Bohrer ansetzen → Bohrer 45 s schützen (er klemmt ab und zu) → 3 Geldsäcke zum Fluchtwagen tragen (mit Sack langsamer) → Polizei 30 s aufhalten.
  - **Sabotage:** Zwei Treibstofftanks verminen → Wachen am Hauptdepot ausschalten → dritte Ladung setzen → zur Extraktion; die Tanks fliegen mit Explosion, Trümmern und Feuer in die Luft.
  - **Stellung halten:** Stellung beziehen → 3 Angriffswellen (55/60/60 s) mit Nachschubkiste dazwischen (Munition, Granaten, volle Gesundheit) → Rettungshubschrauber.
  - Lichtsäule und Bildschirm-Markierung mit Entfernung zeigen das aktuelle Ziel. Das HUD zeigt Aufgabe, Fortschritt, Leben und Zeit. Die Bots verteidigen bzw. greifen das aktuelle Ziel an.
  - Die alten Regelsätze (TDM, FFA, Duel, Gun Game, Hardpoint) stecken noch im Code (`modes.js`), sind aber im Menü ausgeblendet.
- **Explosionen:** Rote Fässer, Benzinkanister und Gasflaschen fangen nach Beschuss Feuer (Gasflaschen schießen mit einem Flammenstrahl umher) und explodieren nach ca. 1–2 s. Zu sehen sind ein Feuerball, der von weiß über orange zu dunkelrot abkühlt und in eine schwarze Rauchsäule übergeht, Funken, Glut, eine Staub-Druckwelle am Boden, ein Brandfleck und brennende Reste. Echte Physik-Trümmer (Bleche, Splitter, glühende Teile mit Rauchspur) fliegen weg und prallen ab. Kettenreaktionen sind möglich.
- **Treffer und Blut:** Blutnebel an Ein- und Austritt, Spritzer an Wänden dahinter (aus einer Dickenkarte gemalt: dünn hellrot, dick dunkel, glänzend nass mit Normal-Map), Blut läuft an Wänden herunter, Einschusswunden bleiben auf der Uniform sichtbar, Tropfen am Boden und Blutlachen unter Gefallenen. Getroffene Gegner zucken, knicken bei Beintreffern ein, humpeln schwer verletzt und bluten. Bei eigenem Schaden spritzt Blut auf den Bildschirm. Alles abschaltbar unter Settings → „Blut & Verletzungen“.
- **Waffen-Materialien:** eloxiertes Aluminium mit Klarlack und gebürsteter Struktur, brüniertes Stahl-Laufmetall, blanker Stahl am Verschluss, genarbtes Polymer, lackiertes Walnussholz, Gummi-Schaftkappe. Dazu Abzugsbügel, Abzug, Querstifte, Mündungsfeuerdämpfer/-bremse, Auswurffenster mit Hülse und Riemenbügel.
- **Bot-KI** in den Stufen Easy, Normal, Hard und Expert (jetzt deutlich weniger treffsicher: mehr Streuung, besonders bei den ersten Schüssen und im Laufen, und weniger Schaden): Reaktionszeit, Zielfehler mit Tracking, Deckung, Flankieren, Sliden, Ausweichen, Granaten, Hören von Schüssen und Navmesh-Pfadsuche.
- **6 Maps:** Downtown (Urban), Depot 9 (Warehouse), Training Town (Nuketown-Stil), Dune Outpost (Desert), Helix Labs (Facility), Skyline (Rooftops).
- **Menü:** filmische Kamerafahrt auf Augenhöhe durch die gewählte Map mit Soldaten im Vordergrund (volle Grafikpipeline), Glas-Panels, schmale Typografie, Deploy-Karte mit Map-Vorschau. Bereiche: Play, Loadout (Waffen, Equipment, Skins, Fadenkreuz), Weapons (Arsenal mit Werten), Map Select, Settings (Sensitivity, FOV 70–120, Grafik, Lautstärke, Fadenkreuz, FPS-Anzeige, Invert Mouse, Keybinds).

## Code-Struktur (`src/`)

- `missions.js`: Missionsablauf, Geisel (folgt per Navmesh), Bohrer, Geldsäcke, Sprengladungen, Rettungshubschrauber, Ziel-Beacon, Missions-HUD-Daten.
- `device.js`: erkennt Tablets und Handys und setzt dort ein leichteres Grafikbudget.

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
| `maps.js`, `mapbuilder.js`, `world.js`, `textures.js` | Maps und Rendering der Welt (abgerundete Geometrie) |
| `outskirts.js` | Umgebung außerhalb der Spielgrenze |
| `crates.js`, `cars.js`, `facade.js`, `decor.js`, `assets.js` | Gescannte Kisten, Autos, Fassaden, Straßenmöbel und Asset-Laden |
| `houses.js`, `blood.js` | Gebäudearchitektur je Umgebung (Dächer, Fenster, Balkone, Markisen); gemalte Blut-Texturen |
| `modes.js` | Spielmodi |
| `hud.js`, `menu.js` | Benutzeroberfläche |
| `audio.js` | Prozedurale WebAudio-Sounds |
| `effects.js`, `models.js` | Partikel, Tracer, Decals, Waffen- und Charaktermodelle |
| `config.js`, `settings.js`, `input.js` | Daten, Einstellungen, Eingabe |

## Lizenzen der Assets

- Texturen und Modelle: [Poly Haven](https://polyhaven.com), CC0 (gemeinfrei).
- Soldatenmodell: `Soldier.glb` aus den three.js-Beispielen (Mixamo-Rig), für das Spiel umgefärbt (`tools/fetch_assets.py`).
