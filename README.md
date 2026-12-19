# Parqués online

Servidor Node.js (sin dependencias, no hace falta `npm install`) + página del juego.

## Probar en tu computador
1. Instala Node.js 18 o más nuevo (https://nodejs.org).
2. En esta carpeta: `node server.js`
3. Abre http://localhost:3000

Para jugar con amigos sin publicar nada, expón tu puerto con un túnel, por ejemplo
`npx localtunnel --port 3000` o `cloudflared tunnel --url http://localhost:3000`,
y comparte la dirección https que te den.

## Publicarlo gratis en Render
1. Sube esta carpeta a un repositorio de GitHub.
2. En https://render.com: New > Web Service > elige el repositorio.
3. Runtime: Node. Build Command: déjalo vacío. Start Command: `npm start`. Plan: Free.
4. Cuando termine tendrás una dirección https://tu-app.onrender.com. Esa es la que compartes.

Notas del plan gratis: la app se duerme tras un rato sin uso y el primer acceso tarda cerca de un minuto en despertar.
Las salas viven en la memoria del servidor: si se reinicia, las partidas en curso se pierden.
Railway, Fly.io o cualquier servidor con Node sirven igual.

## Cómo se juega
1. Una persona toca "Crear sala", elige su nombre y color, y comparte el enlace o el código de 4 letras.
2. Los demás abren el enlace (o escriben el código) y eligen nombre y color. De 2 a 4 jugadores.
3. El anfitrión toca "Empezar partida".
4. Si alguien se desconecta o recarga la página, vuelve a entrar solo a la misma partida.
También hay "Jugar en este dispositivo" para jugar todos en una pantalla.

## Dónde están las reglas
Todas las reglas están en `public/engine.js`. Lo usan el servidor (que valida cada jugada y tira los dados)
y la página (para dibujar). Si cambias una regla ahí, cambia en los dos lados.

## Archivos
- `server.js`: servidor web y de tiempo real, salas por código.
- `public/index.html`: la interfaz.
- `public/engine.js`: reglas del juego.
- `public/board.png`: imagen del tablero.
