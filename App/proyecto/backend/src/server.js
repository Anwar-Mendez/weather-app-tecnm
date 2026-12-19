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
app.set('trust proxy', 1);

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
// por eso ademas del allowlist se aplica rate limiting por IP.
const limitRequests = rateLimit({
  namespace: 'api',
  limit: 60,
  windowMs: 60 * 1000
});

app.use(securityHeaders);
app.use(
  cors({
    origin: fromEnv.length > 0 ? fromEnv : DEFAULT_ORIGINS,
    methods: ['GET', 'OPTIONS']
  })
);
// No se usa express.json(): todas las rutas son GET y no aceptan cuerpo, asi
// que no hay razon para habilitar el parseo de JSON.
app.use(limitRequests);

// Rutas
app.use('/api/weather', weatherRoutes);
app.use('/api/search', searchRoutes);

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
