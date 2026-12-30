const NITRO_LEVELS = [
  {days:30,name:"Bronce",image:"https://ik.imagekit.io/xys3wb0qo/badges/bronze.png"},{days:90,name:"Plata",image:"https://ik.imagekit.io/xys3wb0qo/badges/silver.png"},
  {days:180,name:"Oro",image:"https://ik.imagekit.io/xys3wb0qo/badges/gold.png"},{days:365,name:"Platino",image:"https://ik.imagekit.io/xys3wb0qo/badges/platinum.png"},
  {days:730,name:"Diamante",image:"https://ik.imagekit.io/xys3wb0qo/badges/diamond.png"},{days:1095,name:"Esmeralda",image:"https://ik.imagekit.io/xys3wb0qo/badges/emerald.png"},
  {days:1825,name:"Rubí",image:"https://ik.imagekit.io/xys3wb0qo/badges/ruby.png"},{days:2190,name:"Ópalo",image:"https://ik.imagekit.io/xys3wb0qo/badges/opal.png"}
];
const BOOST_LEVELS = [
  {m:1,name:"1 mes",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost1.svg"},{m:2,name:"2 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost2.svg"},
  {m:3,name:"3 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost3.svg"},{m:6,name:"6 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost4.svg"},
  {m:9,name:"9 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost5.svg"},{m:12,name:"12 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost6.svg"},
  {m:15,name:"15 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost7.svg"},{m:18,name:"18 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost8.svg"},
  {m:24,name:"24 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost9.svg"}
];
function daysSince(iso){if(!iso)return 0;const t=new Date(iso).getTime();return !t||isNaN(t)?0:Math.max(0,Math.floor((Date.now()-t)/86400000));}
function monthsSince(iso){return daysSince(iso)/30.44;}
function fmtDate(iso){if(!iso)return "—";const d=new Date(iso);return isNaN(d)?"—":d.toLocaleDateString();}
function progressCardMarkup(kind,current,next,pct,meta,remaining){
 const currentImg=current?'<img class="milestone-current" src="'+current.image+'" alt="'+current.name+'" title="'+current.name+'" onerror="this.style.visibility=\'hidden\'">':'<div class="milestone-empty" aria-hidden="true"></div>';
 const nextImg=next?'<img class="milestone-next" src="'+next.image+'" alt="'+next.name+'" title="Siguiente: '+next.name+'" onerror="this.style.visibility=\'hidden\'">':'<div class="milestone-next-empty">MAX</div>';
 return '<section class="card milestone-card"><div class="milestone-heading"><h3>'+kind+' · '+(current?current.name:'En progreso')+'</h3><span>'+meta+'</span></div><div class="milestone-track-row">'+currentImg+'<div class="milestone-track-wrap"><div class="milestone-track"><div class="milestone-track-fill" style="width:'+pct.toFixed(1)+'%"></div></div><div class="milestone-remaining">'+(next?remaining:'Nivel máximo alcanzado')+'</div></div>'+nextImg+'</div></section>';
}
function renderNitro(since){
 const total=daysSince(since);let cur=-1;for(let i=0;i<NITRO_LEVELS.length;i++)if(total>=NITRO_LEVELS[i].days)cur=i;
 const current=cur>=0?NITRO_LEVELS[cur]:null,next=NITRO_LEVELS[cur+1]||null,prev=current?current.days:0;
 const pct=next?Math.max(0,Math.min(100,((total-prev)/(next.days-prev))*100)):100;
 return progressCardMarkup("Nitro",current,next,pct,"Desde "+fmtDate(since)+" · "+total+" días",next?Math.max(0,next.days-total)+" días para "+next.name:"");
}
function renderBoost(since){
 const months=monthsSince(since),days=daysSince(since);let cur=-1;for(let i=0;i<BOOST_LEVELS.length;i++)if(months>=BOOST_LEVELS[i].m)cur=i;
 const current=cur>=0?BOOST_LEVELS[cur]:null,next=BOOST_LEVELS[cur+1]||null,prev=current?current.m:0;
 const pct=next?Math.max(0,Math.min(100,((months-prev)/(next.m-prev))*100)):100,left=next?Math.max(0,Math.ceil((next.m-months)*30.44)):0;
 return progressCardMarkup("Boost",current,next,pct,"Desde "+fmtDate(since)+" · "+Math.floor(months)+" meses ("+days+" días)",next?left+" días para "+next.name:"");
}

async function loadRichProfile() {
  const card = document.getElementById('pfCard');
  const extra = document.getElementById('pfExtra');
  const uid = ((document.getElementById('pfUid') || {}).value || '').trim();
  if (!uid || !card) return;
  card.innerHTML = '<div style="color:#666;font-size:12.5px;padding:16px">Cargando…</div>';
  if (extra) extra.innerHTML = '';
  let p = {};
  try { p = await pyApi('rich_profile', uid) || {}; } catch (e) { p = { ok: false, message: String(e) }; }
  if (!p.ok) { card.innerHTML = '<div style="color:#666;font-size:12.5px;padding:16px">' + (p.message || 'No encontrado') + '</div>'; return; }
  const banner = p.banner
    ? '<div style="height:88px;background:url(' + p.banner + ') center/cover no-repeat"></div>'
    : '<div style="height:56px;background:' + (p.accent || '#0c0c0c') + '"></div>';
  const av = p.avatar
    ? '<img src="' + p.avatar + '" style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:3px solid #000;margin-top:-36px">'
    : '';
  const created = p.created ? new Date(Number(p.created) * 1000).toLocaleDateString() : '—';
  card.innerHTML = banner +
    '<div style="padding:0 16px 16px">' + av +
    '<div style="margin-top:8px"><div style="font-weight:700;font-size:15px">' + (p.name || '') + '</div>' +
    '<div style="color:#999;font-size:12px">@' + (p.username || '') + '</div></div>' +
    '<div style="margin-top:12px;font-size:12.5px;color:#ccc;line-height:1.7">' +
    'ID ' + (p.id || '') + '<br>Nitro ' + (p.nitro || 'None') + '<br>Badges ' + (p.badges || '—') +
    '<br>Creada ' + created + '</div></div>';
  let html = '';
  if (p.premium_since) html += renderNitro(p.premium_since, p.nitro_type);
  else html += '<div class="card" style="color:#666;font-size:12.5px">Sin Nitro</div>';
  if (p.boost_since) html += renderBoost(p.boost_since);
  else html += '<div class="card" style="color:#666;font-size:12.5px">Sin Boost</div>';
  if (extra) extra.innerHTML = html;
}
window.loadRichProfile = loadRichProfile;
