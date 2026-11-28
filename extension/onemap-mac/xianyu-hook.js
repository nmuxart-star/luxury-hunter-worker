// Se ejecuta en la página de Goofish (mundo MAIN, al empezar a cargar): guarda
// lo que responde el buscador de Xianyu para que la extensión lo lea. No cambia
// nada de la página ni de sus peticiones; solo copia la respuesta.
(()=>{
  if(window.__lhXYHook)return;
  window.__lhXYHook=true;
  window.__lhXY=[];
  const diag=window.__lhXYDiag={requests:0,responses:0,pending:0,networkErrors:0,bodyReadErrors:0};
  const API='mtop.taobao.idlemtopsearch.pc.search/';
  const keep=(url,text)=>{if(String(url).includes(API)){diag.responses++;window.__lhXY.push({at:Date.now(),text:String(text||'').slice(0,1_500_000)});}};
  const of=window.fetch;
  window.fetch=async function(...a){
    const u=typeof a[0]==='string'?a[0]:a[0]?.url;
    const tracked=String(u).includes(API);
    if(tracked){diag.requests++;diag.pending++;}
    let r;
    try{r=await of.apply(this,a);}catch(e){if(tracked){diag.networkErrors++;diag.pending--;}throw e;}
    try{if(tracked){diag.lastHttpStatus=r.status;r.clone().text().then(t=>keep(u,t)).catch(()=>{diag.bodyReadErrors++;}).finally(()=>{diag.pending--;});}}catch{if(tracked){diag.bodyReadErrors++;diag.pending--;}}
    return r;
  };
  const oo=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open=function(m,u,...r){this.__lhu=u;return oo.call(this,m,u,...r);};
  XMLHttpRequest.prototype.send=function(...a){
    const tracked=String(this.__lhu).includes(API);
    if(tracked){diag.requests++;diag.pending++;}
    this.addEventListener('loadend',()=>{if(tracked){diag.pending--;diag.lastHttpStatus=this.status;if(!this.status)diag.networkErrors++;}},{once:true});
    this.addEventListener('load',()=>{try{if(String(this.__lhu).includes(API))keep(this.__lhu,this.responseText);}catch{}});
    return os.apply(this,a);
  };
})();
