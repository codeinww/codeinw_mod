        // Preserve the saved particle mode and visibility during palette migration.
        localStorage.setItem('codeinw_oled_v2', '1');
        if (typeof savePrefs === 'function') savePrefs();
      }
    } catch (e) {}
  })();

    // The OLED migration above is retained for legacy preference cleanup.
    // Re-apply the selected theme afterwards so its palette is not overwritten.
    if (typeof window.applyThemePalette === 'function') {
      window.applyThemePalette(document.documentElement.getAttribute('data-theme') || 'oled');
    }

  } catch (bootErr) {
    console.error('boot', bootErr);
    try { addLog('Boot warning: ' + (bootErr.message || bootErr)); } catch (_) {}
  }


/* === visual-preferences === */

(function(){
 const key='codeinw_visual_v1', ids=['vpAlpha','vpEnd','vpAngle','vpMotion','vpReduce'];
 const el=id=>document.getElementById(id), root=document.documentElement;
 const defaults={vpAlpha:'0.55',vpEnd:'#17171e',vpAngle:'135',vpMotion:'180',vpReduce:false};
 // This optional editor is not present in the current settings markup and the
 // settings tab is lazy-loaded. Never let a missing control abort core startup.
 if (!ids.every(id=>el(id)) || !el('vpReset') || !el('tab-settings')) return;
 function status(msg,error){const n=el('visualSaveStatus');if(n){n.textContent=msg;n.dataset.state=error?'error':'ok';}}
 function apply(){root.style.setProperty('--panel-alpha',el('vpAlpha').value);root.style.setProperty('--gradient-end',el('vpEnd').value);root.style.setProperty('--gradient-angle',el('vpAngle').value+'deg');root.style.setProperty('--motion-ms',el('vpReduce').checked?'0ms':el('vpMotion').value+'ms');}
 function save(){apply();try{const p={};ids.forEach(id=>p[id]=id==='vpReduce'?el(id).checked:el(id).value);localStorage.setItem(key,JSON.stringify(p));status('Guardado automáticamente',false);}catch(e){status('No se pudo guardar en este navegador',true);}}
 function restore(p){ids.forEach(id=>{const v=p[id]??defaults[id];if(id==='vpReduce')el(id).checked=!!v;else el(id).value=v;});apply();}
 try{restore(JSON.parse(localStorage.getItem(key)||'{}'));status('Preferencias locales cargadas',false);}catch(e){restore(defaults);status('No se pudieron cargar las preferencias',true);}
 ids.forEach(id=>el(id).addEventListener('input',save));el('vpReset').addEventListener('click',()=>{restore(defaults);save();});
 // Reflect successful writes by the existing settings handler as well.
 document.getElementById('tab-settings').addEventListener('change',e=>{if(e.target.closest('#visualEditor'))return;try{if(localStorage.getItem('codeinw_prefs'))status('Guardado automáticamente',false);}catch(err){status('No se pudo guardar en este navegador',true);}});
})();


/* === studio-themes === */

(function(){
'use strict';
const $=id=>document.getElementById(id), key='codeinw_studio_profiles_v1', visual='codeinw_visual_v1';
const fields=['theme','cardStyle','sidebarMode','font','icons','density','shadows','logPos','bgColor','accent','glow','radius','sidebarW','logH','avatarSize','wallpaperBlur','wallpaperOpacity','bgMode','focusGlow','tabAnim','microAnim','lowParticles'];
const vp=['vpAlpha','vpEnd','vpAngle','vpMotion','vpReduce'];
// Profiles editor belongs to a separate UI which is not installed in this tab.
// Skip it when absent so the remaining application API still initializes.
if (!['studioStatus','studioUndo','studioRedo','studioPreview','studioProfiles','studioApply','studioPalette','studioSave','studioName','studioLoad','studioDelete','studioExport','studioImport','studioFile','tab-settings','vpAlpha','vpEnd','vpAngle','vpMotion','vpReduce'].every(id=>$(id))) return;
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k)||'null')||f}catch(e){return f}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){msg('No se pudo guardar: almacenamiento no disponible.');return false}};
const msg=t=>{$('studioStatus').textContent=t};
function snapshot(){const p=read('codeinw_prefs',{}), v=read(visual,{}), out={prefs:{},visual:{}};fields.forEach(k=>{if(k in p)out.prefs[k]=p[k]});vp.forEach(k=>{if(k in v)out.visual[k]=v[k]});return out}
function clean(o){if(!o||typeof o!=='object'||!o.prefs||!o.visual)throw Error('Formato inválido');const out={prefs:{},visual:{}};fields.forEach(k=>{const v=o.prefs[k];if(typeof v==='boolean'||typeof v==='string'&&v.length<100)out.prefs[k]=v});vp.forEach(k=>{const v=o.visual[k];if(typeof v==='boolean'||typeof v==='string'&&v.length<30)out.visual[k]=v});return out}
let history=[], index=-1, timer;
function record(){const s=JSON.stringify(snapshot());if(history[index]===s)return;history=history.slice(0,index+1);history.push(s);if(history.length>30)history.shift();index=history.length-1;buttons()}
function buttons(){$('studioUndo').disabled=index<=0;$('studioRedo').disabled=index>=history.length-1}
function preview(){const a=$('setAccent')?.value||'#ef4444',b=$('vpEnd').value;$('studioPreview').style.background=`linear-gradient(${$('vpAngle').value}deg,${a},${b})`}
function apply(o){const p=clean(o), old=read('codeinw_prefs',{});if(!write('codeinw_prefs',{...old,...p.prefs}))return false;if(!write(visual,{...read(visual,{}),...p.visual}))return false;loadPrefs();vp.forEach(k=>{if(k in p.visual){const e=$(k);if(k==='vpReduce')e.checked=!!p.visual[k];else e.value=p.visual[k];e.dispatchEvent(new Event('input',{bubbles:true}));}});preview();return true}
function profiles(){const p=read(key,{});return p&&typeof p==='object'&&!Array.isArray(p)?p:{}}
function refresh(){const el=$('studioProfiles'),prev=el.value;el.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Seleccionar perfil';el.append(blank);Object.keys(profiles()).forEach(n=>{const o=document.createElement('option');o.value=n;o.textContent=n;el.append(o)});el.value=prev;}
const palettes={oled:['#000000','#ef4444','#17171e'],violet:['#080510','#a78bfa','#281746'],ice:['#030a10','#38bdf8','#12344a'],emerald:['#020b08','#34d399','#123c30'],crimson:['#0d0305','#f43f5e','#400e1a']};
$('studioApply').onclick=()=>{const a=palettes[$('studioPalette').value];if(!a)return;const o=snapshot();Object.assign(o.prefs,{bgColor:a[0],accent:a[1]});o.visual.vpEnd=a[2];if(apply(o)){record();msg('Paleta aplicada')}};
$('studioSave').onclick=()=>{const n=$('studioName').value.trim();if(!n){msg('Escribe un nombre para el perfil.');return}const p=profiles();Object.defineProperty(p,n,{value:snapshot(),enumerable:true,configurable:true,writable:true});if(write(key,p)){refresh();$('studioProfiles').value=n;msg('Perfil guardado.')}};
$('studioLoad').onclick=()=>{const n=$('studioProfiles').value,p=profiles();if(n&&Object.hasOwn(p,n)&&apply(p[n])){record();msg('Perfil cargado.')}};
$('studioDelete').onclick=()=>{const n=$('studioProfiles').value,p=profiles();if(!n)return;delete p[n];if(write(key,p)){refresh();msg('Perfil eliminado.')}};
$('studioUndo').onclick=()=>{if(index>0&&apply(JSON.parse(history[index-1]))){index--;buttons();msg('Cambio deshecho.')}};
$('studioRedo').onclick=()=>{if(index<history.length-1&&apply(JSON.parse(history[index+1]))){index++;buttons();msg('Cambio rehecho.')}};
$('studioExport').onclick=()=>{const blob=new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='codeinw-tema.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);msg('Tema exportado.');};
$('studioImport').onclick=()=>$('studioFile').click();$('studioFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>65536)throw Error();const o=clean(JSON.parse(await f.text()));if(apply(o)){record();msg('Tema importado.')}}catch(err){msg('Archivo de tema no válido.')}finally{e.target.value=''}};
$('tab-settings').addEventListener('input',e=>{if(e.target.closest('#studio'))return;preview();clearTimeout(timer);timer=setTimeout(record,350)});
$('tab-settings').addEventListener('change',e=>{if(e.target.closest('#studio'))return;clearTimeout(timer);timer=setTimeout(record,100)});
refresh();preview();record();
})();


  window.initTabOrderDrag = function() {
    const nav = document.querySelector('.sidebar') || document.querySelector('[class*="nav"]');
    if (!nav) return;
    const items = [...nav.querySelectorAll('.nav-item[data-tab]')];
    if (!items.length) return;
    // restore order
    try {
      const order = JSON.parse(localStorage.getItem('codeinw_tab_order') || '[]');
      if (Array.isArray(order) && order.length) {
        order.forEach((tab) => {
          const el = nav.querySelector('.nav-item[data-tab="'+tab+'"]');
          if (el) nav.appendChild(el);
        });
        // keep settings/logout at end if present
      }
    } catch(_){}
    items.forEach((el) => {
      el.setAttribute('draggable', 'true');
      el.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', el.getAttribute('data-tab'));
        el.classList.add('dragging');
      });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
      el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drag-over'); });
      el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        el.classList.remove('drag-over');
        const from = e.dataTransfer.getData('text/plain');
        const src = nav.querySelector('.nav-item[data-tab="'+from+'"]');
        if (src && src !== el) {
          nav.insertBefore(src, el);
          const order = [...nav.querySelectorAll('.nav-item[data-tab]')].map(n => n.getAttribute('data-tab'));
          try { localStorage.setItem('codeinw_tab_order', JSON.stringify(order)); } catch(_){}
        }
      });
    });
  };
  setTimeout(() => { try { window.initTabOrderDrag(); } catch(_){} }, 400);


/* === Layout: upbar sections + left rail === */
window.SECTION_MAP = {
  home:   { title: 'Home',   tabs: ['dashboard','analytics','tasks'] },
  voice:  { title: 'Voice',  tabs: ['patcher','voice','presence'] },
  tools:  { title: 'Tools',  tabs: ['cagapalos','hardban','servers'] },
  social: { title: 'Social', tabs: ['dms','stalker','inspector'] },
  system: { title: 'System', tabs: ['settings'] },
};
window.__currentSection = 'home';

window.applyLayoutMode = function(mode) {
  mode = mode === 'classic' ? 'classic' : 'upbar';
  document.documentElement.setAttribute('data-layout', mode);
  try { localStorage.setItem('codeinw_layout', mode); } catch(_){}
  const el = document.getElementById('setLayoutMode');
  if (el) el.value = mode;
  if (mode === 'upbar') selectSection(window.__currentSection || 'home', true);
  else {
    document.querySelectorAll('#railNav .nav-item').forEach(n => n.classList.add('is-in-section'));
  }
  savePrefs();
};

window.selectSection = function(section, keepTab) {
  try {
    if (!window.SECTION_MAP || !window.SECTION_MAP[section]) section = 'home';
    window.__currentSection = section;
    document.querySelectorAll('.upbar-item').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-section') === section);
    });
    const title = document.getElementById('railSectionTitle');
    if (title) title.textContent = window.SECTION_MAP[section].title;
    const tabs = window.SECTION_MAP[section].tabs || [];
    document.querySelectorAll('#railNav .nav-item').forEach(n => {
      const tab = n.getAttribute('data-tab');
      n.classList.toggle('is-in-section', tabs.includes(tab));
    });
    const rail = document.getElementById('leftRail');
    if (rail) rail.classList.remove('is-collapsed');
    if (!keepTab) {
      const first = tabs[0];
      if (first) {
        if (typeof loadTab === 'function') loadTab(first);
        if (typeof window.switchTab === 'function') window.switchTab(first);
      }
    }
  } catch (err) {
    console.error('selectSection', err);
  }
};

window.toggleLeftRail = function() {
  document.getElementById('leftRail')?.classList.toggle('is-collapsed');
};

// Hook switchTab to mark section
(function() {
  const prev = window.switchTab;
  window.switchTab = function(name) {
    if (typeof prev === 'function') prev(name);
    else if (typeof loadTab === 'function') loadTab(name);
    // sync section highlight when jumping via cmd palette
    for (const [sec, info] of Object.entries(window.SECTION_MAP || {})) {
      if (info.tabs.includes(name)) {
        window.__currentSection = sec;
        document.querySelectorAll('.upbar-item').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-section') === sec);
        });
        const title = document.getElementById('railSectionTitle');
        if (title) title.textContent = info.title;
        document.querySelectorAll('#railNav .nav-item').forEach(n => {
          const tab = n.getAttribute('data-tab');
          n.classList.toggle('is-in-section', info.tabs.includes(tab));
          n.classList.toggle('active', tab === name);
        });
        break;
      }
    }
  };
})();

// boot layout
(function bootLayout() {
  let mode = 'upbar';
  try { mode = localStorage.getItem('codeinw_layout') || 'upbar'; } catch(_){}
  document.documentElement.setAttribute('data-layout', mode);
  setTimeout(() => {
    if (mode === 'upbar') selectSection('home', true);
    else applyLayoutMode('classic');
  }, 50);
})();


/* music visualizer lives in nav.js only */

window.applyGlowStrength = function(v) {
  const n = Math.max(0.2, Math.min(1.8, Number(v) || 0.65));
  document.documentElement.style.setProperty('--glow-strength', String(n));
  try { localStorage.setItem('codeinw_glow', String(n)); } catch(_){}
  const el = document.getElementById('setGlowStrength');
  if (el) el.value = n;
  const lab = document.getElementById('setGlowStrengthVal');
  if (lab) lab.textContent = Math.round(n * 100) + '%';
  savePrefs();
};
try {
  const g = localStorage.getItem('codeinw_glow');
  if (g) document.documentElement.style.setProperty('--glow-strength', g);
} catch(_){}

/* toggleMusicViz / setMusicMode owned by nav.js */


window.spotifyConnectApi = async function() {
  try {
    const el = document.getElementById('spotifyApiStatus');
    if (el) el.textContent = 'Abriendo navegador…';
    const r = await pyApi('spotify_connect');
    if (el) el.textContent = (r && r.message) || '…';
    if (typeof showToast === 'function') showToast('Spotify', (r && r.message) || 'OK', r && r.ok ? 'success' : 'warn');
    // poll status until connected or error
    let n = 0;
    const iv = setInterval(async () => {
      n++;
      try {
        const st = await pyApi('spotify_status');
        if (el && st && st.status) el.textContent = st.status;
        if (st && st.status && String(st.status).indexOf('Conectado') >= 0) {
          clearInterval(iv);
          if (typeof showToast === 'function') showToast('Spotify', 'Conectado', 'success');
        }
        if (st && st.status && String(st.status).indexOf('Error') >= 0) clearInterval(iv);
      } catch (_) {}
      if (n > 90) clearInterval(iv);
    }, 2000);
  } catch (e) {
    if (typeof showToast === 'function') showToast('Spotify', String(e.message || e), 'warn');
  }
};
window.spotifyDisconnectApi = async function() {
  try {
    const r = await pyApi('spotify_disconnect');
    const el = document.getElementById('spotifyApiStatus');
    if (el) el.textContent = 'Desconectado';
    if (typeof showToast === 'function') showToast('Spotify', (r && r.message) || 'Desconectado', 'success');
  } catch (e) {}
};
setInterval(async () => {
  try {
    const r = await pyApi('spotify_status');
    const el = document.getElementById('spotifyApiStatus');
    if (el && r && r.status) el.textContent = r.status;
  } catch (_) {}
}, 2500);


/* Ambient layer retained for compatibility, but always disabled by default. */
function ambientStore(key, value) {
  try { localStorage.setItem(key, String(value)); } catch (_) {}
}
function loadAmbientSettings() {
  document.documentElement.classList.add('ambient-disabled');
  ambientStore('codeinw_ambient_enabled', '0');
  ambientStore('codeinw_ambient_v2_initialized', '1');
}
window.loadAmbientSettings = loadAmbientSettings;

/* Keep the interface on the Premium motion profile; legacy custom values are ignored. */
(function applyPremiumMotionDefaults() {
  const root = document.documentElement;
  root.style.setProperty('--cw-motion-intensity', '0.85');
  root.style.setProperty('--cw-motion-speed', '1');
  root.style.setProperty('--motion-fast', '130ms');
  root.style.setProperty('--motion-normal', '210ms');
  root.style.setProperty('--motion-page', '260ms');
  root.style.setProperty('--cw-motion-shift', '4.25px');
  root.style.setProperty('--cw-motion-start-opacity', '0.4475');
  root.style.setProperty('--cw-motion-popover-shift', '4.25px');
  root.style.setProperty('--cw-motion-popover-scale', '0.9915');
  root.classList.remove('cw-motion-pages-off', 'cw-motion-popups-off', 'cw-motion-interactions-off', 'cw-motion-caret-off');
  try { localStorage.removeItem('codeinw_motion_settings_v1'); } catch (_) {}
})();
setTimeout(loadAmbientSettings, 200);


/* Sidebar active indicator — visual only; navigation remains owned by nav.js. */
(function sidebarSelectionIndicator() {
  function init() {
    const nav = document.getElementById('railNav');
    if (!nav || nav.querySelector('.rail-selection-indicator')) return;
    const indicator = document.createElement('div');
    indicator.className = 'rail-selection-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    nav.appendChild(indicator);
    let previous = null, previousGroup = null, frame = 0;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    function update() {
      frame = 0;
      if (!nav.contains(indicator)) nav.appendChild(indicator);
      const active = nav.querySelector('.nav-item.active');
      const rect = active && active.getBoundingClientRect();
      if (!active || !rect || !rect.width || !rect.height) {
        indicator.classList.remove('is-visible', 'is-moving');
        previous = previousGroup = null;
        return;
      }
      const parent = nav.getBoundingClientRect();
      const group = active.closest('.rail-nav-group') || nav;
      const section = window.__currentSection || 'home';
      const sameGroup = previous && previousGroup === section;
      const animate = sameGroup && previous !== active && !reduce.matches &&
        !document.documentElement.classList.contains('micro-anim-off') &&
        !document.documentElement.classList.contains('cw-motion-interactions-off');
      indicator.classList.toggle('is-moving', !!animate);
      indicator.style.width = rect.width + 'px';
      indicator.style.height = rect.height + 'px';
      indicator.style.transform = 'translate3d(' + (rect.left - parent.left + nav.scrollLeft - nav.clientLeft) + 'px,' + (rect.top - parent.top + nav.scrollTop - nav.clientTop) + 'px,0)';
      indicator.classList.add('is-visible');
      nav.classList.add('has-selection-indicator');
      previous = active;
      previousGroup = section;
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(update); }
    // Observe only navigation changes, never our own style/class updates.
    const observer = new MutationObserver(records => {
      if (records.some(r => r.type === 'childList' ||
          (r.target instanceof Element && r.target.matches('.nav-item, .rail-nav-group')))) schedule();
    });
    observer.observe(nav, {subtree:true, childList:true, attributes:true, attributeFilter:['class']});
    if (typeof ResizeObserver !== 'undefined') {
      const resize = new ResizeObserver(schedule);
      resize.observe(nav);
      nav.querySelectorAll('.nav-item').forEach(item => resize.observe(item));
    }
    // Group entrance can briefly translate the rows; remeasure at its end.
    nav.addEventListener('animationend', schedule);
    window.addEventListener('resize', schedule);
    if (reduce.addEventListener) reduce.addEventListener('change', schedule);
    schedule();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
