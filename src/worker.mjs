const mountRoots = new Set(["/pptx", "/hwpx", "/blockplan", "/estipdf", "/uthabiti", "/moru"]);

const redirect = (status, location) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store", Location: location } });

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(request);

    if (mountRoots.has(url.pathname)) return redirect(307, `${url.pathname}/${url.search}`);

    if (url.pathname === "/" || url.pathname === "/tools") {
      // Old ?lang=en links move to /en/ and keep their other parameters.
      const languages = url.searchParams.getAll("lang");
      if (languages.length === 1 && languages[0] === "en") {
        url.searchParams.delete("lang");
        return redirect(302, `/en/${url.search}`);
      }
      if (url.pathname === "/tools") return redirect(302, `/${url.search}`);
    }
    return env.ASSETS.fetch(request);
  },
};
