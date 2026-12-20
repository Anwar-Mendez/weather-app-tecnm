// src/server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const weatherRoutes = require('./routes/weatherRoutes');
const searchRoutes = require('./routes/searchRoutes');
const errorHandler = require('./middleware/errorHandler');
const securityHeaders = require('./middleware/securityHeaders');
const rateLimit = require('./middleware/rateLimit');

const app = express();

// Render (y casi cualquier PaaS) pone un proxy delante del proceso: sin esto
// req.ip seria la IP del proxy y el rate limiting no distinguiria clientes.
//
// El valor correcto depende de la cadena de proxies de la plataforma. Con
// trust=1 y UN solo proxy, req.ip es la IP del cliente. Con dos saltos,
// req.ip seria el intermediario y todos sus clientes compartirian el mismo
// bucket (verificado con proxy-addr). TRUST_PROXY acepta las formas que
// entiende Express: numero de saltos, "false" para desactivarlo, o una lista
// de subredes/CIDR ("10.0.0.0/8") que es lo mas robusto cuando hay varios
// proxies internos.
function resolveTrustProxy(raw) {
  const value = (raw || '').trim();
  if (value === 'true') return true;
  if (value === 'false') return false;

  if (value) {
    const hops = Number(value);
    if (Number.isInteger(hops) && hops >= 0) return hops;
    return value; // lista de subredes o palabras clave como 'loopback'
  }

  // Sin configuracion explicita NO se confia en cabeceras de proxy. Si el
  // proceso recibe trafico directo, X-Forwarded-For la controla el cliente y
  // bastaria con rotarla para evadir la cuota (verificado). En un PaaS con
  // ingress verificado hay que declararlo con TRUST_PROXY: render.yaml lo
  // deja sin definir (sync:false), asi que no se activa por defecto.
  return false;
}

app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));

// Aviso operativo: detras de un proxy sin TRUST_PROXY declarado, req.ip es la
// IP del proxy y todos los visitantes comparten el bucket (un visitante puede
// recibir 429 por el trafico de otros). No se activa la confianza
// automaticamente porque un cliente directo podria falsear X-Forwarded-For:
// hay que verificar la cadena de proxies y declararla (ver README).
if (!process.env.TRUST_PROXY && (process.env.RENDER || process.env.RENDER_SERVICE_NAME)) {
  console.warn(
    '[server] AVISO: TRUST_PROXY no esta definido y el proceso parece estar detras de un proxy (Render). ' +
    'req.ip sera la IP del proxy y todos los visitantes compartiran la cuota de rate limiting. ' +
    'Verifica la cadena de proxies (Cloudflare + balanceador) y define TRUST_PROXY con el numero de saltos o una subred.'
  );
}

// Oculta la cabecera X-Powered-By: no hay razon para anunciar el stack.
app.disable('x-powered-by');

// Origenes autorizados a llamar la API desde el navegador.
// Debe coincidir con el origen real del sitio en GitHub Pages: si el repo
// cambia de cuenta u organizacion, actualizar aqui y en
// netlify/lib/openweather.mjs (ALLOWED_ORIGINS lo sobreescribe).
const DEFAULT_ORIGINS = [
  'https://anwar-mendez.github.io',
  'http://localhost:5173',
  'http://localhost:4173'
];

const fromEnv = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// CORS no es un control de acceso (la cabecera Origin la pone el cliente),
// por eso ademas del allowlist se aplica rate limiting por IP. Cada ruta
// tiene su propio bucket, igual que en Netlify, para que el trafico de una no
// consuma la cuota de la otra.
const weatherLimit = rateLimit({
  namespace: 'weather',
  limit: 30,
  windowMs: 60 * 1000
});

const searchLimit = rateLimit({
  namespace: 'search',
  limit: 60,
  windowMs: 60 * 1000
});

app.use(securityHeaders);
app.use(
  cors({
    origin: fromEnv.length > 0 ? fromEnv : DEFAULT_ORIGINS,
    methods: ['GET', 'OPTIONS'],
    // Sin esto el navegador no puede leer Retry-After en un 429, aunque la
    // cabecera viaje en la respuesta: solo las cabeceras "safelisted" son
    // legibles por defecto. Los clientes no navegador si la leen siempre.
    exposedHeaders: ['Retry-After']
  })
);
// No se usa express.json(): todas las rutas son GET y no aceptan cuerpo, asi
// que no hay razon para habilitar el parseo de JSON.

// Rutas. Cada una con su cuota. /health queda fuera a proposito: Render lo usa
// como liveness probe y keep-alive.yml trata un 429 como caida del servicio,
// asi que la senal de vida no debe depender del trafico de la API.
app.use('/api/weather', weatherLimit, weatherRoutes);
app.use('/api/search', searchLimit, searchRoutes);

// Health check: lo usa el ping programado para mantener el servicio despierto
app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// 404 en JSON para rutas no definidas
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Manejo de errores
app.use(errorHandler);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});
