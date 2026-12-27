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
    .v-negociable{background:#fff3cd;color:#7a5b00}.v-caro,.v-no{background:#fde0df;color:#8a1c14}.v-sin_datos{background:#eceff1;color:#455a64}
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
  fab.addEventListener('click',()=>{
    if(panel.classList.contains('open')){close();return;}
    if(last&&last.url===location.href){render(last.result,false);return;}
    void analyze();
  });
})();
