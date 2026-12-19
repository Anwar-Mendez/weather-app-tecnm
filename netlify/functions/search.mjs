// netlify/functions/search.mjs
// GET /api/search?query=<texto>
// Reemplaza a App/proyecto/backend/src/routes/searchRoutes.js en Netlify.
import {
  jsonResponse,
  preflight,
  sanitizeQuery,
  searchPlaces,
  tooManyRequests
} from '../lib/openweather.mjs';
import { rateLimit } from '../lib/rateLimit.mjs';

// Mas holgado que /api/weather porque el frontend busca con debounce.
const checkRate = rateLimit({ namespace: 'search', limit: 60, windowMs: 60_000 });

export default async (request, context) => {
  if (request.method === 'OPTIONS') {
    return preflight(request);
  }

  if (request.method !== 'GET') {
    return jsonResponse(request, { error: 'Método no permitido' }, 405);
  }

  const limit = checkRate(request, context);
  if (!limit.allowed) {
    return tooManyRequests(request, limit.retryAfter);
  }

  const url = new URL(request.url);
  const raw = url.searchParams.get('query') || url.searchParams.get('q');
  const query = sanitizeQuery(raw);

  if (!query) {
    return jsonResponse(request, [], 200);
  }

  // El frontend no busca con menos de 2 letras.
  if (query.length < 2) {
    return jsonResponse(request, [], 200);
  }

  try {
    const results = await searchPlaces(query);
    return jsonResponse(request, results);
  } catch (err) {
    if (err.code === 'NO_API_KEY') {
      console.error('[search] falta OPENWEATHER_API_KEY');
      return jsonResponse(
        request,
        { error: 'Servicio de clima no configurado' },
        503
      );
    }
    console.error('[search] error:', err.message);
    return jsonResponse(request, { error: 'Error consultando lugares' }, 502);
  }
};
