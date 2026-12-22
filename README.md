# Game Armas

Prototipo web de un shooter con la cámara del celular. La cámara es el campo de batalla: los bots aparecen sobre lo que ve el celular y vos les disparás con el arma que elegiste.

Hecho con HTML, CSS, JavaScript y [three.js](https://threejs.org) (incluido en `vendor/`, sin build ni dependencias).

## Cómo se juega

- Elegí **arma principal** y **secundaria**, y cambiá entre las dos con el botón **⇄** (tecla **Q**). Cada una guarda sus balas.
  - Principales: **rifle** (automático), **escopeta** (perdigones), **francotirador** (mira con zoom con el botón de mira o la tecla **E**; atraviesa 2 enemigos) y **subfusil** (muy rápido).
  - Secundarias: **pistola** (precisa), **revólver** (mucho daño, 6 balas) y **doble pistola** (una en cada mano, dispara alternando).
  - El arma que tenés guardada **se recarga sola a los 3 segundos** (por ejemplo, el rifle mientras usás el revólver).
- **Dificultad**: Fácil, Normal o Difícil. Cambia cuántos enemigos hay a la vez, qué tan seguido aparecen, cuánto pegan y qué tan rápido apuntan. En las salas contra bots la elige el anfitrión.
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
  - **4 tipos de granada**: **explosiva**, **cegadora** (aturde a los enemigos; si la mirás, también te encandila), **hielo** (los congela y después quedan lentos; congelados reciben 50 % más de daño) e **incendiaria** (deja fuego en el piso unos segundos). Los círculos sobre el botón eligen el tipo (teclas **1** a **4**).
  - Para tirarla: **arrastrá el ícono de la granada hasta donde la querés tirar** y soltá (cae justo ahí; soltarla sobre el botón cancela). También podés mantener el botón y soltar para tirarla hacia adelante. Usa su propio dedo, así podés seguir disparando con el otro.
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
js/enemies.js     Enemigos: temas, habilidades y animación
js/enemyModels.js Modelos de enemigos: material único, colores y variantes por tipo
js/models.js      Carga de modelos GLB y skins; une las piezas de armas e ítems
js/bloom.js       Brillo de la calidad Ultra
js/perf.js        Calidad automática por niveles e indicador de FPS
js/perks.js       Cartas de mejora entre oleadas (offline): lista, sorteo y efecto en las armas
js/missions.js    Misiones diarias que desbloquean skins
js/egg.js         Huevos de la reina araña
models/           Modelos GLB (enemigos, armas, ítems)
tools/blender/    Scripts que generan los enemigos en Blender (build_all.py exporta los cinco)
js/online.js      Cliente WebSocket (salas, reconexión, modos contra bots)
js/spectate.js    Transmisión en vivo para espectadores (WebRTC)
js/pose.js        Detección de personas (MediaPipe Pose) para el online
js/target.js      Fijar a los rivales: reconoce a cada uno por su ropa y descarta a quien no juega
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
| **1 vs 1** (al mejor de 3 sets) | Contra una persona real: MediaPipe Pose detecta cuerpo y cabeza en la cámara. Cada set se gana con 3 bajas. |
| **Todos contra todos** (a 8 puntos) | Cada baja suma 1. El que va primero lleva la **corona 👑** (desde 2 puntos) y eliminarlo vale **2**. |
| **Equipos** (a 10) | Rojo contra azul. |
| **Duelo del Oeste** (a 3 rondas) | Revólver con **una sola bala**. Bajan el celular, suena la campana y gana quien acierta más rápido. |
| **Eliminación** (a 3 rondas) | Nadie reaparece: gana la ronda el último en pie. Los eliminados miran la ronda como **espectadores**, con la cámara en vivo de un jugador vivo (◀ ▶ para cambiar). |
| **Carrera** (1, 2 o 3 min, hasta 10 jugadores) | Todos pelean contra los mismos enemigos; la baja es de quien lo remata primero y gana quien sume más puntos. A mitad de tiempo aparece un jefe. Caer resta 100 y volvés en 3 s. |
| **Horda cooperativa** (30, 50, 100 o 150, hasta 10 jugadores) | Entre todos eliminan la misma horda. Aparecen jefes a mitad de camino. Si caen todos a la vez, gana la horda. |

En los modos contra bots los enemigos son **compartidos**: el servidor decide cuáles aparecen, cuánta vida tienen y quién los mató, y cada celular los dibuja en su propio espacio (no coinciden en el lugar físico). Si otro jugador le pega a un enemigo, ves bajar su vida; si lo mata, desaparece también en tu pantalla. Con más jugadores aparecen más enemigos a la vez. Se puede entrar a mitad de partida.

**Fijar a los rivales (1 vs 1, Duelo del Oeste y Todos contra todos de hasta 5 jugadores)**: al empezar, cada jugador apunta a su rival y toca **FIJAR** (menos de un segundo); si son varios, uno por uno y por nombre. El juego recuerda los colores de su ropa de arriba y de abajo, y desde ahí los tiros y granadas solo cuentan contra esa persona. El resto aparece con un marco gris y "NO JUEGA". Los tiros valen cuando fijaron todos (o a los 45 s, más 20 s por cada rival extra). Si cambia mucho la luz o se fijó a otra persona, **↺ Fijar rival** lo repite. Todo se calcula en el celular. Límite: dos personas vestidas casi igual se pueden confundir (si son dos rivales, el juego avisa al fijarlos). Los umbrales están al principio de `js/target.js`. Con más de 5 jugadores, Todos contra todos usa el color de remera elegido en el menú, como Equipos y Eliminación.

**Escudo**: en 1 vs 1 y Todos contra todos se reaparece con 3 s de escudo, que se pierde al disparar.

**Daño según la distancia** (1 vs 1 y Todos contra todos): la distancia se estima por el tamaño del cuerpo en la cámara. La escopeta y el subfusil rinden de cerca, el francotirador de lejos. Los números están en `FALLOFF` de `server/index.js`.

**Duelo**: "arma baja" es apuntar el celular al piso (giroscopio); el botón LISTO queda solo para equipos sin giroscopio. Levantarlo o disparar antes de la campana es falta: la primera avisa, la segunda en la misma ronda la pierde. Cada celular mide su tiempo desde que recibe la señal y el servidor espera 450 ms al otro tiro, así no gana el que tiene mejor internet. Si nadie acierta, se repite la ronda.

**Final de partida**: puntería, tiros a la cabeza, mejor racha (o reacción) y foto de la mejor baja. La **revancha** la puede pedir cualquiera y arranca cuando aceptan todos los conectados.

**Granadas contra personas**: la granada se tira igual que contra bots; si al explotar el detector ve a un rival cerca de la explosión, el servidor le aplica el efecto: explosiva 55 de daño, incendiaria 35, hielo 15 y no puede disparar por 2,5 s, cegadora pantalla blanca 3,5 s.

**Espectador**: el video va directo de celular a celular con WebRTC; el servidor solo reenvía los mensajes para conectarse. Sin servidor TURN funciona en la misma red Wi-Fi; entre redes móviles distintas puede no conectar.

Con más jugadores aparecen enemigos más seguido y algunos más a la vez, pero menos que proporcional (más gente es un poco más fácil). Los números están al principio de `server/index.js` (`BOT_SPAWN_*`, `BOT_DIFFICULTY`); el daño y la puntería por dificultad están en `DIFFICULTIES` de `js/main.js`.

La tabla de enemigos del servidor (`BOT_TYPES` y `BOT_THEMES` en `server/index.js`) tiene que coincidir con `ENEMY_TYPES` y `THEMES` de `js/enemies.js`.

Para probar local: `bun run server/index.js` y abrí `http://localhost:8080/?nocam&ws=ws://127.0.0.1:3006/ws`.

## Rendimiento

- Cantidad de luces fija (se reciclan): agregar o quitar luces obligaba a recompilar todos los shaders y causaba micro cortes al matar o explotar.
- Efectos, partículas, casquillos y textos flotantes reciclados (sin basura para el recolector).
- Geometrías compartidas entre enemigos y shaders precompilados al cargar.
- Resolución adaptativa según los FPS y luces que copian el color y el brillo de la cámara real.

## Próximos pasos

- Integración en Next.js con un iframe a pantalla completa (`allow="camera; xr-spatial-tracking; accelerometer; gyroscope"`).
