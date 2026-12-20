// netlify/lib/rateLimit.mjs
//
// Limitador de frecuencia por IP para las funciones serverless.
//
// Por que existe: CORS no es un control de acceso (la cabecera Origin la pone
// el cliente y curl/scripts la ignoran), asi que sin limite cualquier bot
// puede agotar la cuota de OpenWeather del proyecto y tumbar el sitio.
//
// Alcance: el contador vive en memoria de la instancia de la funcion. Netlify
// puede levantar varias instancias en paralelo, por lo que esto es una defensa
// best-effort que frena abuso trivial pero NO es una cuota exacta. Para un
// limite estricto hace falta un almacen compartido (Netlify Blobs, Upstash)
// o el rate limiting del proxy.

const buckets = new Map();
let lastSweep = 0;
const SWEEP_INTERVAL_MS = 60_000;

/**
 * IP del cliente. Solo se confia en valores que pone la plataforma:
 * `x-nf-client-connection-ip` la agrega Netlify y el cliente no la puede
 * falsificar. `x-forwarded-for` SI la puede enviar el cliente, asi que no se
 * usa como respaldo: rotar esa cabecera permitiria evadir el limite.
 * Si falta todo, todos caen en un mismo bucket (falla cerrada, no abierta).
 */
export function clientIp(request, context) {
  const fromNetlify = (
    request.headers.get('x-nf-client-connection-ip') || ''
  ).trim();
  return fromNetlify || context?.ip || 'desconocida';
}

function sweep(now) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Crea un verificador de limite de ventana fija.
 * @param {{namespace: string, limit: number, windowMs: number}} options
 * @returns {(request: Request, context?: {ip?: string}) => {allowed: boolean, retryAfter: number}}
 */
export function rateLimit({ namespace, limit, windowMs }) {
  return function check(request, context) {
    const now = Date.now();
    const key = `${namespace}:${clientIp(request, context)}`;
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      sweep(now);
      return { allowed: true, retryAfter: 0 };
    }

    current.count += 1;

    if (current.count > limit) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000))
      };
    }

    return { allowed: true, retryAfter: 0 };
  };
}
