(function(){
  'use strict';
  const key='codeinw_rail_appearance_v1', root=document.documentElement;
  const defaults={premium:true,ambient:true,intensity:35,color:'#ffffff',style:'line'};
  function clean(p){p=p&&typeof p==='object'?p:{};return {
    premium:typeof p.premium==='boolean'?p.premium:defaults.premium,
    ambient:typeof p.ambient==='boolean'?p.ambient:defaults.ambient,
    intensity:Number.isFinite(Number(p.intensity))?Math.max(0,Math.min(100,Number(p.intensity))):defaults.intensity,
    color:/^#[0-9a-f]{6}$/i.test(p.color||'')?p.color:defaults.color,
    style:['line','fill','line-only'].includes(p.style)?p.style:defaults.style
  };}
  let state=defaults;
  try{state=clean(JSON.parse(localStorage.getItem(key)||'{}'));}catch(_){}
  const el=id=>document.getElementById(id);
  function apply(){
    root.dataset.railPremium=state.premium?'on':'off';
    root.dataset.railAmbient=state.ambient?'on':'off';
    root.dataset.railStyle=state.style;
    root.style.setProperty('--rail-light',state.color);
    const rgb=[1,3,5].map(i=>parseInt(state.color.slice(i,i+2),16));
    root.style.setProperty('--rail-glow','rgba('+rgb.join(',')+','+(state.intensity/100*.30)+')');
    if(!el('railPremium'))return;
    el('railPremium').checked=state.premium; el('railAmbient').checked=state.ambient;
    el('railIntensity').value=state.intensity; el('railIntensityValue').textContent=state.intensity+'%';
    el('railColor').value=state.color; el('railColorValue').textContent=state.color.toUpperCase();
    el('railStyle').value=state.style;
  }
  function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch(_){}apply();}
  function bind(){
    if(!el('railPremium')||el('railPremium').dataset.bound)return;
    el('railPremium').dataset.bound='1';
    const fields={railPremium:'premium',railAmbient:'ambient',railIntensity:'intensity',railColor:'color',railStyle:'style'};
    Object.keys(fields).forEach(id=>el(id).addEventListener('input',function(){
      state=clean({...state,[fields[id]]:this.type==='checkbox'?this.checked:this.value});save();
    }));
    el('railReset').addEventListener('click',()=>{state={...defaults};save();});
    apply();
  }
  apply();bind();
  // Settings is loaded lazily; observe only until its controls are mounted.
  const observer=new MutationObserver(()=>{if(el('railPremium')){bind();observer.disconnect();}});
  if(!el('railPremium'))observer.observe(document.getElementById('tab-settings')||document.body,{childList:true,subtree:true});
  window.resetRailAppearance=function(){state={...defaults};save();};
})();