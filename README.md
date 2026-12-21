# El club (nombre provisorio)

App para que un grupo de amigos lleve las estadísticas de sus partidos de fútbol 5, 7 u 8,
vote el MVP y las notas de cada partido, y compita en una tabla anual.

Hecha con **Expo** (un solo código para web, iPhone y Android) y **Supabase** (usuarios y base de datos).
Para ponerla en marcha, seguí [SETUP.md](SETUP.md).

## Qué hace (versión 0.1)

- Entrar con email y código (sin contraseña).
- Crear un club o unirse con un código / link de WhatsApp.
- Plantel: el admin carga jugadores; cada amigo "reclama" el suyo al entrar.
- El admin carga partidos (también con fecha pasada): resultado, goles, asistencias y **cierre obligatorio de la votación**.
- Votación de MVP y notas de 1 a 10: solo votan los que jugaron, nadie se vota a sí mismo, voto anónimo,
  hace falta que vote el 70% de los que jugaron. Las reglas se controlan en la base de datos, no solo en la app.
- Tabla anual (PJ, G, E, P, efectividad, goles, asistencias, G+A, GxP, G+AxP, MVP, puntos), filtrable por año/mes y ordenable.
- Perfil de jugador con stats, forma reciente y rachas.
- Confirmar asistencia al próximo partido y mandar la lista al grupo de WhatsApp.
- Importar los datos del prototipo (La Chiquileague).

## Dónde está cada cosa

- `src/logic/` reglas del juego (tabla, rachas, votación, importación), sin pantallas. Con tests.
- `src/app/` pantallas (cada archivo es una pantalla).
- `src/lib/` conexión con Supabase y lectura/escritura de datos.
- `src/ui/` piezas visuales y colores.
- `supabase/migrations/` la base de datos y sus permisos. `supabase/tests/` tests de esas reglas.

## Comandos

```
npm install
npm test          # corre todos los tests
npm run typecheck # revisa errores de tipos
npm run web       # abre la app en el navegador (necesita .env, ver SETUP.md)
```
