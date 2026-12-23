// Proxy serverless para Supabase - evita exponer claves en el frontend
// Las claves se configuran como Environment Variables en Vercel:
//   SUPABASE_URL
//   SUPABASE_ANON_KEY
module.exports = async (req, res) => {
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    res.status(500).json({ error: 'Supabase not configured on server' });
    return;
  }

  // Extraer el path de la ruta (despues de /api/supabase/)
  const url = new URL(req.url, `https://${req.headers.host}`);
  const path = url.pathname.replace(/^\/api\/supabase\//, '');

  // CORS para permitir peticiones desde el frontend
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'apikey, Authorization, Content-Type, Prefer');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const supabaseUrl = `${SUPABASE_URL}/rest/v1/${path}${url.search}`;

  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
  };

  // Copiar headers Prefer si existen (útil para Supabase)
  if (req.headers.prefer) {
    headers.Prefer = req.headers.prefer;
  }

  try {
    const response = await fetch(supabaseUrl, {
      method: req.method,
      headers,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(req.body) : undefined,
    });

    const text = await response.text();
    res.status(response.status);
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/json');
    res.send(text);
  } catch (error) {
    res.status(500).json({ error: 'Proxy error: ' + error.message });
  }
};
