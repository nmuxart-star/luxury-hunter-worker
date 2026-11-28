import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {xianyuDiagnostic as diag,xianyuDiagnosticMessage as message,xianyuTransportDiagnostic} from '../scripts/xianyu-diagnostics.mjs';

test('a valid empty search is not a capture failure',()=>{
  assert.equal(diag({text:JSON.stringify({ret:['SUCCESS::ok'],data:{resultList:[]}})}).kind,'ok');
});
test('session, challenge and network block have separate evidence',()=>{
  assert.equal(diag({text:JSON.stringify({ret:['FAIL_SYS_TOKEN_EXPIRED::private value']})}).kind,'session');
  const d=diag({text:JSON.stringify({ret:['FAIL_SYS_USER_VALIDATE::https://secret.example/token']})});
  assert.equal(d.kind,'verification');assert.deepEqual(d.ret,['FAIL_SYS_USER_VALIDATE']);
  assert.equal(diag({hard:true}).kind,'network_block');
  assert.equal(diag({diagnostic:{overlayVisible:true}}).kind,'verification');
});
test('capture failure reports observed counts without inventing the cause',()=>{
  const d=diag({diagnostic:{version:1,phase:'esperar resultados',requests:1,responses:0,pending:1,hookPresent:true,elapsedMs:40000}});
  assert.equal(d.kind,'capture_missing');const text=message(d);
  assert.match(text,/1 peticiones/);assert.match(text,/0 respuestas/);assert.match(text,/Causa interna sin confirmar/);
  assert.doesNotMatch(text,/queda en pausa|van por la nube/);
  assert.equal(diag({diagnostic:{version:1,hookPresent:false}}).hookPresent,false);
});
test('HTTP, network, body read, timeout and malformed JSON are distinguished',()=>{
  for(const [facts,kind] of [[{lastHttpStatus:429},'http_error'],[{networkErrors:1},'network_error'],[{bodyReadErrors:1},'capture_read_error'],[{timedOut:true},'timeout']]){
    assert.equal(diag({diagnostic:facts}).kind,kind);
  }
  assert.equal(diag({text:'<html>failure</html>'}).kind,'invalid_json');
  assert.equal(diag({text:'{"ret":["FAIL_BIZ_BUSY::try later"]}'}).kind,'api_error');
});
test('old extensions yield an explicit unknown diagnosis, never a guessed logout',()=>{
  const d=diag({status:502,title:'Search',finalUrl:'https://www.goofish.com/search?q=bag'});
  assert.equal(d.kind,'unknown');assert.match(message(d),/no aportó diagnóstico detallado/);
  assert.doesNotMatch(message(d),/sesión.*caducada/);
});
test('diagnostics discard private bodies, URLs, error messages and arbitrary fields',()=>{
  const secret='PRIVATE_COOKIE_123';
  const d=diag({text:JSON.stringify({ret:['FAIL_SYS_TOKEN_EXPIRED::'+secret],cookies:secret}),error:secret,
    finalUrl:'https://example.com?token='+secret,diagnostic:{phase:secret,cookie:secret,body:secret,elapsedMs:-4,requests:NaN}});
  assert.equal(d.phase,'desconocido');assert.equal(d.elapsedMs,undefined);assert.equal(d.requests,undefined);
  assert.doesNotMatch(JSON.stringify(d)+message(d),new RegExp(secret));
});
test('bridge failures are not described as a rejection by Xianyu',()=>{
  const e=new Error('private server body');e.bridgeStatus=401;e.cause={code:'ECONNREFUSED'};
  const d=xianyuTransportDiagnostic(e);assert.equal(d.kind,'bridge_error');assert.equal(d.bridgeHttpStatus,401);
  assert.match(message(d),/HTTP del puente 401/);assert.match(message(d),/ECONNREFUSED/);assert.doesNotMatch(message(d),/private server/);
  assert.equal(xianyuTransportDiagnostic({name:'TimeoutError'}).kind,'timeout');
});

const hook=fs.readFileSync(new URL('../extension/onemap-mac/xianyu-hook.js',import.meta.url),'utf8');
const facts=fs.readFileSync(new URL('../extension/onemap-mac/xianyu-diagnostics.js',import.meta.url),'utf8');
const API='https://h5api.m.goofish.com/h5/mtop.taobao.idlemtopsearch.pc.search/1.0/';
function hookContext(fetch){
  class XHR{open(){}send(){}addEventListener(){}}
  const ctx=vm.createContext({XMLHttpRequest:XHR,window:{fetch},Date});vm.runInContext(hook,ctx);return ctx;
}
test('the hook measures only search requests and preserves the original fetch result',async()=>{
  const response={status:200,clone:()=>({text:async()=>'{}'})};const ctx=hookContext(async()=>response);
  assert.equal(await ctx.window.fetch(API),response);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ctx.window.__lhXYDiag.requests,1);assert.equal(ctx.window.__lhXYDiag.responses,1);assert.equal(ctx.window.__lhXYDiag.pending,0);
  await ctx.window.fetch('https://www.goofish.com/other');assert.equal(ctx.window.__lhXYDiag.requests,1);
  vm.runInContext(hook,ctx);assert.equal(ctx.window.__lhXYDiag.requests,1); // no double wrapping
});
test('network failures and unreadable responses retain their original outcome',async()=>{
  const failure=new Error('offline');const ctx=hookContext(async()=>{throw failure;});
  await assert.rejects(ctx.window.fetch(API),e=>e===failure);assert.equal(ctx.window.__lhXYDiag.networkErrors,1);assert.equal(ctx.window.__lhXYDiag.pending,0);
  const response={status:403,clone:()=>({text:async()=>{throw failure;}})};const read=hookContext(async()=>response);
  assert.equal(await read.window.fetch(API),response);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(read.window.__lhXYDiag.bodyReadErrors,1);assert.equal(read.window.__lhXYDiag.lastHttpStatus,403);assert.equal(read.window.__lhXYDiag.pending,0);
});
test('page facts see a fixed verification overlay without returning page contents',()=>{
  const ctx=vm.createContext({window:{__lhXYHook:true,__lhXYDiag:{requests:2,responses:0,cookies:'private'}},
    document:{hidden:true,body:{innerText:'private'},querySelectorAll:()=>[{offsetParent:null,getClientRects:()=>[{}]}]},
    getComputedStyle:()=>({display:'block',visibility:'visible',opacity:'1'}),location:{pathname:'/search',hostname:'www.goofish.com'}});
  vm.runInContext(facts,ctx);const d=vm.runInContext('lhXianyuPageFacts()',ctx);
  assert.equal(d.overlayVisible,true);assert.equal(d.hookPresent,true);assert.equal(d.pageHidden,true);
  assert.equal(d.requests,2);assert.doesNotMatch(JSON.stringify(d),/private|cookie|body/);
});
