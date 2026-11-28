// Only store observed, bounded facts. Never persist API bodies, cookies or challenge URLs.
const PHASES=['puente','hook','abrir ventana','esperar carga','portada','recargar (sin script)','esperar resultados','ordenar','precio','final'];
const KINDS=['ok','session','verification','network_block','http_error','network_error','bridge_error','capture_missing','capture_read_error','timeout','invalid_json','api_error','unknown'];
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.round(v):undefined;
export function xianyuDiagnostic(input={}, {route='mac',kind,now=new Date().toISOString()}={}){
  const facts=input.diagnostic&&typeof input.diagnostic==='object'?input.diagnostic:{};
  let json=null,invalid=false;
  if(input.text){try{json=JSON.parse(input.text);}catch{invalid=true;}}
  const ret=(Array.isArray(json?.ret)?json.ret:[]).map(v=>String(v).split('::')[0]).filter(v=>/^(?:FAIL_[A-Z0-9_]+|RGV[0-9]+|SUCCESS)$/.test(v)).slice(0,4);
  const out={version:1,at:now,route:route==='mac'?'mac':'cloud',phase:PHASES.includes(facts.phase)?facts.phase:'desconocido',ret};
  for(const k of ['elapsedMs','requests','responses','pending','networkErrors','bodyReadErrors','lastHttpStatus']){const n=number(facts[k]);if(n!==undefined)out[k]=Math.min(n,1e9);}
  for(const k of ['hookPresent','overlayVisible','loginPage','pageHidden','tabDiscarded'])if(typeof facts[k]==='boolean')out[k]=facts[k];
  // HTTP refers to Xianyu's observed API response, not the bridge's synthetic 502/504.
  const status=out.lastHttpStatus;
  const explicit=KINDS.includes(kind)?kind:null;
  out.kind=explicit||(
    input.hard?'network_block':input.blocked==='risk'||out.overlayVisible||ret.some(v=>/RGV|VALIDATE|ILLEGAL_ACCESS/.test(v))?'verification':
    input.login||out.loginPage||ret.some(v=>/TOKEN|SESSION|LOGIN|AUTH/.test(v))?'session':
    facts.timedOut===true?'timeout':status>=400?'http_error':out.networkErrors>0?'network_error':out.bodyReadErrors>0?'capture_read_error':
    invalid?'invalid_json':!json&&out.hookPresent===false?'capture_missing':!json&&facts.version===1?'capture_missing':
    ret.some(v=>v!=='SUCCESS')?'api_error':json?'ok':'unknown');
  return out;
}
export function xianyuTransportDiagnostic(error){
  const timedOut=/timeout|abort/i.test(String(error?.name)+' '+String(error?.message));
  const d=xianyuDiagnostic({diagnostic:{phase:'puente'}},{kind:timedOut?'timeout':'bridge_error'});
  if(number(error?.bridgeStatus)!==undefined)d.bridgeHttpStatus=error.bridgeStatus;
  const code=error?.cause?.code;
  if(['ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','UND_ERR_CONNECT_TIMEOUT'].includes(code))d.transportCode=code;
  return d;
}
const EXPLANATIONS={
  session:'Xianyu no reconoce la sesión de esta búsqueda; no confirma que todas tus pestañas estén desconectadas.',
  verification:'Se detectó un control de seguridad de Xianyu.',
  network_block:'Xianyu mostró un bloqueo por tráfico inusual.',
  http_error:'La API de búsqueda devolvió un error HTTP.',
  network_error:'El navegador registró un fallo de red en la petición de búsqueda.',
  bridge_error:'Falló la comunicación entre el bot y el puente del Mac; no confirma un fallo de Xianyu.',
  capture_read_error:'La respuesta llegó, pero Chrome no pudo leer su contenido.',
  capture_missing:'No se capturó una respuesta de búsqueda; no significa que hubiera cero anuncios.',
  timeout:'Se agotó el tiempo de espera de este intento.',
  invalid_json:'La respuesta capturada no era JSON válido.',
  api_error:'Xianyu devolvió un código de error en su API.',
  unknown:'No llegó una respuesta válida. No hay datos suficientes para confirmar la causa.',
  ok:'La búsqueda volvió a entregar una respuesta válida.'
};
export function xianyuDiagnosticMessage(d,{query='',action='Este intento ha fallado. El planificador decidirá el siguiente según la vía disponible y sus pausas.'}={}){
  const label=d.route==='mac'?'Mac / Chrome':'nube';
  const q=String(query).replace(/[\r\n<>]/g,' ').replace(/https?:\/\/\S+/g,'[enlace omitido]').slice(0,80);
  const lines=[`Xianyu · ${label} · ${d.kind}`,q?`Búsqueda: ${q}`:'',EXPLANATIONS[d.kind]||EXPLANATIONS.unknown,`Fase: ${d.phase}.`];
  const facts=[];
  if(d.elapsedMs!==undefined)facts.push(`${Math.round(d.elapsedMs/1000)} s`);
  if(d.requests!==undefined)facts.push(`${d.requests} peticiones`);
  if(d.responses!==undefined)facts.push(`${d.responses} respuestas capturadas`);
  if(d.pending!==undefined)facts.push(`${d.pending} pendientes`);
  if(d.lastHttpStatus!==undefined)facts.push(`HTTP ${d.lastHttpStatus}`);
  if(d.bridgeHttpStatus!==undefined)facts.push(`HTTP del puente ${d.bridgeHttpStatus}`);
  if(d.transportCode)facts.push(d.transportCode);
  if(d.hookPresent===false)facts.push('capturador ausente');
  if(d.networkErrors)facts.push(`${d.networkErrors} fallos de red`);
  if(d.bodyReadErrors)facts.push(`${d.bodyReadErrors} errores al leer la respuesta`);
  if(d.overlayVisible)facts.push('verificación visible');
  if(d.tabDiscarded)facts.push('Chrome descartó la pestaña');
  if(d.ret?.length)facts.push(d.ret.join(', '));
  if(facts.length)lines.push(`Observado: ${facts.join(' · ')}.`);
  if(['capture_missing','timeout'].includes(d.kind))lines.push('Causa interna sin confirmar: demora de la página, captura o respuesta de Xianyu.');
  if(d.kind==='unknown'&&d.route==='mac')lines.push('La extensión no aportó diagnóstico detallado.');
  lines.push(action);
  return lines.filter(Boolean).join('\n');
}
