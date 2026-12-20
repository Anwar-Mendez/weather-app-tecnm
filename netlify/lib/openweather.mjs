// netlify/lib/openweather.mjs
// Logica de OpenWeather compartida por las funciones de Netlify.
// Portada desde App/proyecto/backend/src/services/openWeatherService.js,
// sin la capa de SQLite (en funciones serverless no hay disco persistente).

const GEO_URL = 'https://api.openweathermap.org/geo/1.0/direct';
const ONECALL_URL = 'https://api.openweathermap.org/data/3.0/onecall';

// Origenes autorizados a llamar la API desde el navegador.
// Debe coincidir con el origen real del sitio en GitHub Pages: si el repo
// cambia de cuenta u organizacion, actualizar aqui y en
// App/proyecto/backend/src/server.js (ALLOWED_ORIGINS lo sobreescribe).
const DEFAULT_ORIGINS = [
  'https://anwar-mendez.github.io',
  'http://localhost:5173',
  'http://localhost:4173'
];

export function allowedOrigins() {
  const fromEnv = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return fromEnv.length > 0 ? fromEnv : DEFAULT_ORIGINS;
}

export function corsHeaders(request) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    Vary: 'Origin',
    // Las reglas [[headers]] de netlify.toml NO se aplican a las respuestas
    // generadas por las Functions, asi que las cabeceras de seguridad van
    // aqui: cubren los JSON, los 429 y los preflight.
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()'
  };

  const origin = request.headers.get('origin');
  if (origin && allowedOrigins().includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET,OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    // Permite que el navegador lea Retry-After en las respuestas 429.
    headers['Access-Control-Expose-Headers'] = 'Retry-After';
  }

  return headers;
}

export function jsonResponse(request, body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), ...extraHeaders }
  });
}

export function preflight(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Respuesta 429 con Retry-After, usada por las funciones cuando se excede el
 * limite de frecuencia por IP.
 */
export function tooManyRequests(request, retryAfter) {
  return jsonResponse(
    request,
    { error: 'Demasiadas peticiones, intenta de nuevo en unos segundos' },
    429,
    { 'Retry-After': String(retryAfter) }
  );
}

function apiKey() {
  const key = process.env.OPENWEATHER_API_KEY;
  return key && key.trim() ? key.trim() : null;
}

export function sanitizeCity(city) {
  // NFC: sin normalizar, "Merida" con acento combinante (NFD) no pasa el
  // regex, porque U+0301 es una marca (\p{M}) y no una letra (\p{L}).
  const trimmed = (city || '').trim().normalize('NFC');
  if (!trimmed) return null;
  // Letras (incluye acentos), espacios, comas, puntos y guiones.
  const regex = /^[\p{L}\p{M}\p{N}\s,.'’-]{1,80}$/u;
  return regex.test(trimmed) ? trimmed : null;
}

export function sanitizeQuery(query) {
  const trimmed = (query || '').trim().normalize('NFC');
  if (!trimmed) return null;
  const regex = /^[\p{L}\p{M}\p{N}\s,.'’-]{1,80}$/u;
  return regex.test(trimmed) ? trimmed : null;
}

function iconFromId(id) {
  if (id >= 200 && id < 600) return '🌧️';
  if (id >= 600 && id < 700) return '❄️';
  if (id >= 700 && id < 800) return '🌫️';
  if (id === 800) return '☀️';
  if (id > 800) return '⛅';
  return '☁️';
}

export function mapToFrontend(openData, cityName) {
  const dateStr = new Date().toLocaleString('es-MX', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Cancun'
  });

  const current = openData.current || {};
  const hourly = openData.hourly || [];

  const currentWeather = {
    location: cityName,
    date: dateStr,
    temperature: `${Math.round(current.temp)}°C`,
    description: current.weather?.[0]?.description || 'Sin descripción',
    humidity: `${current.humidity}%`,
    wind: `${current.wind_speed} m/s`,
    pressure: `${current.pressure} hPa`,
    visibility:
      current.visibility != null ? `${current.visibility / 1000} km` : 'N/D',
    icon: iconFromId(current.weather?.[0]?.id || 800)
  };

  const hourlyForecast = hourly.slice(0, 24).map((h) => ({
    t: new Date(h.dt * 1000).toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Cancun'
    }),
    i: iconFromId(h.weather?.[0]?.id || 800),
    v: `${Math.round(h.temp)}°C`
  }));

  const cards = [
    { title: 'Sensación térmica', content: `${Math.round(current.feels_like)}°C` },
    { title: 'Índice UV', content: current.uvi != null ? `${current.uvi}` : 'N/D' },
    { title: 'Nubosidad', content: current.clouds != null ? `${current.clouds}%` : 'N/D' },
    { title: 'Presión del aire', content: `${current.pressure} hPa` }
  ];

  return { currentWeather, hourlyForecast, cards };
}

export async function getWeather(cityRaw) {
  const key = apiKey();
  if (!key) {
    const err = new Error('API key de OpenWeather no configurada');
    err.code = 'NO_API_KEY';
    throw err;
  }

  const city = cityRaw.trim();

  // 1) Geocoding para obtener lat/lon
  const geoUrl = new URL(GEO_URL);
  geoUrl.searchParams.set('q', city);
  geoUrl.searchParams.set('limit', '1');
  geoUrl.searchParams.set('appid', key);

  const geoRes = await fetch(geoUrl.toString());
  if (!geoRes.ok) {
    throw new Error(`Error geocoding (${geoRes.status})`);
  }

  const geoData = await geoRes.json();
  if (!Array.isArray(geoData) || geoData.length === 0) {
    const err = new Error('Ciudad no encontrada');
    err.code = 'CITY_NOT_FOUND';
    throw err;
  }

  const { lat, lon, name, country, state } = geoData[0];
  const fullName = [name, state, country].filter(Boolean).join(', ');

  // 2) One Call 3.0 (actual + hourly)
  const oneUrl = new URL(ONECALL_URL);
  oneUrl.searchParams.set('lat', lat);
  oneUrl.searchParams.set('lon', lon);
  oneUrl.searchParams.set('appid', key);
  oneUrl.searchParams.set('units', 'metric');
  oneUrl.searchParams.set('lang', 'es');
  oneUrl.searchParams.set('exclude', 'minutely,daily,alerts');

  const weatherRes = await fetch(oneUrl.toString());
  if (!weatherRes.ok) {
    const err = new Error(`Error OpenWeather (${weatherRes.status})`);
    err.code = 'UPSTREAM';
    err.status = weatherRes.status;
    throw err;
  }

  const data = await weatherRes.json();
  return mapToFrontend(data, fullName);
}

export async function searchPlaces(queryRaw) {
  const key = apiKey();
  if (!key) {
    const err = new Error('API key de OpenWeather no configurada');
    err.code = 'NO_API_KEY';
    throw err;
  }

  const url = new URL(GEO_URL);
  url.searchParams.set('q', queryRaw);
  url.searchParams.set('limit', '10');
  url.searchParams.set('appid', key);

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Error geocoding (${res.status})`);
  }

  const data = await res.json();
  return data.map((place) => ({
    name: [place.name, place.state, place.country].filter(Boolean).join(', '),
    lat: place.lat,
    lon: place.lon,
    country: place.country,
    state: place.state || null
  }));
}
