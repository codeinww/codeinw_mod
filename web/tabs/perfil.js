const NITRO_LEVELS = [
  {days:30,name:"Bronce",image:"https://ik.imagekit.io/xys3wb0qo/badges/bronze.png"},
  {days:90,name:"Plata",image:"https://ik.imagekit.io/xys3wb0qo/badges/silver.png"},
  {days:180,name:"Oro",image:"https://ik.imagekit.io/xys3wb0qo/badges/gold.png"},
  {days:365,name:"Platino",image:"https://ik.imagekit.io/xys3wb0qo/badges/platinum.png"},
  {days:730,name:"Diamante",image:"https://ik.imagekit.io/xys3wb0qo/badges/diamond.png"},
  {days:1095,name:"Esmeralda",image:"https://ik.imagekit.io/xys3wb0qo/badges/emerald.png"},
  {days:1825,name:"Rubí",image:"https://ik.imagekit.io/xys3wb0qo/badges/ruby.png"},
  {days:2190,name:"Ópalo",image:"https://ik.imagekit.io/xys3wb0qo/badges/opal.png"}
];

const BOOST_LEVELS = [
  {m:1,name:"1 mes",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost1.svg"},
  {m:2,name:"2 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost2.svg"},
  {m:3,name:"3 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost3.svg"},
  {m:6,name:"6 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost4.svg"},
  {m:9,name:"9 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost5.svg"},
  {m:12,name:"12 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost6.svg"},
  {m:15,name:"15 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost7.svg"},
  {m:18,name:"18 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost8.svg"},
  {m:24,name:"24 meses",image:"https://ik.imagekit.io/xys3wb0qo/boosts/discordboost9.svg"}
];

function pfEscape(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
}
function pfSafeImage(value) {
  const url=String(value||"");
  return /^https:\/\//i.test(url) ? url : "";
}
function pfDate(value) {
  const d=new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
function pfFormatDateTime(value) {
  const d=value instanceof Date?value:pfDate(value);
  if(!d)return "—";
  return d.toLocaleString("es-MX",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
}
function pfFormatDate(value) {
  const d=value instanceof Date?value:pfDate(value);
  return d ? d.toLocaleDateString("es-MX") : "—";
}
function pfAddCalendarMonths(start, months) {
  const y=start.getUTCFullYear();
  const m=start.getUTCMonth()+months;
  const targetYear=y+Math.floor(m/12);
  const targetMonth=((m%12)+12)%12;
  const day=start.getUTCDate();
  const lastDay=new Date(Date.UTC(targetYear,targetMonth+1,0)).getUTCDate();
  return new Date(Date.UTC(targetYear,targetMonth,Math.min(day,lastDay),
    start.getUTCHours(),start.getUTCMinutes(),start.getUTCSeconds(),start.getUTCMilliseconds()));
}
function pfClampPercent(value) {
  return Math.max(0,Math.min(100,Number.isFinite(value)?value:0));
}

function getNitroProgress(since) {
  const start=pfDate(since);
  if(!start)return null;
  const now=new Date();
  const totalDays=Math.max(0,Math.floor((now.getTime()-start.getTime())/86400000));
  let currentIndex=-1;
  for(let i=0;i<NITRO_LEVELS.length;i++){
    if(totalDays>=NITRO_LEVELS[i].days)currentIndex=i;
    else break;
  }
  const current=currentIndex>=0?NITRO_LEVELS[currentIndex]:null;
  const next=NITRO_LEVELS[currentIndex+1]||null;
  const previousDays=current?current.days:0;
  const previousAt=new Date(start.getTime()+previousDays*86400000);
  const nextAt=next?new Date(start.getTime()+next.days*86400000):null;
  const progress=next&&nextAt.getTime()>previousAt.getTime()
    ?pfClampPercent((now.getTime()-previousAt.getTime())/(nextAt.getTime()-previousAt.getTime())*100):100;
  return {
    total:totalDays,current,next,currentIndex,progress,
    daysRemaining:next?Math.max(0,Math.ceil((nextAt.getTime()-now.getTime())/86400000)):0,
    nextAt
  };
}

function getBoostProgress(since) {
  const start=pfDate(since);
  if(!start)return null;
  const now=new Date();
  let completedMonths=0;
  for(let month=1;month<=24;month++){
    if(pfAddCalendarMonths(start,month).getTime()<=now.getTime())completedMonths=month;
    else break;
  }
  let currentIndex=-1;
  for(let i=0;i<BOOST_LEVELS.length;i++){
    if(completedMonths>=BOOST_LEVELS[i].m)currentIndex=i;
    else break;
  }
  const current=currentIndex>=0?BOOST_LEVELS[currentIndex]:null;
  const next=BOOST_LEVELS[currentIndex+1]||null;
  const previousAt=current?pfAddCalendarMonths(start,current.m):start;
  const nextAt=next?pfAddCalendarMonths(start,next.m):null;
  const progress=next&&nextAt.getTime()>previousAt.getTime()
    ?pfClampPercent((now.getTime()-previousAt.getTime())/(nextAt.getTime()-previousAt.getTime())*100):100;
  return {
    completedMonths,current,next,currentIndex,progress,
    daysRemaining:next?Math.max(0,Math.ceil((nextAt.getTime()-now.getTime())/86400000)):0,
    nextAt
  };
}

function milestoneLevelsMarkup(levels,currentIndex,unlockedPredicate,kind) {
  return '<div class="milestone-levels-panel">'+
    '<div class="milestone-levels-title">Todos los niveles</div>'+
    '<div class="milestone-levels '+(kind==="nitro"?"milestone-levels-nitro":"milestone-levels-boost")+'">'+
    levels.map((level,index)=>{
      const unlocked=!!unlockedPredicate(level,index);
      const current=index===currentIndex;
      const label=kind==="nitro"
        ?level.name+" — "+level.days+" días"+(unlocked?" ✓":"")
        :(level.m===1?"1 mes":level.m+" meses")+(unlocked?" ✓":"");
      return '<div class="milestone-level-item'+(unlocked?" is-unlocked":" is-locked")+(current?" is-current":"")+'" title="'+pfEscape(label)+'" aria-label="'+pfEscape(label)+'">'+
        '<img src="'+pfEscape(level.image)+'" alt="'+pfEscape(level.name)+'" loading="lazy" decoding="async" onerror="this.hidden=true">'+
        '<span class="milestone-level-indicator"></span></div>';
    }).join('')+
    '</div></div>';
}

function progressCardMarkup(config) {
  const {kind,current,next,progress,meta,remaining,nextDate,levels,currentIndex,unlockedPredicate}=config;
  const currentMarkup=current
    ?'<div class="milestone-endpoint milestone-endpoint-current"><img class="milestone-current" src="'+pfEscape(current.image)+'" alt="'+pfEscape(current.name)+'"><span class="milestone-endpoint-name">'+pfEscape(current.name)+'</span><span class="milestone-endpoint-caption">Actual</span></div>'
    :'<div class="milestone-endpoint milestone-endpoint-current"><div class="milestone-current milestone-placeholder"></div><span class="milestone-endpoint-name">Em progresso</span><span class="milestone-endpoint-caption">Actual</span></div>';
  const nextMarkup=next
    ?'<div class="milestone-endpoint milestone-endpoint-next"><img class="milestone-next" src="'+pfEscape(next.image)+'" alt="'+pfEscape(next.name)+'"><span class="milestone-endpoint-name">'+pfEscape(next.name)+'</span><span class="milestone-endpoint-caption">Próximo</span></div>'
    :'<div class="milestone-endpoint milestone-endpoint-next"><div class="milestone-next milestone-next-max">MAX</div><span class="milestone-endpoint-name">Completo</span><span class="milestone-endpoint-caption">Máximo</span></div>';
  const remainingMarkup=next?pfEscape(remaining):"Nivel máximo alcanzado";
  const nextDateMarkup=next&&nextDate
    ?'<div class="milestone-next-date">Próximo nivel el '+pfEscape(pfFormatDateTime(nextDate))+' ('+pfEscape(config.nextMilestoneLabel)+')</div>'
    :'';
  const levelsMarkup=milestoneLevelsMarkup(levels,currentIndex,unlockedPredicate,kind);
  return '<section class="card milestone-card milestone-card-'+kind+'">'+
    '<div class="milestone-heading"><div class="milestone-heading-copy"><h3>Progreso '+(kind==="nitro"?"Nitro":"Server Boost")+'</h3><p>'+pfEscape(meta)+'</p></div><span class="milestone-heading-total">'+pfEscape(config.totalLabel)+'</span></div>'+
    '<div class="milestone-track-row">'+currentMarkup+
      '<div class="milestone-track-wrap"><div class="milestone-track"><div class="milestone-track-fill" style="width:'+pfClampPercent(progress).toFixed(2)+'%"></div></div><div class="milestone-remaining">'+remainingMarkup+'</div></div>'+
      nextMarkup+
    '</div>'+nextDateMarkup+levelsMarkup+'</section>';
}

function renderNitro(since) {
  const data=getNitroProgress(since);
  if(!data)return '<div class="card profile-empty-state">No se pudo calcular el progreso de Nitro.</div>';
  const totalLabel=data.total+" días de Nitro";
  return progressCardMarkup({
    kind:"nitro",current:data.current,next:data.next,progress:data.progress,
    meta:"Desde "+pfFormatDate(since),totalLabel,
    remaining:data.daysRemaining+" días restantes",nextDate:data.nextAt,
    nextMilestoneLabel:data.next?data.next.days+" días de Nitro":"",
    levels:NITRO_LEVELS,currentIndex:data.currentIndex,
    unlockedPredicate:level=>data.total>=level.days
  });
}

function renderBoost(since) {
  const data=getBoostProgress(since);
  if(!data)return '<div class="card profile-empty-state">No se pudo calcular el progreso de Boost.</div>';
  const totalLabel=data.completedMonths+" meses de Boost";
  return progressCardMarkup({
    kind:"boost",current:data.current,next:data.next,progress:data.progress,
    meta:"Desde "+pfFormatDate(since),totalLabel,
    remaining:data.daysRemaining+" días restantes",nextDate:data.nextAt,
    nextMilestoneLabel:data.next?(data.next.m===1?"1 mes de Boost":data.next.m+" meses de Boost"):"",
    levels:BOOST_LEVELS,currentIndex:data.currentIndex,
    unlockedPredicate:level=>data.completedMonths>=level.m
  });
}

function renderProfileBadges(profile) {
  const badges = typeof window.getAccountBadgeItems === "function"
    ? window.getAccountBadgeItems(profile)
    : (Array.isArray(profile && profile.badge_icons) ? profile.badge_icons : []);
  if(!badges.length)return "";
  return '<div class="pf-header-badges" aria-label="Insignias del perfil">'+badges.map(b=>{
    const url=pfSafeImage(b&&b.url);
    if(!url)return "";
    const name=pfEscape(b.name||b.tooltip||"Insignia");
    const tip=pfEscape(b.tooltip||b.name||"Insignia");
    return '<img class="pf-header-badge" src="'+pfEscape(url)+'" alt="'+name+'" title="'+tip+'" loading="lazy" decoding="async" onerror="this.hidden=true">';
  }).join("")+'</div>';
}

async function pfCallApi(method, ...args) {
  let api = window.pywebview && window.pywebview.api;
  if (!api) {
    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        error ? reject(error) : resolve();
      };
      const timer = setTimeout(() => finish(new Error("La conexión con la aplicación aún no está disponible.")), 10000);
      window.addEventListener("pywebviewready", () => finish(), { once: true });
    });
    api = window.pywebview && window.pywebview.api;
  }
  if (!api || typeof api[method] !== "function") {
    throw new Error("La función de perfil no está disponible en esta versión de codeinw.");
  }
  return await api[method](...args);
}

async function loadRichProfile() {
  const card=document.getElementById("pfCard");
  const extra=document.getElementById("pfExtra");
  const input=document.getElementById("pfUid");
  const uid=String(input&&input.value||"").trim();
  if(!uid||!card)return;
  if(!/^\d{15,22}$/.test(uid)){
    card.innerHTML='<div class="profile-load-state">Introduce un ID de Discord válido.</div>';
    if(extra)extra.innerHTML="";
    return;
  }
  card.innerHTML='<div class="profile-load-state">Cargando perfil…</div>';
  if(extra)extra.innerHTML="";
  let p={};
  try{p=await pfCallApi("rich_profile",uid)||{};}
  catch(e){p={ok:false,message:String(e)};}
  if(!p.ok){
    card.innerHTML='<div class="profile-load-state">'+pfEscape(p.message||"No se pudo cargar el perfil.")+'</div>';
    return;
  }

  const avatar=pfSafeImage(p.avatar);
  const banner=pfSafeImage(p.banner);
  const accent=/^#[0-9a-f]{6}$/i.test(String(p.accent||""))?p.accent:"#090909";
  const badgeMarkup=renderProfileBadges(p);
  const created=p.created?pfFormatDate(new Date(Number(p.created)*1000)):"—";
  const avatarMarkup=avatar
    ?'<img class="pf-avatar" src="'+pfEscape(avatar)+'" alt="" loading="lazy" decoding="async">'
    :'<div class="pf-avatar pf-avatar-fallback">'+pfEscape(String(p.name||"?").charAt(0).toUpperCase())+'</div>';
  const bannerStyle=banner
    ?'background-image:linear-gradient(180deg,rgba(0,0,0,.08),rgba(0,0,0,.28)),url(&quot;'+pfEscape(banner)+'&quot;);'
    :'background:'+accent+';';
  card.innerHTML=
    '<div class="pf-banner" style="'+bannerStyle+'">'+badgeMarkup+'</div>'+
    '<div class="pf-card-content"><div class="pf-identity">'+avatarMarkup+
      '<div class="pf-identity-copy"><div class="pf-display-name">'+pfEscape(p.name||p.username||"Usuario")+'</div>'+
      '<div class="pf-username">@'+pfEscape(p.username||"unknown")+'</div></div></div>'+
      '<div class="pf-detail-grid"><div><span>ID</span><strong>'+pfEscape(p.id||uid)+'</strong></div>'+
      '<div><span>Nitro</span><strong>'+pfEscape(p.nitro||"None")+'</strong></div>'+
      '<div><span>Creada</span><strong>'+pfEscape(created)+'</strong></div></div></div>';

  let html="";
  html+=p.premium_since?renderNitro(p.premium_since):'<section class="card profile-empty-state"><span class="profile-empty-title">Nitro</span><span>Esta cuenta no tiene una fecha de inicio de Nitro disponible.</span></section>';
  html+=p.boost_since?renderBoost(p.boost_since):'<section class="card profile-empty-state"><span class="profile-empty-title">Server Boost</span><span>Esta cuenta no tiene una fecha de inicio de Boost disponible.</span></section>';
  if(extra)extra.innerHTML=html;
}
window.loadRichProfile=loadRichProfile;
