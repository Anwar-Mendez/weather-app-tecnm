// src/middleware/securityHeaders.js
//
// Cabeceras de endurecimiento para la API. Se aplican a mano para no agregar
// dependencias (helmet) a un proyecto pequeno.

function securityHeaders(req, res, next) {
  // Evita que el navegador adivine el tipo de contenido.
  res.set('X-Content-Type-Options', 'nosniff');
  // La API solo devuelve JSON: nada de enmarcarla en un iframe.
  res.set('X-Frame-Options', 'DENY');
  // No filtrar la URL de origen hacia terceros.
  res.set('Referrer-Policy', 'no-referrer');
  // El contenido no necesita permisos de plataforma.
  res.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
}

module.exports = securityHeaders;
