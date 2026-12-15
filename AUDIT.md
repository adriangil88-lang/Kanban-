# Auditoría por autojuego (src/audit.js)

Uso: `node src/audit.js weights5.json 200 [mix|solo]`. Juega partidas completas (IA fácil/media/difícil, jugadas aleatorias, 2-4 jugadores, solitario, con y sin expansión, bonos de garaje, Sandra amable, planificador, ajuste experto/retrasado) y comprueba tras CADA acción:

| Comprobación | Regla del libro |
|---|---|
| Conservación de piezas (reserva + almacenes + reciclaje + jugadores + ensamblaje + mejoras + colegas) | Piezas fijas por tipo |
| Marcadores de entrenamiento dentro de rango; garaje ≤ 5 coches | Tableros de jugador / entrenamiento |
| Turnos usados ≤ turnos disponibles (base + banco) y ≤ tope de 4 | Fase de trabajo: «nunca más de 4 turnos al día» |
| Costes empíricos por acción (reclamar 1/2/2/3, entrenar 1, aportar 1, Kanban 1, diseño 1…) | Reclamar coches: 1, 2, 2 y 3 turnos |
| Máx. 4 coches tras el coche guía; ≤ 1 pieza igual por coche en ensamblaje | Pista de pruebas / Ensamblaje |
| Reserva de cargadores 2+3n y sin cargador repetido | SpeedCharger |
| Marcadores de certificación únicos; un trabajador por puesto | Certificación / selección |
| Fin de partida solo con (ciclo ≥2 y semana ≥3) o (ciclo ≥3 y semana ≥2) | «Final del juego» |
| PP nunca negativos (salvo solitario) y puntuaciones finales ≥ 0 | Puntos de rendimiento |
| Siempre existe una acción legal; ninguna excepción; toda partida termina | — |

Resultado: 200 partidas, 0 violaciones (ver cobertura en la salida de audit.js).
Revisado a mano contra el libro: reglas de cargadores (5 habilidades, reserva, 1 por turno, 1 PP por coche), objetivos de fábrica (parejas por tipo, fichas 2/1/1), reunión al final del día, fin de reunión (2 cartas restantes → 1 a la mesa, robar 2), costes de reclamar.
Pendiente de verificar con texto del libro: numeración de objetivos de certificación (2-5), «train2», rango Becario en solitario.

## Niveles de la IA (src/evallv.js, 90 partidas c/u contra 1-3 jugadores aleatorios)
Fácil 34 % (58 PP) · Medio 43 % (62 PP) · Difícil 57 % (73 PP): fácil < medio < difícil.

## v0.3 — oráculos independientes (audit.js)
200 partidas (49.720 acciones), 0 violaciones. Comprobado frente al reglamento (p.17-19, 24): evaluación de Sandra (criterios ≤2 / ≥2 nice, pérdida 1+(5−banco), tope PP≥0 salvo solitario, sandraAvoid), puntuación de fin de semana (mejoras del modelo + diseños probados por coche; marcador de semana), puntuación final (coches, banco, fichas+libros+vales, entrenamiento 1º, suma total, flag "probado" = mejorado con coche del modelo en garaje, fichas de Discurso gastadas ≤ disponibles).
Pendiente de confirmar con imágenes (no hay texto): numeración de objetivos de certificación 2–5, regla Becario, columna Diseño en solitario, puntuación de reunión.

## v0.5 — Verificación contra las texturas del mod (losetas de objetivos)
- Losetas de objetivo de certificación del mod: numeradas 2, 3, 4, 5, cada una con ficha de discurso "1/2" → coincide con el motor (`mk()` elige 2 de [2,3,4,5]).
- 15 losetas de objetivos finales (11 base + 4 expansión) leídas de las imágenes: condiciones y PP (6/7/8) coinciden con `FG` de data.js en todas (el orden impreso de las losetas difiere del índice interno, pero el contenido es idéntico).
- Pendiente de verificación solo por icono: departamentos exactos de las losetas "certificado en X e Y".

## v0.6 — Oráculo de acciones independiente (auditoría frase a frase)
Reglas recalculadas desde el texto del libro (sin código del motor) y comparadas tras cada acción, en 200 partidas IA vs IA (47 288 acciones, niveles fácil/medio/difícil, 2–4 jugadores, solitario, con y sin expansión):
- **Costes en turnos** (libro): Proveer 1; Seleccionar diseño 1 por diseño; Emitir orden Kanban 1; Recoger piezas 1; Recibir vale 1; Mejorar 1 (0 si es gratis por bonus); Reclamar coches 1/2/2/3 según posición; Deberes con libros 0; Reciclaje 0.
- **Efectos:** formación +1 (tope), libro −1 y +1 de formación, vale +1, banco +1 por Kanban (neto de turnos banqueados gastados), diseño +1 en el escritorio, Recoger = todas las piezas posibles hasta llenar el almacén, Proveer mueve una pieza (o vale) al montaje, Reclamar devuelve el diseño, el modelo coincide con el coche de la pista, Mejorar ocupa 1 hueco y gasta pieza/vale.
- **Coche guía** al terminar el turno = posición previa + coches reclamados + tarea de Sandra en I+D; marcador de reunión si cruza una raya.
- Ya existentes: Sandra (puntos), puntuación de fin de semana, totales finales, conservación de piezas/diseños, rangos, un trabajador por puesto.
**Hallazgo real corregido:** la tarea de Sandra en I+D («Advance the Pace Car 1 space») solo avanzaba el coche guía si había coches en la pista; el libro no pone condición. Ahora avanza siempre (y puede activar la reunión).
**Falsos positivos del oráculo (ajustados con el libro):** Recoger está limitado por el almacén; el banco ganado con Kanban es neto de turnos banqueados pagados; los coches reclamados salen de la pista al terminar de reclamar, no en cada reclamación.
**Prueba de mutación:** 4 errores inyectados (formación +2, coste de reclamar +1, vale sin ganancia, recogida parcial) → los 4 detectados.
**Sin verificar por texto** (solo en imágenes de tablero/losetas o no incluido en el texto extraído): longitud de la pista (6/8/10), capacidad de almacén 5/6, coste del cargador, banco +2 del cargador 2, reglas de la expansión no presentes en el texto, dpto. exacto de losetas de certificación.
Resultado: 0 violaciones en 200 partidas.

## v0.7 — Verificación total con el oráculo (libro + guion del mod)
Nueva fuente independiente: el guion global.lua del mod (cuenta de componentes, cargadores y premios por número de jugadores). Oráculo de preparación + conservación de componentes, 240 partidas mixtas + 60 solitario, 0 violaciones tras corregir:
1. **Premios de entrenamiento:** el libro (paso 22) y el mod ponen 3 por departamento con 4 jugadores (el motor ponía 4); 2 con 2–3 jugadores; **1 en solitario** (el motor ponía 2).
2. **Piezas:** el libro dice 60 piezas, 10 por tipo (el motor usaba 8 por tipo).
3. **Componentes limitados** («All components are limited»): 16 libros y 11 vales en total; ya no se crean al ganarlos si no quedan en la reserva, y «Recibir vale» no se ofrece sin vales.
4. Tarea de Sandra en I+D avanza siempre el coche guía (v0.6).
Verificados sin cambios: cargadores 8/11/14 (guion), fichas de discurso de objetivos de fábrica 2p 1+1, 3p 2+1, 4p 2+2, solitario 1 objetivo por tipo con 1 ficha, 35 diseños (7 por modelo), 40 coches (8 por tipo), 3 tipos en reciclaje, 6 piezas en almacén, 15 PP, 1 vale, 1+4 fichas de discurso, mano de 3 (4 en solitario) y 2 Kanban, Lacerda empieza en la 2.ª casilla.
Pruebas de mutación: 5 errores inyectados, 5 detectados.
Pendiente (solo en imágenes/expansión): longitud de la pista 6/8/10, capacidad de almacén 5/6, costes de cargadores, textos de la expansión.

## v0.8 — Verificación externa (internet)
Confirmado con reglas oficiales (Tabletopia/Meepletron), Upgrade Pack (RulesPal) y reglas de Kanban Drivers:
- Almacén: 5 plazas base; certificación de Logística = +1 (6). Recoger = cualquier nº de piezas de un almacén, limitado por espacio. Motor: OK (storageCap).
- Cargadores: reserva 2+3/jugador (8/11/14); coste 1 turno; 1 por turno; 5 habilidades con el texto del motor; fin de partida 1 PP por coche en garajes por cargador. Motor: OK.
- Certificaciones por departamento: Diseño +1 diseño; Logística +1 pieza; Ensamblaje 5.º garaje; I+D desbloquea doble mejora; Administración +1 ficha de discurso. Motor: OK.
- Máx. 4 coches tras el Pace Car; el Meeting se activa al alcanzar/cruzar casilla rayada. Motor: OK.
Sin fuente textual (solo en imagen del tablero): longitud exacta de la pista (6/8/10 es suposición), departamentos de las losetas de certificación.
Dudoso: un resumen comercial dice que el cargador se toma en I+D o Administración; las reglas oficiales solo citan Administración (motor: Administración).
Verificado por imagen (overlays del mod ov2/ov3 y pista impresa del tablero, contando casillas): 2 jug. = 6 casillas (3 arriba + 3 abajo, curvas incluidas), 3 jug. = 8 (curvas de 1 casilla), 4 jug. = 10 (curvas de 2 casillas). 2 casillas rayadas enfrentadas (a trackLen/2). Motor: OK (6/8/10, stripes [0, len/2]).
Losetas de certificación (Factory Goals de tipo «Certificaciones»): según el reglamento (setup 5, pág. 16) NO pertenecen a un departamento concreto; se colocan en los espacios numerados sobre la pista de certificación (5A) y puntúan por NÚMERO de certificaciones (2..5), igual que las de coches (I+D) y diseños mejorados (I+D). Motor: s.factory.cert con umbrales 2..5, checkFactory tras certificar. Resuelto: no existía dato pendiente.

## v0.9 — Entorno 3D y piezas
Cielo y mesa de mármol del mod; objetivos finales/de fábrica, rendimiento, demanda, premios, reserva, bandeja por jugador (garajes, turnos en banco, cargadores, formación) y marcadores de certificación. Losetas con reglas: generadas desde datos del motor; cielo, mesa y discos de turno: imágenes del mod. Auditoría sin cambios.

## v0.9b
Tableros de jugador con las texturas originales del mod (2000 px, por color); piezas también para los bots; zona de cámara «objetivos» (doble toque al norte del tablero).

## v1.0 — Auditoría frase a frase (reglas vs motor)
Corregidas (violaciones reales): 1 sola ficha de Objetivo Final (antes 3); pilas de diseño 9/9/9; eliminado bonus extra al tomar los 4 diseños de beneficio; ficha de Discurso genérico por Demanda se convierte al instante; coche retirado de la pista de ritmo vuelve a la reserva; bloqueo de Sandra en 2J/solo siempre; Recoger elige el número de piezas; ficha de Reunión va en el Objetivo jugado ese turno; solo: marcadores de certificación de colegas contados desde la derecha.
Falsos positivos: ninguno pendiente. Oráculo 100 partidas: sin violaciones; mutaciones train/claimcost/tokens/voucher/collect detectadas; nuevos checks setup-final-goal-one-tile y setup-design-stacks-9.
Sin verificar: texto de FAQ por pregunta (solo resúmenes), nº de espacios de ensamblaje y fichas Demanda sin re-contrastar con imagen, IA no reentrenada tras los cambios.

## v1.0b — Tercer oráculo (src/audit3.js, modelo sombra por diferencias)
Cubre Ensamblaje (parte distinta, huecos, Mejoradas primero salvo Cargador 2, voucher, conservación de coches por modelo, Pace Car ≤4), Logística (recoger n ≤ almacén y capacidad, otros almacenes intactos, Kanban 1 robo), I+D (reclamar: diseño/coche/garaje, mejorar: ≥2 PP, hueco libre, pista de valor +1/+2 doble), Reciclaje (≤3 distintas, intercambio) y conservación global de 40 coches (incluye los de los Colegas en solitario).
Resultado: 120 partidas normales + 60 solitario → 0 violaciones. Mutaciones detectadas: coches, almacén, Pace Car, PP de mejora.
Falsos positivos descartados al construirlo: Cargador de posición 2 (orden de piezas mejoradas), mejora doble (+2 en pista de valor), coches reclamados que salen de la pista al terminar el turno, coches guardados por los Colegas.

## v1.0c — Cuarto oráculo (src/audit4.js, estructura del día y Sandra)
Cubre: orden de selección (día 1 por pista de certificación de derecha a izquierda; después el orden de trabajo del día anterior), orden de trabajo de arriba abajo, nadie repite departamento dos días, en 2 jugadores/solitario no se entra donde está Sandra, puesto libre, Sandra (no actúa el día 1; destino = siguiente departamento con hueco, en su turno de selección; en Administración se sienta; tareas: Ensamblaje vacío, Logística ≤1 pieza por almacén, Diseño sin huecos), certificación (bandera y sección ≤ certificaciones) y unicidad/conservación de las losetas de Diseño.
Resultado: 120 partidas normales + 60 solitario → 0 violaciones. Mutaciones detectadas: destino de Sandra, ensamblaje sin vaciar, loseta duplicada, certificación no marcada.
Falsos positivos descartados: orden de selección con los Colegas (solo se ve al humano), Sandra al escritorio actúa al final, marcador de certificación se mueve al elegir hueco, losetas retiradas en solitario al fin de semana, ws tras la elección previa en la misma acción.

## v1.0d — Quinto oráculo (src/audit5.js, puntuación final)
Recalcula desde el texto de «Final Scoring» (p. 24) y de la lista de Objetivos Finales del libro de referencia, sin usar scoring.js ni dept_rd.js: Objetivo Final (mejor subconjunto de logros con 1 ficha de Discurso cada una, propias + genéricas), 1 PP por turno en banco, 1 PP por ficha/libro/vale restante, posiciones de entrenamiento 5/3/1 (empates por entrenamiento más reciente), coches (City 2, SUV 3, Camión 4, Deportivo 5, Concept 6), cargadores × coches, diseños probados, total y ganador con desempates (coches, probados, banco). Comprueba además que cada condición de cada loseta es una frase del libro con ese PP.
Prueba sintética: 6 000 estados finales aleatorios (400 por loseta, 15 losetas, 39 condiciones distintas) comparados con el motor.
Resultado: 100 partidas + sintética → 0 violaciones. Mutaciones detectadas: valor de coche, condición de Objetivo Final (también en la sintética).
Ambigüedad anotada: las fichas de Discurso genéricas que quedan junto al tablero (sin hueco) se cuentan como «en tu tablero» al puntuar 1 PP; el libro dice «on your Player board». Sin cambio hasta que decidas.
