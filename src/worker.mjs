const mountRoots = new Set(["/pptx", "/hwpx", "/estipdf", "/uthabiti", "/workload-balance"]);

const redirect = (status, location) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store", Location: location } });

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(request);

    if (mountRoots.has(url.pathname)) return redirect(307, `${url.pathname}/${url.search}`);

    if (url.pathname === "/tools") return redirect(302, `/${url.search}`);
    return env.ASSETS.fetch(request);
  },
};
