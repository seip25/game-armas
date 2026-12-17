# Game Armas · modo offline contra bots

Prototipo web de un shooter con la cámara del celular. La cámara es el campo de batalla: los bots aparecen sobre lo que ve el celular y vos les disparás con el arma que elegiste.

Hecho con HTML, CSS, JavaScript y [three.js](https://threejs.org) (incluido en `vendor/`, sin build ni dependencias).

## Cómo se juega

- Elegí arma: **pistola** (precisa), **rifle** (automático) o **escopeta** (perdigones, corta distancia).
- Tenés **100 de vida**. Cuando baja de 30 escuchás el latido y la pantalla se desatura.
- Disparo al cuerpo o a la cabeza: la cabeza hace mucho más daño (la pistola mata de un tiro a la cabeza).
- **Tipos de bots**:
  - **Soldado**: equilibrado.
  - **Explorador**: rápido, menos vida y se mueve en zigzag.
  - **Pesado**: blindado, dispara ráfagas de 3 tiros.
  - **JEFE**: aparece cada 5 oleadas con barra de vida fija y ráfagas de 5 tiros.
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
js/enemies.js     Bots: tipos, modelo articulado, barra de vida y desarme
js/pickups.js     Granadas y botiquines en el piso
js/grenades.js    Física y temporizador de granadas lanzadas
js/look.js        Control de vista con giroscopio o arrastre
js/fx.js          Fogonazo, trazadoras, explosiones, casquillos y sacudida
js/audio.js       Sonidos sintetizados con WebAudio
vendor/           three.js r187 (licencia MIT)
```

## Próximos pasos

- Online 1 vs 1 y por equipos con salas (link + contraseña) sobre WebSocket con Bun.
- Detección de personas con MediaPipe Pose para tiros al cuerpo y a la cabeza contra jugadores reales.
- Integración en Next.js con un iframe a pantalla completa (`allow="camera; xr-spatial-tracking; accelerometer; gyroscope"`).
