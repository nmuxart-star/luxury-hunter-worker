// Panel «Luxury Hunter» en las fichas de Xianyu (goofish.com/item).
// No lee nada por su cuenta: solo cuando Nil pulsa el botón, lee el anuncio que
// ya tiene abierto, lo manda a la app Luxury Hunter Inbox de su Mac (a través del
// service worker) y enseña el análisis rápido (sin IA). «Guardar» lo deja en
// «Mis anuncios» de la app.
(function(){
  if(window.__lhPanel)return;
  window.__lhPanel=true;
  const fmt=n=>n==null||!Number.isFinite(Number(n))?'—':new Intl.NumberFormat('es-ES',{maximumFractionDigits:0}).format(Number(n));
  const eur=n=>n==null||!Number.isFinite(Number(n))?'—':`${fmt(n)} €`;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const host=document.createElement('div');
  host.style.cssText='all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483647;font:14px/1.4 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;';
  const root=host.attachShadow({mode:'closed'});
  root.innerHTML=`
  <style>
    *{box-sizing:border-box}
    .fab{width:48px;height:48px;border-radius:50%;border:0;background:#111;color:#e7c873;font:700 15px system-ui;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35)}
    .fab:hover{background:#222}
    .panel{display:none;width:340px;max-height:80vh;overflow:auto;margin-bottom:10px;background:#fff;color:#111;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.35);padding:14px}
    .panel.open{display:block}
    h3{margin:0 0 4px;font-size:15px}
    .sub{color:#666;font-size:12px;margin-bottom:8px}
    .verdict{border-radius:10px;padding:8px 10px;margin:8px 0;font-weight:600}
    .v-muy_interesante{background:#d8f5df;color:#0b5d1e}.v-interesante{background:#e6f6d9;color:#2d5a0b}
    .v-negociable{background:#fff3cd;color:#7a5b00}.v-caro,.v-no{background:#fde0df;color:#8a1c14}.v-sospechoso{background:#efdcf5;color:#4a148c}.v-sin_datos{background:#eceff1;color:#455a64}
    table{width:100%;border-collapse:collapse;margin:6px 0}
    td{padding:3px 0;vertical-align:top}td:last-child{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
    tr.big td{font-size:15px}
    .note{color:#555;font-size:12px;margin:6px 0}
    .row{display:flex;gap:8px;margin-top:10px}
    button.act{flex:1;border:0;border-radius:9px;padding:8px 10px;font:600 13px system-ui;cursor:pointer}
    .save{background:#111;color:#fff}.save[disabled]{background:#9aa}.close{background:#eee;color:#111}
    .err{background:#fde0df;color:#8a1c14;border-radius:10px;padding:8px 10px}
    details{margin-top:6px;font-size:12px;color:#444}
  </style>
  <div class="panel" id="panel"></div>
  <button class="fab" id="fab" title="Luxury Hunter: analizar este anuncio">LH</button>`;
  document.documentElement.appendChild(host);
  const panel=root.getElementById('panel'),fab=root.getElementById('fab');
  let last=null,busy=false;

  const send=msg=>new Promise(resolve=>{
    try{chrome.runtime.sendMessage(msg,res=>resolve(chrome.runtime.lastError?{ok:false,error:'La extensión se ha actualizado: recarga esta pestaña (⌘R).'}:(res||{ok:false,error:'Sin respuesta de la extensión.'})));}
    catch{resolve({ok:false,error:'La extensión se ha actualizado: recarga esta pestaña (⌘R).'});}
  });
  const close=()=>panel.classList.remove('open');
  const show=html=>{panel.innerHTML=html;panel.classList.add('open');panel.querySelector('.close')?.addEventListener('click',close);};

  function render(r,savedNow){
    const saved=savedNow||r.saved_id;
    const known=r.brand?`${esc(r.brand)}${r.model?' · '+esc(r.model):''}${r.size?' · '+esc(r.size):''}`:'Modelo sin reconocer';
    const rows=[
      ['Precio del anuncio',`${fmt(r.price)} ${esc(r.currency)} (${eur(r.price_eur)})`],
      ['Coste puesto en España',eur(r.landed_eur)],
      ['Venta prudente / alta',r.resale_low_eur?`${eur(r.resale_low_eur)} / ${eur(r.resale_high_eur)}`:'—'],
      ['Beneficio si compras',r.profit_low_eur!=null?`${eur(r.profit_low_eur)} a ${eur(r.profit_high_eur)}`:'—'],
    ].map(([a,b])=>`<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    const max=r.max_buy_eur!=null
      ?`<tr class="big"><td>Precio máximo para comprar</td><td>${r.currency==='CNY'?fmt(r.max_buy_local)+' ¥ · ':''}${eur(r.max_buy_eur)}</td></tr>`
      :'';
    const p=r.landed_parts||{};
    const detail=`<details><summary>Cómo se calcula</summary>Producto ${eur(p.producto)} + envío ${eur(p.envio)} + arancel ${eur(p.arancel)} + IVA ${eur(p.iva)} + aduana ${eur(p.aduana)} + Alipay ${eur(p.alipay)} + verificación ${eur(p.verificacion)}. Comisión de reventa ${r.fee_pct} %. Se exige ≥ ${fmt(r.min_profit_eur)} € de beneficio y ≥ ${fmt(r.min_margin_pct)} % de margen con la venta prudente. Cambio ${esc(r.fx?.source||'')}: ${esc(r.fx?.per_eur)} ${esc(r.fx?.currency)}/€.${r.reference_count?` Base: ${fmt(r.reference_count)} fichas (${fmt(r.sold_count)} vendidas).`:''}</details>`;
    show(`<h3>${known}</h3><div class="sub">${esc(r.title)}</div>
      <div class="verdict v-${esc(r.verdict)}">${esc(r.verdict_text)}</div>
      <table>${rows}${max}</table>
      <div class="note">${esc(r.message||'')} Revisa estado, variante y autenticidad: este cálculo no ve las fotos.</div>${detail}
      <div class="row"><button class="act save" id="save"${saved?' disabled':''}>${saved?'✓ Guardado en la app':'Guardar en la app'}</button><button class="act close">Cerrar</button></div>`);
    panel.querySelector('#save')?.addEventListener('click',async ev=>{
      const btn=ev.currentTarget;btn.disabled=true;btn.textContent='Guardando…';
      const res=await send({type:'lh-save',data:last.data});
      if(res.ok){last.result.saved_id=res.result?.id||true;render(last.result,true);}
      else{btn.disabled=false;btn.textContent='Guardar en la app';panel.insertAdjacentHTML('afterbegin',`<div class="err">${esc(res.error)}</div>`);}
    });
  }

  async function analyze(){
    if(busy)return;busy=true;
    show('<h3>Luxury Hunter</h3><div class="sub">Leyendo el anuncio y calculando…</div>');
    try{
      if(typeof lhExtractListing!=='function')throw new Error('No he podido leer el anuncio. Recarga la página.');
      const data=await lhExtractListing();
      if(!data?.title||!data.price)throw new Error('No encuentro el precio o el título: espera a que cargue la ficha y vuelve a pulsar.');
      const res=await send({type:'lh-quick',data});
      if(!res.ok)throw new Error(res.error||'No se pudo analizar.');
      last={data,result:res.result,url:location.href};
      render(res.result,false);
    }catch(error){
      show(`<h3>Luxury Hunter</h3><div class="err">${esc(error.message||error)}</div><div class="row"><button class="act close">Cerrar</button></div>`);
    }finally{busy=false;}
  }
  // ── Listas de resultados (búsqueda, inicio, perfil de vendedor) ────────────
  // Se lee solo lo que ya se ve en pantalla (título y precio de cada tarjeta): no se abre
  // ninguna ficha ni se hace ninguna búsqueda. Cada tarjeta recibe una etiqueta con el veredicto.
  const VERDICT={muy_interesante:['★ ','#0b7a2b','#fff'],interesante:['✓ ','#2e8b1e','#fff'],negociable:['≈ ','#d9a400','#111'],caro:['✗ ','#c0392b','#fff'],
    no:['✗ ','#c0392b','#fff'],sospechoso:['⚠ ','#6a1b9a','#fff'],sin_datos:['? ','#607d8b','#fff']};
  const NOISE=/^(包邮|描述不符包邮退|全新|几乎全新|回复超快|验货宝|信用极好|\d+(?:\.\d+)?万?人(?:想要|付款|浏览)|.*人想要|.*人付款|.*人浏览|[\u4e00-\u9fa5]{2,4}|[¥￥].*|\d+天内|.*分钟前|.*小时前)$/;
  function readCards(){
    const out=[];const seen=new Set();
    for(const a of document.querySelectorAll('a[href*="item?id="]')){
      let id='';try{id=new URL(a.href,location.href).searchParams.get('id')||'';}catch{}
      if(!/^\d{8,20}$/.test(id)||seen.has(id))continue;
      const text=(a.innerText||'').split('\n').map(t=>t.trim()).filter(Boolean);
      const priceMatch=(a.innerText||'').match(/[¥￥]\s*(\d[\d,]*(?:\.\d+)?)/);
      const title=text.filter(t=>!NOISE.test(t)).sort((x,y)=>y.length-x.length)[0]||'';
      const img=a.querySelector('img');
      if(!title||!priceMatch)continue;
      seen.add(id);
      out.push({el:a,item:{url:`https://www.goofish.com/item?id=${id}`,title,price:Number(priceMatch[1].replace(/,/g,'')),currency:'CNY',images:img&&/^https?:/.test(img.src)?[img.src]:[]}});
    }
    return out;
  }
  function chip(card,r){
    card.el.querySelectorAll('[data-lh-chip]').forEach(n=>n.remove());
    const [icon,bg,fg]=VERDICT[r.verdict]||VERDICT.sin_datos;
    const el=document.createElement('div');
    el.setAttribute('data-lh-chip','1');
    const maxText=r.max_buy_eur!=null?` · máx ${r.max_buy_local&&card.item.currency==='CNY'?fmt(r.max_buy_local)+' ¥':eur(r.max_buy_eur)}`:'';
    const label={muy_interesante:'Muy interesante',interesante:'Interesante',negociable:'Negociable',caro:'Caro',no:'Sin margen',sospechoso:'Sospechoso',sin_datos:r.brand?'Sin referencias':'No reconocido'}[r.verdict]||'';
    el.textContent=`${icon}${label}${maxText}${r.saved_id?' · guardado':''}`;
    el.title=`${r.brand?r.brand+(r.model?' · '+r.model:'')+'\n':''}${r.text||''}${r.profit_low_eur!=null?`\nBeneficio con venta prudente: ${eur(r.profit_low_eur)}`:''}\nPulsa para guardar en la app.`;
    el.style.cssText=`position:absolute;left:8px;top:8px;z-index:5;background:${bg};color:${fg};font:600 12px/1.2 -apple-system,system-ui,sans-serif;padding:4px 8px;border-radius:8px;box-shadow:0 1px 6px rgba(0,0,0,.35);cursor:pointer;max-width:calc(100% - 16px)`;
    el.addEventListener('click',async ev=>{
      ev.preventDefault();ev.stopPropagation();
      if(r.saved_id||el.dataset.saving)return;
      el.dataset.saving='1';el.textContent='Guardando…';
      const res=await send({type:'lh-save',data:card.item});
      r.saved_id=res.ok?(res.result?.id||true):r.saved_id;
      delete el.dataset.saving;
      chip(card,r);
      if(!res.ok)alert(res.error);
    },true);
    if(getComputedStyle(card.el).position==='static')card.el.style.position='relative';
    card.el.appendChild(el);
  }
  async function analyzeList(){
    if(busy)return;busy=true;
    show('<h3>Luxury Hunter</h3><div class="sub">Leyendo los anuncios de esta página y calculando…</div>');
    try{
      const cards=readCards();
      if(!cards.length)throw new Error('No encuentro anuncios en esta página. Abre una búsqueda o una ficha de Xianyu y vuelve a pulsar.');
      const res=await send({type:'lh-batch',items:cards.map(c=>c.item)});
      if(!res.ok)throw new Error(res.error||'No se pudo analizar.');
      const results=res.result.results||[];
      const byUrl=new Map(results.map(r=>[r.url,r]));
      let n={good:0,maybe:0,bad:0,unk:0,sus:0};
      const good=[];
      cards.forEach(c=>{
        const r=byUrl.get(c.item.url);if(!r)return;
        chip(c,r);
        if(r.verdict==='muy_interesante'||r.verdict==='interesante'){n.good++;good.push({c,r});}
        else if(r.verdict==='negociable')n.maybe++;
        else if(r.verdict==='sospechoso')n.sus++;
        else if(r.verdict==='sin_datos')n.unk++;
        else n.bad++;
      });
      good.sort((a,b)=>(b.r.profit_low_eur||0)-(a.r.profit_low_eur||0));
      const list=good.slice(0,8).map(({c,r})=>`<tr><td><a href="${esc(c.item.url)}" target="_blank" style="color:#111">${esc((r.brand?r.brand+' '+(r.model||''):c.item.title).slice(0,34))}</a></td><td>${fmt(c.item.price)} ¥ → máx ${r.max_buy_local?fmt(r.max_buy_local)+' ¥':'—'}</td></tr>`).join('');
      show(`<h3>${cards.length} anuncios analizados</h3>
        <div class="sub">Etiqueta en cada tarjeta: pulsa una para guardarla en la app.</div>
        <table><tr><td>★ ✓ Interesantes</td><td>${n.good}</td></tr><tr><td>≈ Negociables</td><td>${n.maybe}</td></tr><tr><td>✗ Caros o sin margen</td><td>${n.bad}</td></tr>
        <tr><td>⚠ Sospechosos (réplica)</td><td>${n.sus}</td></tr><tr><td>? Sin reconocer o sin referencias</td><td>${n.unk}</td></tr></table>
        ${good.length?`<h3 style="margin-top:8px">Mejores</h3><table>${list}</table>`:'<div class="note">Ninguno cumple beneficio y margen con tu base.</div>'}
        <div class="note">Solo lee título y precio de las tarjetas: abre la ficha y pulsa LH para el análisis completo. Si bajas la página, vuelve a pulsar.</div>
        <div class="row"><button class="act save" id="again">Analizar de nuevo</button><button class="act close">Cerrar</button></div>`);
      panel.querySelector('#again')?.addEventListener('click',()=>{void analyzeList();});
    }catch(error){
      show(`<h3>Luxury Hunter</h3><div class="err">${esc(error.message||error)}</div><div class="row"><button class="act close">Cerrar</button></div>`);
    }finally{busy=false;}
  }
  fab.addEventListener('click',()=>{
    if(panel.classList.contains('open')){close();return;}
    if(!/^\/item/.test(location.pathname)){void analyzeList();return;}
    if(last&&last.url===location.href){render(last.result,false);return;}
    void analyze();
  });
})();
