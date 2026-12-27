# Hockey Franchise Guide

Guía no oficial para llevar el modo Franquicia de **NHL 27** al día con la temporada real 2026-27. Es la versión de hockey de Baseball Franchise Guide: una sola temporada, la actual, sin eras.

- **Agenda y día de partido**: el calendario real de 84 partidos, con resultados, porteros probables, líneas y claves de cada partido.
- **Liga**: clasificación (G-P-OTL y puntos) con el power ranking, resultados y cuadro de playoffs. La de tu partida es una opción del inicio (en ordenador, una sección); la liga real se abre desde su logo, después de Historia.
- **Partido real**: en Liga real → Resultados, cada partido abre su página con goleadores, líderes, pabellón, público y cómo queda cada equipo. Los líderes salen de SportsDataverse (`scripts/build-games.mjs`, diario). El box score y el resumen en vídeo son búsquedas de Google: no se enlaza a la web de la NHL.
- **Traspasos, fichajes, retiradas y draft de 2026**: los reales, para copiarlos en tu partida, y un asesor para los tuyos.
- **Plantillas** de los 32 equipos. Las medias (OVR) son estimadas a partir de estadísticas reales y llevan `~` delante; las del juego las sustituyen al ponerlas con fotos de la pantalla, con un CSV o a mano.
- **Líneas con una foto**: en Game Day, las de tu equipo y las del rival se rellenan desde la cámara o la galería, con revisión antes de guardar. De «Edit Lines» de NHL 27 lee también la media de cada jugador.
- **X-Factors**: en Game Day, los de los dos equipos, leídos de «Overview X-Factor» (`src/xfactorOcr.ts`). La pantalla solo enseña las habilidades del jugador elegido; las de los demás se ponen con otra foto o a mano.
- **Lesionados**: se marcan en las plantillas, con quién ocupa su puesto. Salen de las líneas, de los duelos y de la portería hasta que los marques como recuperados.
- **Fotos**: lee pantallas del juego en el propio dispositivo, sin subir nada. Usa el lector de la app de baloncesto (`src/ocr.ts`), con una segunda lectura para las fotos difíciles.
- **Pantallas de NHL 27**: el calendario con tus resultados (`src/calendarOcr.ts`) y la clasificación que lleva al lado, Box Scores, la pantalla del próximo partido (`src/nhlScreens.ts`) y el final del partido, con el resultado y las estadísticas de los dos equipos (`src/finalOcr.ts`), que luego se ven en Game Day. De Box Scores salen también los resultados de los demás equipos, que se ven en Liga → Tu partida → Resultados. Los números del juego se reconocen por su forma (`src/gameDigits.ts`, con las formas en `src/data/game-digits.json`). Probado con fotos reales de una tele.
- **Previa del partido**: de «Matchup» y «Grudge Match», en el menú principal de NHL 27, salen los números de los dos equipos con su puesto en la liga, los líderes en puntos y el último partido entre ambos (`src/matchupOcr.ts`). Se ven en Game Day y en las claves del partido. Esas pantallas solo llevan los logos: de quién es cada lado lo dicen los nombres de los jugadores.
- **La previa como noticia**: antes de cada partido, Game Day cuenta cómo llega cada equipo con frases hechas a partir de tu partida: resultados, clasificación, calendario, lesionados y «Matchup» (`src/gameStory.ts`). Con las estadísticas de tus partidos cuenta también cómo fue el último duelo y qué se repite en los más recientes (`src/gamePlay.ts`). Si faltan los del rival, usa su forma real y lo dice.
- **La crónica**: los partidos con estadísticas del final llevan en Game Day una crónica: cómo fue el juego, los goles y las superioridades, cómo queda tu equipo (`src/gameReport.ts`) y qué rivales y giras fuera de casa le esperan (`src/nextStretch.ts`). Sale solo de los datos guardados: no dice quién marcó ni cuándo, porque esa pantalla no lo enseña.
- **Partidos especiales**: la agenda, la previa, la crónica e Historias señalan los partidos que son más que uno cualquiera (`src/special.ts`): los que pueden meterte en puestos de playoffs o sacarte de ellos (o clasificarte y eliminarte matemáticamente), los que se juegan el liderato de la división, los rivales directos, los reencuentros de los últimos playoffs, las rivalidades de la liga, las cuentas pendientes y los que se juegan en otra pista. Cuentan también cómo va la serie de la temporada. Lo que cambia en la clasificación solo se dice con una leída en los 10 últimos días y con 10 partidos por equipo. La lista de rivalidades sale de Wikipedia.
- **Tu juego** (Inicio → Tu equipo): el balance en casa, fuera y en los últimos 10, y hasta tres consejos con lo que más separa tus victorias de tus derrotas: tiros, tiempo en ataque, saques, pases, penalizaciones, superioridades, casa o fuera, partidos por un gol y dos días seguidos (`src/teamPlay.ts`). Solo salen si hay partidos suficientes y la diferencia es clara.
- **Historias de tu liga** (Inicio → Liga → Historias): la portada de un periódico hecha con frases por reglas (`src/leagueStory.ts`). Lleva la historia de la semana, los cinco más fuertes y las carreras por las divisiones y por la última plaza de playoffs. Sale de la clasificación, las plantillas, los resultados de Box Scores y, en la primera temporada, la comparación con la liga real. La app guarda cada clasificación que lees en la temporada (`saveStandings.before`): con ellas se dice quién sube y quién baja, se dibuja «La progresión» de cada división y se enriquecen también la previa y la crónica (`src/progress.ts`).
- **Líderes de la liga** (Inicio → Liga → Historias): los diez mejores en puntos, goles, asistencias y lo que enseñe «League Leaders», leídos de una foto (`src/leadersOcr.ts`), con los de tu equipo marcados (`src/leaders.ts`).
- **La directiva**: al empezar la temporada eliges un objetivo (Inicio → Tu equipo → Objetivo) y la directiva opina sobre cómo vas: en qué estado está, por qué, cuántos puntos te pide en cada tramo de siete partidos y qué dice en cada examen (partidos 21, 42, 63 y 84). La previa y la crónica cuentan qué se juega cada partido, y al acabar da su veredicto. Son reglas (`src/board.ts`) y solo es una opinión: no cambia nada de la partida.
- **Tramas** (Inicio → Tu equipo → Tramas): las malas rachas, las buenas, tus traspasos y los rivales que se te atragantan se cuentan por capítulos, con su principio y su final (`src/storylines.ts`). Salen de los resultados que apuntas, las clasificaciones que lees y tu registro de traspasos.
- **Noticias de los playoffs**: Historias, la previa y la crónica cuentan cómo va la serie, qué cambia cada partido y, si va bien, quién puede ser el siguiente rival (`src/seriesStory.ts`). Salen del cuadro y de los marcadores: en playoffs no se guardan las estadísticas del final.
- **Cuadro de playoffs con una foto**: encuentra los equipos por su nombre y las victorias de cada serie, y pide revisar lo que no se lee bien (`src/bracketOcr.ts`). Solo se ha probado con pantallas inventadas.
- **Fuentes y licencias**: en la portada y en los ajustes, junto al aviso de app no oficial.
- Español e inglés, tema claro y oscuro. Los datos se guardan en el dispositivo.

## Desarrollo

```bash
npm ci
npm run dev     # servidor local
npm run build   # comprueba los tipos y genera dist/
```

## Datos reales

Todo sale de Wikipedia y se rehace con:

```bash
node scripts/build-schedule.mjs   # calendario y resultados
node scripts/build-stats.mjs      # últimas temporadas de cada jugador (solo los que faltan)
node scripts/build-defense.mjs    # minutos y datos defensivos (una vez al año)
node scripts/build-rosters.mjs    # plantillas de los 32 equipos
node scripts/build-moves.mjs      # traspasos, fichajes, retiradas y draft
```

`.github/workflows/real-data.yml` lo hace cada tres horas durante la temporada, `rumors.yml` recoge titulares de mercado cada hora (Pro Hockey Rumors y ESPN) y `pages.yml` publica la app en GitHub Pages con cada cambio en `main`.

Las medias estimadas salen de `scripts/estimate.mjs`: ordena a delanteros, defensas y porteros por lo que han producido y jugado en las tres últimas temporadas. A los defensas les cuentan además los minutos en pista, el +/- frente a sus compañeros, los tiros bloqueados y los discos ganados y perdidos. No ve el trabajo defensivo de los delanteros. No usa datos de EA.

Los datos de Wikipedia tienen licencia CC BY-SA 4.0. Los defensivos salen de [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data), con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), resumidos por temporada. De ahí salen también los líderes de cada partido.

El cuadro real de playoffs es una proyección de la clasificación: los resultados reales de abril habrá que añadirlos entonces.

App de aficionados, sin relación con la NHL, la NHLPA ni EA. No incluye logos ni marcas.
