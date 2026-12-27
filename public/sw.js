// Only handle the entry page. Never intercept API calls, images or private exports.
self.addEventListener('fetch',event=>{
  const {request}=event;
  const url=new URL(request.url);
  if(request.mode!=='navigate'||url.origin!==self.location.origin||url.pathname!=='/')return;
  event.respondWith(fetch(request).catch(()=>new Response(`<!doctype html>
    <html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Acervo · Sem ligação</title>
    <main style="font:18px/1.55 system-ui;color:#24493e;max-width:30em;margin:12vh auto;padding:24px">
    <h1>Sem ligação ao Acervo</h1><p>Para consultar o inventário, volta a ligar-te ao servidor.</p>
    <a style="color:#ad3e1f" href="/">Tentar novamente</a></main></html>`,
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'},status:503})));
});
