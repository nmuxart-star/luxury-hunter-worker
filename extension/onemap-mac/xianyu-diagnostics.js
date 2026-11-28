// Serialized into the page by executeScript. Return counts and booleans only.
function lhXianyuPageFacts(){
  const vis=el=>{const s=getComputedStyle(el);return el.getClientRects().length>0&&s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)!==0;};
  const m=window.__lhXYDiag||{};
  const facts={version:1,hookPresent:window.__lhXYHook===true,pageHidden:document.hidden===true,
    overlayVisible:[...document.querySelectorAll('div.baxia-dialog-mask,[class*="baxia-dialog"],iframe[src*="punish"],iframe[src*="captcha"]')].some(vis),
    loginPage:/login|passport/i.test(location.pathname)||/passport|login/.test(location.hostname)};
  for(const k of ['requests','responses','pending','networkErrors','bodyReadErrors','lastHttpStatus']){
    if(typeof m[k]==='number'&&Number.isFinite(m[k])&&m[k]>=0)facts[k]=Math.min(Math.round(m[k]),1e9);
  }
  return facts;
}
