import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Origen permitido en la CSP cuando se compila sin API configurada (solo pasa
// en builds locales: en el despliegue de Pages el build falla antes, ver abajo).
// Debe coincidir con el fallback de src/config.js: si no, una vista previa de
// producción (`vite preview`) quedaría bloqueada por la propia CSP, porque el
// preview corre en localhost:4173 y la API en localhost:4000 son orígenes
// distintos.
const LOCAL_API = 'http://localhost:4000'
const LOCAL_ORIGIN = new URL(LOCAL_API).origin

// Acepta solo URLs absolutas con esquema http(s). Es el contrato que necesita
// la CSP: un valor relativo ("//api.ejemplo.com") se resolvería contra la
// página en el navegador, pero no tiene origen propio y la política acabaría
// permitiendo solo el sitio, bloqueando la API. Lo mismo pasa si la URL
// redirige a otro dominio: la CSP solo autoriza este origen.
function parseHttpUrl(value) {
  // Forma explícita http:// o https:// con autoridad. new URL() por sí solo
  // normaliza "http:api.com" o "https:/api.com" a URLs válidas, y esas formas
  // no son el contrato que se quiere exigir. Los paths siguen siendo válidos.
  if (!/^https?:\/\//i.test(value)) return null

  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (!url.host) return null
    return url
  } catch {
    return null
  }
}

// Inyecta una Content-Security-Policy en el index.html generado. GitHub Pages
// no permite cabeceras propias, así que la metaetiqueta es la única vía.
function cspPlugin(apiOrigin) {
  return {
    name: 'inyectar-csp',
    apply: 'build',
    transformIndexHtml(html) {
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
  const api = apiUrl ? parseHttpUrl(apiUrl) : null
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

  // La CSP solo puede autorizar un origen absoluto: si el valor no lo es, el
  // navegador bloquearía la API y el sitio quedaría roto sin aviso.
  if (command === 'build' && apiUrl && !api) {
    const message =
      `VITE_API_URL no es una URL absoluta http(s): "${apiUrl}". ` +
      'La CSP del build solo puede autorizar un origen completo, así que la ' +
      'API quedaría bloqueada. Usa la URL final, por ejemplo ' +
      'https://weather-app-tecnm-api.netlify.app y evita URLs que redirijan ' +
      'a otro dominio.'
    if (strict) throw new Error(message)
    console.warn('\n[vite] Aviso: ' + message + '\n')
  }

  if (command === 'build' && !apiUrl) {
    console.warn(
      '\n[vite] Aviso: VITE_API_URL no está definida; el build usará ' +
        LOCAL_API +
        '.\n[vite] El sitio publicado con esta URL no podrá consultar el clima.\n'
    )
  }

  return {
    plugins: [react(), cspPlugin(api ? api.origin : LOCAL_ORIGIN)],
    // GitHub Pages sirve el sitio en https://<usuario>.github.io/<repo>/,
    // por eso los assets deben pedirse bajo ese subdirectorio. Con dominio
    // propio, define VITE_BASE_PATH=/ (en el entorno o en .env.local; se lee
    // de `env` y no de process.env para que el archivo también aplique).
    base: env.VITE_BASE_PATH || '/weather-app-tecnm/'
  }
})
