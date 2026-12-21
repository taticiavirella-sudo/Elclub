# Él club (nombre provisorio)

App para que un grupo de amigos lleve las estadísticas de sus partidos de fútbol 5, 7 u 8,
vote el MVP y las notas de cada partido, y compita en una tabla anual.

## Qué hay por ahora

`src/logic/` tiene las reglas del juego, sin pantallas ni base de datos:

- `stats.ts`: tabla anual (PJ, G, E, P, puntos 3/1/0, efectividad = puntos obtenidos / posibles,
  goles, asistencias, G+A, GxP, G+AxP, MVP). Para tener efectividad hay que jugar el 51% de los partidos.
- `streaks.ts`: rachas de victorias y sin perder.
- `voting.ts`: votación de MVP y notas (solo votan los que jugaron, nadie se vota a sí mismo,
  quórum del 75%, cierre en la fecha que fija el admin).
- `importPrototype.ts`: pasa los datos del prototipo (La Chiquileague) a la app nueva.

Cada archivo tiene su `.test.ts` con ejemplos que muestran cómo funciona.

## Cómo correr los tests

```
npm install
npm test
```
