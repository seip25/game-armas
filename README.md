# Game Armas · modo offline contra bots

Prototipo web de un shooter con la cámara del celular. La cámara es el campo de batalla: los bots aparecen sobre lo que ve el celular y vos les disparás con el arma que elegiste.

Hecho con HTML, CSS, JavaScript y [three.js](https://threejs.org) (incluido en `vendor/`, sin build ni dependencias).

## Cómo se juega

- Elegí arma: **pistola** (precisa), **rifle** (automático) o **escopeta** (perdigones, corta distancia).
- Tenés **100 de vida**. Los bots también tienen 100.
- Disparo al cuerpo o a la cabeza: la cabeza hace mucho más daño (la pistola mata de un tiro a la cabeza).
- Antes de disparar, el bot te apunta con un **láser rojo**. Matalo o esquivalo.
- Las flechas rojas en el borde marcan bots fuera de la vista; parpadean en amarillo cuando te están apuntando.
- Oleadas cada vez más difíciles.

## Modos de cámara

| Modo | Dónde | Cómo funciona |
| --- | --- | --- |
| Realidad aumentada (WebXR) | Android con Chrome y ARCore | Detecta el piso real (hit-test) y para a los bots sobre él. Te podés mover por la habitación para esquivar los láseres. Tocá la pantalla para disparar. |
| Cámara + giroscopio | iPhone (Safari) y cualquier Android | La cámara trasera va de fondo y el giroscopio gira la vista. Los bots aparecen alrededor tuyo. Tocá la pantalla o el botón FUEGO. |
| Prueba en PC | Navegador de escritorio | Sin cámara usa un piso de prueba. Arrastrá para mirar, clic o espacio para disparar, R para recargar. |

## Probarlo

La cámara solo funciona con **HTTPS** (o `localhost`).

- GitHub Pages: el sitio se publica desde la rama `main`.
- Local: `python3 -m http.server 8080` dentro de esta carpeta y abrí `http://localhost:8080`.
  Para el celular en la misma red necesitás HTTPS, por ejemplo con `npx localtunnel --port 8080` o `cloudflared tunnel --url http://localhost:8080`.

## Estructura

```
index.html        Menú, HUD y pantallas
css/style.css     Estilos
js/main.js        Juego: modos de cámara, oleadas, disparo, HUD
js/weapons.js     Estadísticas y modelos 3D de las armas
js/enemies.js     Bots: modelo, IA (acercarse, apuntar, disparar) y zonas de impacto
js/look.js        Control de vista con giroscopio o arrastre
js/fx.js          Fogonazo, trazadoras e impactos
js/audio.js       Sonidos sintetizados con WebAudio
vendor/           three.js r187 (licencia MIT)
```

## Próximos pasos

- Online 1 vs 1 y por equipos con salas (link + contraseña) sobre WebSocket con Bun.
- Detección de personas con MediaPipe Pose para tiros al cuerpo y a la cabeza contra jugadores reales.
- Integración en Next.js con un iframe a pantalla completa (`allow="camera; xr-spatial-tracking; accelerometer; gyroscope"`).
