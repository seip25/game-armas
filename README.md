# Game Armas

Prototipo web de un shooter con la cámara del celular. La cámara es el campo de batalla: los bots aparecen sobre lo que ve el celular y vos les disparás con el arma que elegiste.

Hecho con HTML, CSS, JavaScript y [three.js](https://threejs.org) (incluido en `vendor/`, sin build ni dependencias).

## Cómo se juega

- Elegí arma: **pistola** (precisa), **rifle** (automático) o **escopeta** (perdigones, corta distancia).
- Tenés **100 de vida**. Cuando baja de 30 escuchás el latido y la pantalla se desatura.
- Disparo al cuerpo o a la cabeza: la cabeza hace mucho más daño (la pistola mata de un tiro a la cabeza).
- **Enemigos por tema** (se elige antes de jugar):
  - **Zombis**: Zombi (si no le das en la cabeza se cae y **se vuelve a levantar**), Corredor (rápido, en zigzag), Escupidor (ácido a distancia), Tanque (**explota al morir**). Jefe: **Abominación** (invoca zombis).
  - **Robots**: Soldado, Explorador (zigzag), Fantasma (**se teletransporta**), Pesado (ráfagas de 3). Jefe: **JEFE** (ráfagas de 5).
  - **Arañas robot**: Araña (rápida, **salta** sobre vos), Araña láser (torreta). Jefa: **Reina araña** (suelta arañas).
  - **Vampiros**: Vampiro (se teletransporta y **te roba vida**), Murciélago (vuela). Jefe: **El Conde** (invoca murciélagos).
  - **Mixto**: un poco de todo. Cada 5 oleadas aparece el jefe del tema.
- Los enemigos a distancia avisan con un **láser**; los cuerpo a cuerpo **cargan el golpe** (ojos que parpadean en rojo). Matalos o, en AR, alejate.
- **Granadas y botiquines en el piso**:
  - Los bots sueltan granadas o botiquines al morir, y desde la oleada 2 aparece una granada al inicio de la ola.
  - **Mirá un ítem durante 0,6 s** para agarrarlo a distancia (en AR también podés caminar encima).
  - **Disparale a una granada del piso** para hacerla explotar en el lugar.
  - Mantené el botón de granada (o la tecla **G**) para apuntar con la trayectoria y soltá para lanzar.
- **Rachas**: eliminá bots seguidos (menos de 3 s entre bajas) para multiplicar puntos (**DOBLE**, **TRIPLE**, **¡IMPARABLE!**).
- Antes de disparar, el bot te apunta con un **láser rojo**. Matalo o esquivalo.
- Las flechas rojas en el borde marcan bots fuera de la vista; parpadean en amarillo cuando te están apuntando.

## Modos de cámara

| Modo | Dónde | Cómo funciona |
| --- | --- | --- |
| Realidad aumentada (WebXR) | Android con Chrome y ARCore | Detecta el piso real (hit-test) y para a los bots sobre él. Te podés mover por la habitación para esquivar los láseres. Tocá la pantalla para disparar. |
| Cámara + giroscopio | iPhone (Safari) y cualquier Android | La cámara trasera va de fondo y el giroscopio gira la vista. Los bots aparecen alrededor tuyo. Tocá la pantalla o el botón FUEGO. |
| Prueba en PC | Navegador de escritorio | Sin cámara (o con `?nocam` en la URL) muestra una arena 3D completa. Arrastrá para mirar, clic o espacio para disparar, R para recargar, G para granada. |

## Probarlo

La cámara solo funciona con **HTTPS** (o `localhost`).

- GitHub Pages: el sitio se publica desde la rama `main`.
- Local: levantá un servidor estático dentro de esta carpeta y abrí `http://localhost:8080` (o `http://localhost:8080/?nocam` para ir directo a la arena sin cámara).
  Para el celular en la misma red necesitás HTTPS, por ejemplo con `npx localtunnel --port 8080` o `cloudflared tunnel --url http://localhost:8080`.

## Estructura

```
index.html        Menú, HUD y pantallas
css/style.css     Estilos
js/main.js        Juego: modos de cámara, oleadas, disparo, granadas, HUD
js/gfx.js         Renderer, entorno PBR, sombras, arena 3D y geometrías
js/particles.js   Sistema de partículas GPU (chispas y humo)
js/weapons.js     Estadísticas y modelos 3D detallados de las armas
js/enemies.js     Enemigos: temas, modelos (robot, zombi, vampiro, murciélago, araña) y habilidades
js/online.js      Cliente WebSocket (salas, reconexión, modos contra bots)
js/pose.js        Detección de personas (MediaPipe Pose) para el online
server/index.js   Servidor WebSocket en Bun
js/pickups.js     Granadas y botiquines en el piso
js/grenades.js    Física y temporizador de granadas lanzadas
js/look.js        Control de vista con giroscopio o arrastre
js/fx.js          Fogonazo, trazadoras, explosiones, casquillos y sacudida
js/audio.js       Sonidos sintetizados con WebAudio
vendor/           three.js r187 (licencia MIT)
```

## Online

Salas con código, contraseña opcional y link para compartir (WhatsApp). Servidor WebSocket en Bun (`server/index.js`).

| Modo | Cómo funciona |
| --- | --- |
| 1 vs 1 / Equipos / Todos contra todos | Contra personas reales: MediaPipe Pose detecta cuerpo y cabeza en la cámara. |
| **Carrera** (1, 2 o 3 min) | Todos pelean contra los mismos enemigos; la baja es de quien lo remata primero y gana quien sume más puntos. A mitad de tiempo aparece un jefe. Caer resta 100 y volvés en 3 s. |
| **Horda cooperativa** (30, 50, 100 o 150) | Entre todos eliminan la misma horda. Aparecen jefes a mitad de camino. Si caen todos a la vez, gana la horda. |

En los modos contra bots los enemigos son **compartidos**: el servidor decide cuáles aparecen, cuánta vida tienen y quién los mató, y cada celular los dibuja en su propio espacio (no coinciden en el lugar físico). Si otro jugador le pega a un enemigo, ves bajar su vida; si lo mata, desaparece también en tu pantalla. Con más jugadores aparecen más enemigos a la vez. Se puede entrar a mitad de partida.

La tabla de enemigos del servidor (`BOT_TYPES` y `BOT_THEMES` en `server/index.js`) tiene que coincidir con `ENEMY_TYPES` y `THEMES` de `js/enemies.js`.

Para probar local: `bun run server/index.js` y abrí `http://localhost:8080/?nocam&ws=ws://127.0.0.1:3006/ws`.

## Rendimiento

- Cantidad de luces fija (se reciclan): agregar o quitar luces obligaba a recompilar todos los shaders y causaba micro cortes al matar o explotar.
- Efectos, partículas, casquillos y textos flotantes reciclados (sin basura para el recolector).
- Geometrías compartidas entre enemigos y shaders precompilados al cargar.
- Resolución adaptativa según los FPS y luces que copian el color y el brillo de la cámara real.

## Próximos pasos

- Integración en Next.js con un iframe a pantalla completa (`allow="camera; xr-spatial-tracking; accelerometer; gyroscope"`).
