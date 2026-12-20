# App del Clima - TECNM Cancún

Este proyecto es una aplicación web desarrollada en **React con JavaScript (JSX) y Vite**,
diseñada para mostrar información meteorológica de distintas ciudades.
La interfaz permite buscar una ubicación, visualizar su clima actual y
observar un pronóstico horario con íconos descriptivos.

El clima se obtiene de la API de **OpenWeatherMap** a través de un backend propio en
**Node.js + Express**, que guarda las respuestas en una caché **SQLite** para no repetir
llamadas a la API.

**Demo en vivo:** https://anwar-mendez.github.io/weather-app-tecnm/


## Funcionalidades

La aplicación muestra:

- Temperatura actual.
- Estado del clima (soleado, nublado, lluvia, etc.).
- Hora y fecha local.
- Búsqueda inteligente de ciudades y países.
- Pronóstico de 24 horas con íconos visuales.

Además, está preparada para futuras ampliaciones, como pronósticos extendidos, modo oscuro y almacenamiento de ubicaciones favoritas.


## Estructura del proyecto

```
App/proyecto/
├── src/            # Frontend React (componentes, estilos, config.js)
├── public/
├── backend/        # API Express + caché SQLite
│   ├── src/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── server.js
│   ├── schema.sql
│   └── .env.example
├── index.html
└── vite.config.js
```


## Requisitos

Para ejecutar correctamente este proyecto en tu computadora, necesitarás tener instalado:

- **Node.js** 22 LTS. El backend exige `>=20.17.0` (lo requiere `sqlite3` 6) y el
  frontend `^20.19.0 || >=22.12.0` (lo requiere Vite 7). Ambos `package.json`
  declaran ese rango en `engines`; el CI y `render.yaml` usan Node 22.12.0.
- **npm** (incluido al instalar Node).
- Un editor de código como **Visual Studio Code**.
- **Git** para clonar el repositorio.


## Instalación

A continuación, se detallan los pasos necesarios para instalar y ejecutar la aplicación en Windows.
(Si usas Linux o macOS, los comandos son equivalentes).

1. Abre el Explorador de Archivos y haz clic derecho sobre el lugar donde quieres clonar el proyecto y selecciona:
- **Abrir en Terminal**, o
- **Abrir en PowerShell**, o
- **Abrir en Símbolo del sistema (CMD)**.
Si no aparece, mantén presionada la tecla **Shift** mientras haces clic derecho.

2. Escribe los siguientes comandos:

```bash
# Clonar el repositorio
git clone https://github.com/Anwar-Mendez/weather-app-tecnm.git

# Entrar a la carpeta del frontend
cd weather-app-tecnm/App/proyecto

# Instalar dependencias del frontend
npm install

# Ejecutar el servidor de desarrollo
npm run dev
```

3. En otra terminal, levanta el backend:

```bash
cd weather-app-tecnm/App/proyecto/backend

# Instalar dependencias del backend
npm install

# Crear tu archivo de variables de entorno (ver sección siguiente)
cp .env.example .env

# Arrancar la API (por defecto en http://localhost:4000)
npm start
```


## Variables de entorno

El backend necesita una API key de [OpenWeatherMap](https://openweathermap.org/api)
(configuración gratuita). Las credenciales **no** se suben al repositorio:

1. Copia el archivo de ejemplo: `cp backend/.env.example backend/.env`
2. Abre `backend/.env` y coloca tu propia key en `OPENWEATHER_API_KEY`.

| Variable | Descripción | Valor por defecto |
|---|---|---|
| `OPENWEATHER_API_KEY` | API key de OpenWeatherMap | *(obligatoria)* |
| `PORT` | Puerto del servidor Express | `4000` |
| `CACHE_TTL_MINUTES` | Minutos que dura la caché del clima | `10` |
| `ALLOWED_ORIGINS` | Orígenes autorizados a llamar la API (separados por comas) | `https://anwar-mendez.github.io` + `localhost:5173`/`4173` |

El frontend usa una variable propia, definida en `App/proyecto/.env.local` (o en las
variables del repo para el despliegue):

| Variable | Uso | Valor por defecto |
|---|---|---|
| `VITE_API_URL` | URL base de la API | `http://localhost:4000` en `npm run dev` |

> **Nota de seguridad:** el archivo `.env` está en `.gitignore` y **no** aparece en
> el historial del repositorio (verificado sobre todos los commits). La API key solo
> se lee del entorno en el servidor. Si en algún momento una key se compartió por
> otro medio (capturas, logs, un archivo local), conviene **rotarla** desde el panel
> de OpenWeatherMap: una key expuesta se considera comprometida aunque se borre el
> archivo que la contenía.

## Endpoints de la API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/weather?location=<ciudad>` | Clima actual, tarjetas y pronóstico de 24 h |
| `GET` | `/api/search?query=<texto>` | Búsqueda de ciudades (geocoding) |
| `GET` | `/health` | Health check (lo usa el ping de mantenimiento) |


## Despliegue

El proyecto se publica en dos piezas, porque GitHub Pages solo sirve archivos estáticos
y no puede ejecutar Express:

| Pieza | Plataforma | URL |
|---|---|---|
| Frontend (React) | GitHub Pages | https://anwar-mendez.github.io/weather-app-tecnm/ |
| API (OpenWeather) | Netlify Functions | _(URL del proyecto de Netlify)_ |

### Frontend en GitHub Pages

Se despliega solo con `.github/workflows/deploy-pages.yml` en cada push a `main`.
Vite compila con `base: '/weather-app-tecnm/'` para que los assets resuelvan bajo el
subdirectorio del repo.

El build del workflow **falla a propósito** si `VITE_API_URL` no está definida
(`VITE_REQUIRE_API_URL=1` en `deploy-pages.yml`): antes el sitio se publicaba
apuntando a `http://localhost:4000` y la app quedaba rota sin ningún aviso.
La URL se toma de Settings → Secrets and variables → Actions → **Variables**
(`VITE_API_URL`).

### API en Netlify Functions

El backend Express no puede correr en GitHub Pages, así que la API vive en
Netlify Functions: `netlify/functions/weather.mjs` y `search.mjs`, con la lógica
de `App/proyecto/backend/src/services/openWeatherService.js` portada sin SQLite
(las funciones serverless no tienen disco persistente).

`netlify.toml` expone `/api/weather` y `/api/search` como rutas públicas, y el
sitio se limita a la API (el frontend sigue en Pages).

Variable de entorno necesaria en Netlify (Project configuration → Environment
variables): `OPENWEATHER_API_KEY`.

### Alternativa: Backend en Render

`render.yaml` sigue en el repo por si prefieres un servidor Express normal. En
ese caso define también `RENDER_API_URL` y reactiva el `schedule` de
`.github/workflows/keep-alive.yml` para que el plan free no se duerma.

El plan free duerme el servicio tras 15 minutos sin tráfico. El workflow
`.github/workflows/keep-alive.yml` le hace un ping cada 10 minutos para mantenerlo
despierto, así el link del portafolio carga rápido.

### Variables configurables en GitHub

Settings → Secrets and variables → Actions → **Variables**:

| Variable | Uso |
|---|---|
| `VITE_API_URL` | URL del backend, se inyecta al compilar el frontend |
| `RENDER_API_URL` | URL del backend, la usa el ping de `keep-alive.yml` |

## Seguridad

Medidas implementadas en el código:

| Medida | Dónde | Por qué |
|---|---|---|
| La API key nunca se registra en logs | `backend/src/services/openWeatherService.js` | Las URLs de OpenWeather llevan `?appid=<key>`; registrarlas filtraba la credencial en los logs de la plataforma |
| Rate limiting por IP | `netlify/lib/rateLimit.mjs`, `backend/src/middleware/rateLimit.js` | CORS no es un control de acceso: sin límite, un script agota la cuota diaria de OpenWeather. **Netlify:** la IP la pone la plataforma (`x-nf-client-connection-ip`) y no se usa `X-Forwarded-For`. **Express:** la clave del bucket es `req.ip`; sin `TRUST_PROXY` es la IP del socket, pero si se define `TRUST_PROXY=1` (render.yaml lo deja sin definir) se deriva de `X-Forwarded-For`, que el cliente puede influir. Verifica el ingress antes de confiar en el límite: si `TRUST_PROXY` queda vacío detrás de un proxy, todos los visitantes comparten bucket y un tercero puede recibir `429` por el tráfico de otros (el backend avisa de ello en el arranque). `/health` queda fuera de la cuota |
| CORS restringido al origen real del sitio | `netlify/lib/openweather.mjs`, `backend/src/server.js` | El allowlist anterior apuntaba a la cuenta vieja y bloqueaba el sitio publicado |
| Validación de entrada uniforme | `sanitizeCity`, `sanitizeQuery`, `searchRoutes.js`, `weatherController.js` | Letras Unicode (\p{L}), marcas combinantes (\p{M}), dígitos (\p{N}), espacios, comas, puntos, guiones y apóstrofos (`'` y `’`). Se normaliza a NFC y el máximo es 80 caracteres |
| Lista blanca de columnas SQL | `backend/src/services/statsService.js` | El nombre de columna se interpola en el SQL y no admite parámetros |
| `Content-Security-Policy` | `vite.config.js` (se inyecta en el build) | GitHub Pages no permite cabeceras propias; `connect-src` se deriva de `VITE_API_URL` |
| Cabeceras de endurecimiento en la API | `backend/src/middleware/securityHeaders.js` y `netlify/lib/openweather.mjs` | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` y `Permissions-Policy`. En Netlify van en el helper de respuestas porque `[[headers]]` de `netlify.toml` no aplica a las Functions |
| `X-Powered-By` desactivado | `backend/src/server.js` | No hay razón para anunciar el stack |
| Base de datos fuera de git | `backend/.gitignore` | `weather.db` guardaba el historial de búsquedas de usuarios reales |
| `npm audit` en CI | `.github/workflows/deploy-pages.yml` | Frena una regresión de dependencias de producción |

Límites conocidos de estas medidas:

- El rate limiting vive **en memoria** de cada instancia. Frena abuso trivial, pero no
  es una cuota exacta: para eso hace falta un almacén compartido (Netlify Blobs,
  Upstash) o el rate limiting del proveedor.
- La CSP va en una metaetiqueta porque GitHub Pages no permite cabeceras HTTP propias.
  `frame-ancestors` y `X-Frame-Options` solo los puede enviar un servidor.
- Existen **dos implementaciones** de la misma API (Express en Render y Netlify
  Functions). Cada regla de seguridad hay que aplicarla dos veces; consolidar en una
  sola superficie sigue pendiente.
- La API key sigue siendo necesaria en el servidor. Si el proyecto crece, conviene
  valorar Open-Meteo, que no requiere credenciales.
- `npm audit` en el **backend** reporta 1 vulnerabilidad alta en `tar`, transitiva de
  `sqlite3` → `node-gyp` y que solo actúa durante la instalación. `sqlite3@6` fija
  `tar@^7` y el aviso exige `tar@8`, así que no hay corrección disponible
  (`npm audit fix --force` tampoco la resuelve); forzar el override rompería
  `node-gyp`. La API desplegada en Netlify no usa `sqlite3`, por lo que el servicio
  público no está afectado. El frontend está en 0.

- **Actualizar desde una versión que sí versionaba `weather.db`:** al traer
  este cambio con `git pull`, Git **elimina** el archivo rastreado del checkout
  y Express arrancaría con una base nueva, sin historial, caché ni
  estadísticas. Además, si el runtime ya escribió en esa base, `git pull` la
  **rechaza** ("local changes would be overwritten by merge", verificado). Secuencia:

  ```bash
  # Las instrucciones de instalación dejan la terminal en App/proyecto/backend,
  # así que primero se resuelve la raíz del repo: sin esto, git restore falla
  # con "pathspec did not match" y el pull sigue siendo rechazado (verificado).
  REPO=$(git rev-parse --show-toplevel)
  DB="$REPO/App/proyecto/backend/weather.db"   # ruta absoluta para cp/chmod/stat
  (
    set -e   # cada paso debe tener éxito antes de avanzar al siguiente
    cd "$REPO"

    # 1. Detén los escritores y haz la copia privada (mismo procedimiento de
    #    rollback de abajo). Sin esa copia no continúes.
    # 2. Devuelve SOLO el archivo rastreado a su estado de HEAD, tanto en el
    #    índice como en el árbol de trabajo, para que el pull no sea rechazado
    #    incluso si estaba preparado con git add. Esto descarta las escrituras
    #    del runtime en ese archivo, que ya están a salvo en la copia privada:
    git restore --source=HEAD --staged --worktree -- App/proyecto/backend/weather.db
    # 3. Actualiza:
    git pull
    # 4. Restaura la copia privada y verifica permisos antes de admitir tráfico:
    cp <copia-privada>/weather.db "$DB"
    chmod 600 "$DB"
    stat -c '%a %n' "$DB"    # debe mostrar 600
  )
  # 5. Rearranca el backend y verifica los datos antes de reabrir tráfico.
  ```

- `weather.db` ya no se versiona, pero **volver a una revisión anterior con
  `git checkout` puede sobrescribirlo**: Git reemplaza archivos ignorados al
  cambiar de revisión (verificado), así que el historial, la caché y las
  estadísticas del runtime se pierden. Antes de retroceder:

  ```bash
  # 0. Identifica el checkout y prepara la ruta de la copia FUERA del bloque,
  #    para poder borrarla despues de verificar (no dentro del bloque).
  REPO=$(git rev-parse --show-toplevel)
  ORIGEN=$(git rev-parse --short HEAD)
  BK="$HOME/.local/share/weather-backups/$(basename "$REPO")-$ORIGEN-$(date +%Y%m%d-%H%M%S)"
  DB="$REPO/App/proyecto/backend/weather.db"   # ruta absoluta, no relativa

  (
    set -e   # si el respaldo falla, se aborta ANTES del checkout
    cd "$REPO"                                 # todas las rutas desde la raíz

    # 1. Detén el backend y cualquier otro proceso que escriba la base, y
    #    mantenlos detenidos hasta terminar: copiar SQLite en vivo puede
    #    dejar una copia inconsistente.

    # 2. Cada checkout y cada intento usan SU PROPIA copia (repo + commit de
    #    origen + fecha), en un directorio privado (no /tmp, compartido).
    mkdir -p "$BK" && chmod 700 "$BK"
    printf 'repo=%s\norigen=%s\n' "$REPO" "$ORIGEN" > "$BK/source.txt"
    cp "$DB" "$BK/weather.db"
    chmod 600 "$BK/weather.db"

    # 3. Cambia de revisión, todavía con los escritores detenidos.
    git checkout <revision-anterior>

    # 4. Verifica que la copia es de ESTE checkout y de la revisión de origen
    #    antes de restaurar: evita cargar el historial de otro checkout.
    cat "$BK/source.txt"    # repo= y origen= deben coincidir con $REPO y $ORIGEN

    # 5. Asegura el destino ANTES de copiar y verifica los permisos después.
    touch "$DB"
    chmod 600 "$DB"
    cp "$BK/weather.db" "$DB"
    chmod 600 "$DB"
    stat -c '%a %n' "$DB"   # debe mostrar 600

    # 6. El bloque termina SIN borrar la copia: la recuperación independiente
    #    debe seguir existiendo hasta que el servicio rearrancado la valide.
  )

  # 7. Rearranca el backend y verifica que responde y que los datos son los
  #    esperados (ciudades, caché, estadísticas). Solo entonces:

  # 8. Elimina la copia de recuperación, fuera del bloque y con confirmación
  #    explícita (retención: no la dejes indefinidamente):
  rm -r "$BK"
  ```

  El bloque va entre paréntesis con `set -e`: se ejecuta en un sub-shell, así
  que si el respaldo falla se aborta antes del `checkout` sin cerrar tu terminal.
  Funciona igual desde la raíz del repo que desde `App/proyecto/backend`, que es
  el directorio que indican las instrucciones de instalación. La copia se borra
  en un paso separado, después de rearrancar y verificar, no dentro del bloque.

  Esto evita perder los datos; no los recupera si ya se sobrescribieron.

  **Si la operación se interrumpió** (el `checkout` ya reemplazó el archivo o la
  restauración se cortó a mitad), **no empieces de nuevo**: volver a ejecutar el
  bloque respaldaría el archivo *actual*, que puede ser el snapshot histórico, y
  el nuevo `source.txt` coincidiría con la revisión actual sin identificar el
  snapshot original del runtime. Retoma desde la copia del intento original:

  ```bash
  # Entra primero en el checkout original; no ejecutes esto desde otro directorio.
  # El sub-shell con set -e se detiene si cd o git rev-parse fallan, antes de
  # derivar DB o copiar nada. Si abriste otra terminal, REPO se vuelve a definir.
  (
    set -e
    cd <ruta-del-checkout-original>
    REPO=$(git rev-parse --show-toplevel)
    DB="$REPO/App/proyecto/backend/weather.db"

    ls -dt ~/.local/share/weather-backups/*/ | head -3   # localiza el intento
    BK_ORIG=<la-carpeta-del-intento-original>
    cat "$BK_ORIG/source.txt"    # verifica que repo= coincida con $REPO y anota origen=

    # Asegura el destino ANTES de copiar (mismo orden que el procedimiento normal):
    # cp conserva el modo del archivo de destino, así que si se interrumpe entre
    # cp y chmod, el historial restaurado quedaría legible por otros usuarios.
    touch "$DB"
    chmod 600 "$DB"
    cp "$BK_ORIG/weather.db" "$DB"
    chmod 600 "$DB"

    # Verifica que Express abrirá ESA base antes de reabrir tráfico:
    sha256sum "$DB" "$BK_ORIG/weather.db"    # deben ser idénticos
  )
  ```

Nunca pongas la API key en una variable `VITE_*`: todo lo que empieza con ese prefijo
se compila **dentro del JavaScript** que se sirve al navegador y cualquiera puede
leerlo con "Ver código fuente".
