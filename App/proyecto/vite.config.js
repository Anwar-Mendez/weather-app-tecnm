import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Origen permitido en la CSP cuando se compila sin API configurada (solo pasa
// en builds locales: en producción el build falla antes, ver abajo).
const LOCAL_API = 'http://localhost:4000'

function originOf(value) {
  try {
    return new URL(value).origin
  } catch {
    return null
  }
}

// Inyecta una Content-Security-Policy en el index.html generado. GitHub Pages
// no permite cabeceras propias, así que la metaetiqueta es la única vía.
// connect-src se deriva de la URL real de la API para no abrir más de la cuenta.
function cspPlugin(apiUrl) {
  return {
    name: 'inyectar-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const apiOrigin = originOf(apiUrl)
      const csp = [
        "default-src 'self'",
        `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
        "img-src 'self' data:",
        "style-src 'self' 'unsafe-inline'",
        "script-src 'self'",
        "font-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'"
      ].join('; ')

      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
            injectTo: 'head-prepend'
          }
        ]
      }
    }
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const apiUrl = (env.VITE_API_URL || '').trim()
  // El modo estricto se activa desde el workflow de GitHub Pages. Así el
  // despliegue del portafolio falla si está mal configurado, pero otros
  // entornos de build (Vercel, un build local) siguen funcionando igual que
  // antes en vez de romperse por una variable que solo usa Pages.
  const strict = env.VITE_REQUIRE_API_URL === '1'

  if (command === 'build' && strict && !apiUrl) {
    throw new Error(
      [
        'Falta VITE_API_URL y VITE_REQUIRE_API_URL=1 (modo estricto).',
        'Sin esa variable el sitio publicado quedaría llamando a ' + LOCAL_API + '.',
        'Defínela antes de compilar, por ejemplo:',
        '  VITE_API_URL=https://weather-app-tecnm-api.netlify.app npm run build',
        'Si solo quieres un build local sin backend, usa VITE_API_URL=' + LOCAL_API
      ].join('\n')
    )
  }

  if (command === 'build' && !apiUrl) {
    console.warn(
      '\n[vite] Aviso: VITE_API_URL no está definida; el build usará ' +
        LOCAL_API +
        '.\n[vite] El sitio publicado con esta URL no podrá consultar el clima.\n'
    )
  }

  return {
    plugins: [react(), cspPlugin(apiUrl || LOCAL_API)],
    // GitHub Pages sirve el sitio en https://<usuario>.github.io/<repo>/,
    // por eso los assets deben pedirse bajo ese subdirectorio. Con dominio
    // propio, define VITE_BASE_PATH=/ (en el entorno o en .env.local; se lee
    // de `env` y no de process.env para que el archivo tambien aplique).
    base: env.VITE_BASE_PATH || '/weather-app-tecnm/'
  }
})
