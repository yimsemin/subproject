import openapi from "./tracktxt-public/openapi.mjs";
import llms from "./tracktxt-public/llms.mjs";
import robots from "./tracktxt-public/robots.mjs";
import sitemap from "./tracktxt-public/sitemap.mjs";

export default Object.freeze({
  "/openapi.json": ["application/json; charset=utf-8", openapi],
  "/llms.txt": ["text/plain; charset=utf-8", llms],
  "/robots.txt": ["text/plain; charset=utf-8", robots],
  "/sitemap.xml": ["application/xml; charset=utf-8", sitemap],
});
