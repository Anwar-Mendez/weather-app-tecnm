// netlify/functions/weather.mjs
// GET /api/weather?location=<ciudad>
// Reemplaza a App/proyecto/backend/src/routes/weatherRoutes.js en Netlify.
import {
  getWeather,
  jsonResponse,
  preflight,
  sanitizeCity,
  tooManyRequests
} from '../lib/openweather.mjs';
import { rateLimit } from '../lib/rateLimit.mjs';

// 30 peticiones por minuto y por IP: suficiente para usar la app a mano y
// poco para que un script agote la cuota diaria de OpenWeather.
const checkRate = rateLimit({ namespace: 'weather', limit: 30, windowMs: 60_000 });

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
  const location = url.searchParams.get('location') || url.searchParams.get('city');
  const city = sanitizeCity(location);

  if (!city) {
    return jsonResponse(
      request,
      { error: 'Parámetro "location" inválido o vacío' },
      400
    );
  }

  try {
    const data = await getWeather(city);
    return jsonResponse(request, data);
  } catch (err) {
    if (err.code === 'CITY_NOT_FOUND') {
      return jsonResponse(request, { error: 'Ciudad no encontrada' }, 404);
    }
    if (err.code === 'NO_API_KEY') {
      console.error('[weather] falta OPENWEATHER_API_KEY');
      return jsonResponse(
        request,
        { error: 'Servicio de clima no configurado' },
        503
      );
    }
    // Solo el mensaje: la URL con la API key nunca se registra.
    console.error('[weather] error:', err.message);
    return jsonResponse(
      request,
      { error: 'Error interno en el servicio de clima' },
      502
    );
  }
};
