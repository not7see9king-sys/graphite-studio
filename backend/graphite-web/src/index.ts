interface Env {
  ASSETS: {
    fetch(request: Request | string): Promise<Response>;
  };
}

const STATIC_EXT_RE = /\.[a-z0-9]{1,8}$/i;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Canonicalise /graphite -> /graphite/ so relative PWA manifest, sw.js, and WASM paths resolve cleanly
    if (url.pathname === '/graphite') {
      url.pathname = '/graphite/';
      return Response.redirect(url.toString(), 301);
    }

    let response = await env.ASSETS.fetch(request);

    // SPA fallback for directory/client routes only (keep true 404 for missing .gz/.wasm/.js files)
    if (response.status === 404 && !STATIC_EXT_RE.test(url.pathname)) {
      const indexUrl = new URL('/graphite/index.html', url.origin);
      response = await env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    }

    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

    if (url.pathname.endsWith('/sw.js')) {
      headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      headers.set('Service-Worker-Allowed', '/graphite/');
    } else if (
      url.pathname === '/graphite/' ||
      url.pathname.endsWith('/index.html') ||
      url.pathname.endsWith('/manifest.webmanifest')
    ) {
      headers.set('Cache-Control', 'no-cache');
    } else if (url.pathname.startsWith('/graphite/assets/')) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
