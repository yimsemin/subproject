import assert from "node:assert/strict";
import test from "node:test";
import { EARLIEST_START, handleLegacy, TRACKTXT_CUTOFF, WEBSITE_CUTOFF } from "./worker.mjs";
import { PPTX_PUBLIC_PATHS } from "./pptx-public-paths.mjs";
const before = TRACKTXT_CUTOFF - 1;
const run = (host, path, now = before, request = {}, env = {}) =>
  handleLegacy(new Request("https://" + host + ".subproject.kr" + path, request), env, now);

test("the eight exact hosts allow only documented GET/HEAD routes", async () => {
  const names = {"simple-light":"/tools/simple-light/",wakeup:"/tools/wakeup/",
    videoready:"/tools/videoready/",pptx:"/pptx/",blockplan:"/blockplan/",estipdf:"/estipdf/",
    tracktxt:"/tools/tracktxt/",uthabiti:"/uthabiti/"};
  const search = "?tag=a%2fb&tag=a+b&empty=&x=%F0%9F%92%A1";
  for(const [host,path] of Object.entries(names)) {
    for(const method of ["GET","HEAD"]) for(const local of ["/","/index.html"]) {
      const r=await run(host,local+search+"#private",WEBSITE_CUTOFF-1,{method});
      assert.equal(r.status,307);
      assert.equal(r.headers.get("Location"),"https://subproject.kr"+path+search);
      assert.equal(r.headers.get("Cache-Control"),"no-store");
      assert.equal(await r.text(),"");
    }
    for(const t of [WEBSITE_CUTOFF,WEBSITE_CUTOFF+1]) {
      const gone=await run(host,"/",t);
      assert.equal(gone.status,410); assert.equal(gone.headers.get("location"),null);
    }
    for(const p of ["/admin","/api/enka","/_headers","/neighbor","/assets/module.js","/%69ndex.html"]) {
      assert.equal((await run(host,p)).status,404);
    }
    assert.equal((await run(host,"/",before,{method:"POST"})).status,404);
  }
  for(const url of ["https://subproject.kr/","https://gitbook.subproject.kr/","https://tracktxt.subproject.kr.invalid/",
                    "https://tracktxt.subproject.kr:8443/","http://tracktxt.subproject.kr/","https://subprojectkr.pages.dev/"]) {
    const r=await handleLegacy(new Request(url,{headers:{"x-forwarded-host":"tracktxt.subproject.kr"}}),{},before);
    assert.equal(r.status,404);
  }
});

test("no redirects or API forwarding before the approved cutover window", async () => {
  assert.equal(new Date(EARLIEST_START).toISOString(), "2026-12-04T15:00:00.000Z");
  assert.equal(new Date(TRACKTXT_CUTOFF).toISOString(), "2026-12-05T01:32:45.000Z");
  assert.equal(new Date(WEBSITE_CUTOFF).toISOString(), "2026-12-31T15:00:00.000Z");
  const forbidden = { TRACKTXT: {fetch: () => assert.fail("forwarded before Sunday")} };
  for (const [host,path] of [["simple-light","/en/"],["tracktxt","/api/resolve"],["tracktxt","/openapi.json"]]) {
    const r=await run(host,path,EARLIEST_START-1,{},forbidden);
    assert.equal(r.status,404);
    assert.equal(r.headers.get("location"),null);
  }
  assert.equal((await run("simple-light","/en/",EARLIEST_START)).status,307);
});

test("PPTX distribution has exact app, notice and decoder paths, not wildcard exposure", async () => {
  assert.equal(new Set(PPTX_PUBLIC_PATHS).size, PPTX_PUBLIC_PATHS.length);
  for (const file of ["/LICENSE","/THIRD_PARTY_NOTICES.md","/src/app.js","/vendor/jszip.min.js",
    "/vendor/dv-decoder/COPYING.LGPLv2.1","/vendor/dv-decoder/dvdecoder.wasm",
    "/vendor/mediabunny/LICENSE.aac-encoder","/vendor/mediabunny/mediabunny-aac-encoder.min.js"]) {
    assert.ok(PPTX_PUBLIC_PATHS.includes(file),file);
  }
  for (const file of PPTX_PUBLIC_PATHS) {
    assert.match(file,/^\/[a-zA-Z0-9._/-]+$/);
    assert.doesNotMatch(file,/^\/_|\.\./);
    for (const method of ["GET","HEAD"]) {
      const r=await run("pptx",file+"?v=1&v=2",WEBSITE_CUTOFF-1,{method});
      assert.equal(r.status,307,file);
      assert.equal(r.headers.get("location"),"https://subproject.kr/pptx"+file+"?v=1&v=2");
    }
    assert.equal((await run("pptx",file,WEBSITE_CUTOFF)).status,410,file);
  }
  for (const file of ["/_headers","/vendor/other.js","/src/private.js","/download","/admin"]) {
    assert.equal((await run("pptx",file)).status,404,file);
  }
});

test("Simple Light preserves encoded presets and the original explicit language precedence", async () => {
  for(const [path,query] of [
    ["/en?mode=a+b&color=%23abcd&color=%23ffFF","?mode=a+b&color=%23abcd&color=%23ffFF&lang=en"],
    ["/en/?lang=ko&mode=flash","?lang=ko&mode=flash"],
    ["/en/index.html?%6cang=bad&temp=2700&lang=en","?temp=2700&lang=en"],
    ["/?lang=en&color=%23abc","?lang=en&color=%23abc"],
  ]) {
    const r=await run("simple-light",path);
    assert.equal(r.headers.get("location"),"https://subproject.kr/tools/simple-light/"+query);
  }
});

test("only verified BlockPlan and EstiPDF deep pages are mapped", async () => {
  for(const old of ["/topdesign","/topdesign/","/topdesign.html"]) {
    assert.equal((await run("blockplan",old+"?tag=1&tag=2")).headers.get("location"),
      "https://subproject.kr/blockplan/topdesign?tag=1&tag=2");
  }
  const editor=await run("estipdf","/?tool=setup#section");
  assert.equal(editor.headers.get("location"),"https://subproject.kr/estipdf/?tool=setup");
  assert.equal(editor.headers.get("referrer-policy"),"no-referrer");
  assert.equal((await run("estipdf","/ai-guide.md")).headers.get("location"),"https://subproject.kr/estipdf/ai-guide.md");
  assert.equal((await run("estipdf","/preview")).status,404,"old fallback is not a migration alias");
});

test("TrackTXT binding keeps body, query, public status and discovery; strictly never calls at cutoff", async () => {
  const seen=[];
  const env={TRACKTXT:{async fetch(r){
    seen.push({url:r.url,method:r.method,body:await r.text(),headers:r.headers});
    const response = r.method==="POST" ? '{"tracks":[{"title":"Sample"}]}' : "title";
    return new Response(response,{status:r.method==="POST"?200:400,headers:{
      "content-type":r.method==="POST"?"application/json":"text/plain","x-tracktxt-cache":"MISS",
      "set-cookie":"must-not-escape=1"
    }});
  }}};
  const postBody = JSON.stringify({url:"https://open.spotify.com/track/" + "0".repeat(22)});
  const extra={headers:{cookie:"private=1",authorization:"Bearer no",origin:"https://other.invalid",referer:"https://other.invalid/","x-forwarded-host":"other.invalid"}};
  const g=await run("tracktxt","/api/resolve?x=%2f&x=a+b",before,extra,env);
  assert.equal(g.status,400); assert.equal(g.headers.get("location"),null);
  assert.equal(await g.text(),"title"); assert.equal(g.headers.get("set-cookie"),null);
  assert.equal(g.headers.get("cache-control"),"no-store");
  assert.equal(g.headers.get("link"),'</llms.txt>; rel="describedby"; type="text/markdown"');
  const p=await run("tracktxt","/api/resolve",before,{method:"POST",body:postBody,headers:{
    ...extra.headers, "content-type":"application/json"
  }},env);
  assert.equal(p.status,200); assert.match(await p.text(),/Sample/);
  const pairs=seen.map(({url,method,body})=>[url,method,body]); seen.forEach(({headers})=>{
    for(const k of Object.keys(extra.headers)) assert.equal(headers.get(k),null,k);
  });
  assert.deepEqual(pairs,[["https://subproject.kr/tools/tracktxt/api/resolve?x=%2f&x=a+b","GET",""],
    ["https://subproject.kr/tools/tracktxt/api/resolve","POST",postBody]]);
  const wrong=await run("tracktxt","/api/resolve",before,{method:"OPTIONS"},env);
  assert.equal(wrong.status,405); assert.equal(wrong.headers.get("allow"),"GET, POST");
  for(const method of ["GET","HEAD","POST","OPTIONS"]) for(const t of [TRACKTXT_CUTOFF,TRACKTXT_CUTOFF+1]) {
    const gone=await run("tracktxt","/api/resolve",t,{method},env);
    assert.equal(gone.status,410); assert.equal(gone.headers.get("location"),null);
    assert.equal(gone.headers.get("cache-control"),"no-store");
    if(method==="HEAD") assert.equal(await gone.text(),"");
    else assert.equal((await gone.json()).endpoint,"https://subproject.kr/tools/tracktxt/api/resolve");
  }
  assert.equal(seen.length,2);
  const discovery=await run("tracktxt","/openapi.json",before,{},env);
  assert.equal((await discovery.json()).servers[0].url,"https://tracktxt.subproject.kr");
  assert.equal((await run("tracktxt","/llms.txt",TRACKTXT_CUTOFF,{},env)).status,410);
  assert.equal((await run("tracktxt","/",TRACKTXT_CUTOFF,{},env)).status,307);
  assert.equal((await run("tracktxt","/api/resolve/",before,{},env)).status,404);
  assert.equal(seen.length,2);
});

test("TrackTXT binding fails closed with no redirect or input details", async () => {
  for(const outbound of [undefined,{fetch:()=>Response.redirect("https://other.invalid/",302)}]) {
    const r=await run("tracktxt","/api/resolve",before,{}, {TRACKTXT:outbound});
    assert.equal(r.status,502); assert.equal(r.headers.get("location"),null);
  }
});
