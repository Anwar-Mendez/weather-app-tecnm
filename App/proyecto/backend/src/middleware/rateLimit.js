// src/middleware/rateLimit.js
//
// Limitador de frecuencia por IP para el backend en Express.
//
// Por que existe: CORS no es un control de acceso (la cabecera Origin la pone
// el cliente y curl/scripts la ignoran), asi que sin limite cualquier bot
// puede agotar la cuota de OpenWeather del proyecto.
//
// Alcance: el contador vive en memoria del proceso. Con varias instancias o
// un reinicio el conteo se pierde, por lo que es una defensa best-effort; para
// un limite estricto hace falta un almacen compartido (Redis, Upstash).

const buckets = new Map();
let lastSweep = 0;
const SWEEP_INTERVAL_MS = 60_000;

function sweep(now) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Crea un middleware de ventana fija.
 * @param {{namespace: string, limit: number, windowMs: number, message?: string}} options
 */
function rateLimit({ namespace, limit, windowMs, message }) {
  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = `${namespace}:${req.ip || 'desconocida'}`;
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      sweep(now);
      return next();
    }

    current.count += 1;

    if (current.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: message || 'Demasiadas peticiones, intenta de nuevo en unos segundos'
      });
    }

    return next();
  };
}

module.exports = rateLimit;
