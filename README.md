# Parqués online

Servidor Node.js (sin dependencias, no hace falta `npm install`) + página del juego.

## Probar en tu computador
1. Instala Node.js 18 o más nuevo (https://nodejs.org).
2. En esta carpeta: `node server.js`
3. Abre http://localhost:3000

## Publicarlo gratis en Render
1. Sube esta carpeta a un repositorio de GitHub (`server.js` y `package.json` en la raíz, junto a la carpeta `public`).
2. En https://render.com: New > Web Service > elige el repositorio.
3. Runtime: Node. Build Command: vacío. Start Command: `npm start`. Plan: Free.
4. Esa dirección https://tu-app.onrender.com es la que se comparte.

Para actualizar el juego después: sube los archivos nuevos a GitHub (mismo nombre, reemplazando) y Render vuelve a publicar solo.
Con esta versión los archivos que cambian son `server.js`, `public/index.html` y `public/engine.js`.

## Usuarios
Para entrar hay que escribir un usuario y contraseña. Los usuarios están en `server.js`:
`yarollorena`, `dairopayares`, `dairopayares2` y `dairopayares3`.

**Seguridad:** si el repositorio de GitHub es público, cualquiera puede leer las contraseñas en `server.js`.
Para esconderlas, en Render ve a Environment y crea la variable `PARQUES_USERS` con este formato:
`yarollorena:clave1,dairopayares:clave2,dairopayares2:clave3,dairopayares3:clave4`
Cuando existe esa variable, el servidor ignora los usuarios escritos en el código.

## Tabla de estadísticas
Al terminar una partida online, el ganador suma una victoria y los demás una derrota.
La tabla (victorias, derrotas y partidas de los 4 usuarios) se ve en la pantalla de inicio y al terminar cada partida.
Las partidas en "Jugar en este dispositivo" no cuentan.

**Importante en Render gratis:** el disco se borra cuando el servicio se duerme, se reinicia o se vuelve a publicar,
y entonces las estadísticas volverían a cero. Para que se conserven gratis:
1. Crea una cuenta en https://upstash.com y una base de datos Redis (plan Free).
2. En la base de datos, pestaña "REST API", copia `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`.
3. En Render > tu servicio > Environment, crea esas dos variables con esos valores y guarda.
Con eso el servidor lee y guarda la tabla en Upstash.

## Reglas (están en `public/engine.js`)
- Dos dados que se juegan por separado.
- Sale una ficha de la cárcel, sola, con un 5 en un dado o si los dos dados suman 5.
- Con dobles se tira otra vez. Con tres dobles seguidos se elige una ficha que da la vuelta completa y manda a la cárcel a los rivales que no estén en casilla segura.
- Si capturas una ficha ganas 15 pasos de bonus; si una ficha llega al centro ganas 10. El bonus se mueve con cualquier ficha y se pierde si no se usa antes de terminar el turno.
- Las casillas de color (salidas y piedras) y la casilla de llegada de cada color son seguras.
- Para entrar al centro hace falta el número exacto.

## Archivos
- `server.js`: servidor web y de tiempo real, salas por código, usuarios y estadísticas.
- `public/index.html`: la interfaz.
- `public/engine.js`: reglas del juego.
- `public/board.png` y `public/avatars/`: imágenes.

## Perfil de jugador y clasificación
- Al iniciar sesión por primera vez, el jugador debe elegir un nombre público de 2 a 20 caracteres.
- El nombre público se puede cambiar desde la pantalla principal sin cambiar el usuario ni la contraseña de acceso.
- La clasificación muestra el nombre público y conserva las estadísticas asociadas a la cuenta.
- Los nombres públicos se guardan junto con las estadísticas en el almacenamiento persistente (archivo local o Upstash configurado).
- Si el jugador cambia el nombre durante una partida online, el nuevo nombre se refleja en la partida y en el chat.
