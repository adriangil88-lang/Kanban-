# Kanban EV digital — project notes (decoded data + decisions)

Workshop item 3589049550 "Kanban EV [ Scripted - All Expansions ]" (Glopper). Downloaded via
Steam API file_url -> /home/claude/work/kanban/mod.bin (BSON) -> mod.json, global.lua, assets/ (248 files, md5(url)[:16]).
Rules sources: rules/1a4525d01656a5fb.clean.txt (base rulebook 24p), rules/52edbd560317e569.clean.txt
(Reference book: SOLO rules + reference + SpeedCharger + Special Garage + Final goals + Perf goals).
FAQ (rulespal) has no answers retrievable; no official FAQ text available -> follow books phrase by phrase.

## User preferences (memory) that apply
- Keep going automatically (no "Sigue"); reschedule self every 3 min with send_later while work pending.
- DO NOT publish/update artifacts until user says so. Deliver local files only (SendUserFile ok).
- One agent at a time. Exact rules phrase by phrase; ambiguities -> design philosophy; player freedoms stay player's.
- Engine automatic actions must be announced by popup + OK (before they happen). Tables (dice) n/a here.
- Optional player decisions = popup at the moment. Stacking popup: tap on cell with several eligible pieces opens
  popup with real pieces and "Elegir" per piece; one piece -> picks directly; closes with X.
- AI optional decisions from self-learning (not always same): choices, movement, attack->(n/a), retreat, objective defense,
  positioning for future decisions, sacrifice, forcing rival decisions.
- 3 difficulty levels easy/medium/hard. Max-quality zip + separate "adequate" artifact. iPhone 14 Pro + PC(Edge) + iPad mini.
- Use mod's own images/models. 3D view required.

## Board / components (decoded)
Parts idx: 1 Autopilot,2 Battery,3 Body,4 Drivetrain,5 Electronics,6 Motor. Warehouses top: Motor,Autopilot,Battery; bottom: Body,Electronics,Drivetrain.
Models idx(lua): 1 City(green,val2),2 Concept(black,val6),3 Sports(red,5),4 SUV(blue,3),5 Truck(grey,4).
Board lanes top->bottom: Concept(4 asm spaces), SUV(3), City(3), Truck(3), Sports(4).
Car end values: City2 SUV3 Truck4 Sports5 Concept6. Part value track 2..6 (marker starts at 2).
Upgrade spaces per model (6): top row: Bank1 x3 (City), Bank1 x2 +none (SUV), Bank1 x2+none (Truck), Bank1+2none (Sports), Bank1+2none (Concept);
 bottom row: City 4PP,3PP,Book; SUV 3PP,2PP,Book; Truck 2PP,none,Book; Sports 1PP,none,Book; Concept none,none,Book.
Conveyor topology (inferred, matches rulebook examples): C0->T->R2 ; S0->R2 ; R2->{L2,R3}; L2->{EXIT2(1PP),L3}; City0->R3; R3->L3; L3->EXIT3(2PP);
 Tr0->R4 ; R4->{L4,R3}; L4->{EXIT4(1PP),L3}; Sp0->B->R4. Setup: each lane start car + a car on its first plate (T,R2,R3,R4,B).
 Solo Lacerda prefers vertical choice (top->bottom / bottom->top) over left; Turczi always left.
Test track: oval 10 spaces, striped at 0 and 5 (counterclockwise), pace car start on a striped. Max 4 cars behind pace car.
Claim cost behind pace: 1st:1, 2nd:2, 3rd:2, 4th:3 shifts. Cycle marker & week marker tracks: start(0),1,2,3. End when (cycle>=2&&week>=3)||(cycle>=3&&week>=2) after finishing the day.
Training track per dept: positions 0(start)..5; certified when pos>=3; expert at 5. Final training scoring 5/3/1.
Workstations: 2 per dept top=2 shifts bottom=3 shifts; Admin top=1 bottom=2. Max 4 shifts/day incl. banked.
Certification track: sections 0..5 (4 spaces each). Benefits:
 s0: [Bank1][Book][Voucher][-]
 s1: [3PP][Bank1][Book][Voucher]
 s2: [Gen speech + 2PP][Gen speech + Bank1][Gen speech + 1PP][Gen speech]
 s3: [4PP][Bank2][Book x2][Voucher x2]
 s4: same as s2
 s5: [5PP][3PP][1PP][-]
Player board: parts storage 5 (+1 Logistics cert), design desk 4 (+1 Design cert), speech slots 4 (+1 Admin cert), garages 5 (5th needs Assembly cert), double-upgrade tile locked until R&D cert. 5 speech tokens per player (1 on board at start).
Basic garage tiles (per color): GenericSpeech, Bank2, Voucher x2, Book x2, [locked/rightmost 5th: Voucher+GenericSpeech+Book+Bank1].
Expert tiles: none, Bank1, Voucher1, Book1, [5th: GenericSpeech].
Special (expansion) 7 tiles in 5th garage: (1)Upgrade 1 desk Design w/ supply Part later turn (2)train once in 2 different depts later turn (3)up to 5 shifts later turn
 (4)avoid one Sandra penalty (removed in Nice Sandra) (5)take a Design later turn+benefit (6)score endgame value of car placed here (7)place speech token on tile now; flip when used in Meeting.
Awards 20: 4 types x5: 2PP, Bank1, Voucher, Book. 3 per dept (2 in 2-3p), +Generic Speech on top for first expert.
Demand tiles 5: speech counts Truck2 Sports1 SUV3 Concept1 City3. (2 shown, set aside replaced.)
Kanban cards 12 (part idx slots s1..s6, s1=s2 double): {1,1,4,6,2,3},{5,5,4,6,2,3},{1,1,4,6,5,3},{3,3,4,6,5,2},{5,5,4,6,1,2},{3,3,4,6,2,1},{3,3,4,6,5,1},{2,2,4,6,3,5},{2,2,4,6,3,1},{1,1,4,6,2,5},{2,2,4,6,5,1},{5,5,4,6,1,3}.
 Placement: top gets first 2/first 4/last 2/last 4 slots (card rotation/shift) ; symbol adds part to warehouse if on same side as matching warehouse (top:1,2,6; bottom:3,4,5).
Perf goals 32 (+6 exp): 1: 2PP/car (3x) ; 2: 3PP/different model (3x); 3 Truck,4 City,5 Concept,6 Sports,7 SUV: 4PP/car of model (2x);
 8..13 Motor,Electronics,Body,Autopilot,Drivetrain,Battery(8 Motor,9 Elec,10 Body,11 Autopilot,12 Drivetrain,13 Battery): 4PP/upgraded design for part (2x);
 14: 2PP/upgraded design (3x); 15: 4PP/tested design (2x); 16 (Motor/Elec),17 (Body/Autopilot),18 (Battery/Drivetrain): 2PP/part of these types you have (3x);
 19 gar1/2, 20 gar2/3, 21 gar4/5: 4PP/car in those garages (2x); 22..26 cert R&D,Assembly,Logistics,Design,Admin: 4PP (1x);
 27: 2PP/design on board (3x); 28: 2PP/book (3x); 29: 3PP/dept certified (3x); 30: 2PP/part you have (3x); 31: 2PP/banked shift (3x); 32: 3PP/speech token still on board (3x).
 Expansion: S1 2PP per charger (3x); S2..S6: 4PP charger in pos 1..5 (1x).
Charger abilities: 1 R&D: may upgrade 1 design with supply part; 2 Assembly: no need to give upgraded parts first; 3 Logistics: bank 2 on Kanban; 4 Design: book when taking from Central; 5 Admin: +1 extra shift.
Final goal tiles 11 base + 4 expansion: see reference book p7 and p6 (texts in rules file).
Sandra tile red side: penalty: lose 1 + (5 - banked) if bank<5 (1 + each banked shift fewer than 5).  Nice Sandra: reward 1 per banked over 5.

## Progress (2026-12-06)
- src/: data.js, engine_core.js, assembly.js, dept_basic.js, dept_rd.js, scoring.js, engine.js (full game, random-play verified), ai.js (afterstate linear TD), train.js, evalw.js.
- web/: index.html, ui.js, scene.js (Three.js), weights.json. Browser full AI-only game verified (headless Chrome via /home/claude/work/shot2.py).
- Factory goals: 4p 2+2 tokens, 3p 2(lower)+1(higher), 2p 1+1. Tiles random 2 of [2..5] per category (assumed numbering).
- TODO: 2p/3p test-track overlay, special garage tiles (7), Delayed Tuning flip action, solo mode, mod OBJ models, piece positions refinement, offline zip/pwa, online learning verification, more training.

## v0.2 — Modo solitario (src/solo.js)
- opts.solo (3 jugadores: humano + Turczi(blanco, puesto superior, seat 1) + Lacerda(negro, inferior, seat 2, entrena desde la casilla 2)).
- Mazos: 10 cartas de Plan (+Reshuffle) con columna de 3, 18 de Selección, 9 de Dificultad (opts.soloDiff = ids o aleatorio 2).
- Los colegas actúan con popup OK ANTES de ocurrir (pending {type:'bot', kind: select|work|meeting}).
- Selección (carta T/B, departamento no válido -> siguiente), trabajo por departamento (I+D, Ensamblaje, Logística, Diseño, Admin), reciclaje de fin de día (elección del jugador si hay varios pares), puntuación de fin de semana, reunión (Lacerda = nº de reunión, izq->der, multiplicador máx.; Turczi 3, der->izq, x1), despido (<=0 tras fin de semana, reunión y puntuación final; dificultad 9 en cualquier momento), puntuación final y rangos.
- Interpretaciones: mapa de columnas de Diseño (I+D = tope de pilas de oficina), Intern = >=1 PP y >=2 diseños probados, el reciclaje ocurre antes de la reunión.
- Pruebas: src/sim_solo.js (RICH=900 node sim_solo.js 8).

## v0.3 — herramientas del jugador
- **Deshacer** (↶): cada acción propia guarda una instantánea (incluye la semilla del azar). Se vacía cuando actúa un rival. Si una acción consumió azar Y cambió recursos de un rival (PP, banco, libros, vales, piezas, diseños, coches, mano, entrenamiento, cargadores) se bloquea el deshacer hacia atrás (aviso en pantalla), porque repetirla no daría el mismo beneficio al rival.
- **Repetir turno del rival** (🎬 ×1 / ×½): se graba el último tramo de acciones no humanas desde una instantánea y se reproduce sobre una copia del estado, con cámara guiada y texto de cada acción. ■ Parar lo interrumpe.
- **Cámara guiada en el turno de la IA** (selector: ×1 / ×½ / libre): la cámara se desplaza a la zona (diseños, almacenes, ensamblaje, mejoras, pista de pruebas o tablero del jugador) y la acción se aplica tras una pausa.
- **Visor de PDFs** (📖 Reglas): desplegable con los 2 PDFs del mod (reglamento+libro de referencia, reglas en solitario), zoom, páginas y buscador con resaltado (ignora acentos y espacios raros del PDF). pdf.js y los PDFs van incrustados y se cargan al abrir el visor.
- **IA**: todas las decisiones (también pendientes: certificación, premios, garaje) pasan por AI.choose (valor afterstate aprendido + softmax por nivel). Se añadieron 8 rasgos de interacción con el rival (ventaja de coches/mejoras/certificaciones/PP/banco del rival, uso de la pista de pruebas por el rival, a quién evaluará Sandra) para que aprenda a forzar penalizaciones, negar recursos y posicionarse.

## v0.4 — interfaz y online
- **🧩 Ocultar/Mostrar fichas**: oculta todas las piezas dinámicas del 3D (el tablero queda limpio) y las restaura donde estaban.
- **✔ Confirmar mis acciones** (menú o botón; desactivado por defecto): resumen con Confirmar/Cancelar antes de ejecutar; vale con cualquier número de jugadores y también en online.
- **Acciones del rival iluminadas**: zona (rectángulo dorado pulsante) y anillos naranjas bajo las fichas que se movieron o aparecieron; se limpian al actuar tú.
- **Deslizamiento animado de fichas**: cada ficha se empareja con su posición anterior (mismo modelo/textura, la más cercana) y se desliza con un arco; 0,45 s en tus acciones y 0,6 s ×(1 o 2) en las del rival.
- **Doble toque**: en una zona del mapa (almacenes, diseños, ensamblaje, mejoras, pista, tablero de jugador) abre el desglose; en una carta/panel (clase .zc) abre un zoom grande.
- **Pantalla de inicio con partidas guardadas**: autoguardado en cada decisión + 3 ranuras (💾 Guardar), Cargar/Borrar desde el menú.
- **Horizontal/vertical**: en móvil apaisado el mapa ocupa toda la pantalla y las acciones salen en un desplegable + ▶ Ejecutar (☰ Lista abre la lista completa); en vertical el panel lateral se muestra con 📋. Clases dev-phone / dev-tablet / dev-pc ajustan tamaños.
- **Online WebRTC** (online.js): sin servidor de partida. El anfitrión genera un código, el invitado lo pega y devuelve otro; después los dos juegan en tiempo real. El anfitrión ejecuta el motor y la IA y retransmite cada acción; el invitado solo envía sus peticiones. Se usan servidores STUN públicos solo para descubrir direcciones. Limitaciones: ambos con la app abierta; con NAT estricto puede fallar sin servidor TURN.
- **Trabajadores y Sandra en el tablero**: coordenadas de los 10 puestos medidas sobre la imagen del tablero (pasillo amarillo, +2/+3 de cada departamento); cono rojo = Sandra (en su puesto o en su escritorio). Doble toque en el pasillo: ocupación de puestos.

## v0.5 — Pulido tipo comercial (uso personal)
- polish.js: audio sintetizado (WebAudio, sin ficheros), vibración, números flotantes de PP, ajustes (⚙: sonido, volumen, texto, alto contraste, daltónicos, sombras), tutorial guiado (menú → Tutorial), resumen final con desglose de puntos.
- scene.js: sombras suaves, luz hemisférica, resolución adaptativa (baja el render si <35 fps), paleta daltónica.
- PWA: manifest + sw.js (sin conexión al servirlo por http/https; el HTML autónomo no usa service worker). Autoguardado al cerrar/ocultar la app.
