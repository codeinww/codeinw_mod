const OPEN_DMS_PAGE_SIZE = 40;
let openDmsOffset = 0;
let openDmsBusy = false;

function escapeDmText(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);
}

function renderOpenDmRows(items) {
  const box = document.getElementById('cdmList');
  if (!box) return;
  box.replaceChildren();
  items.forEach(dm => {
    const row = document.createElement('div');
    row.className = 'token-card remote-list-card';

    const avatarWrap = document.createElement('span');
    avatarWrap.className = 'remote-list-avatar';
    const fallback = document.createElement('span');
    fallback.className = 'remote-list-avatar-fallback';
    fallback.textContent = String(dm.name || 'D').trim().charAt(0).toUpperCase() || 'D';
    avatarWrap.appendChild(fallback);
    if (dm.avatar) {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = dm.avatar;
      img.onload = () => { fallback.style.display = 'none'; };
      img.onerror = () => { img.remove(); fallback.style.display = 'grid'; };
      avatarWrap.appendChild(img);
    }

    const name = document.createElement('span');
    name.className = 'token-card-name';
    name.textContent = dm.name || 'DM';

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn sm';
    close.textContent = 'Cerrar';
    close.addEventListener('click', () => closeOneDm(dm.id));

    row.append(avatarWrap, name, close);
    box.appendChild(row);
  });
}

function updateOpenDmPager(total, itemCount, hasMore) {
  const count = document.getElementById('cdmCount');
  const page = document.getElementById('cdmPage');
  const prev = document.getElementById('cdmPrev');
  const next = document.getElementById('cdmNext');
  if (count) count.textContent = total ? '(' + total.toLocaleString() + ')' : '';
  const first = total && itemCount ? openDmsOffset + 1 : 0;
  const last = Math.min(total, openDmsOffset + itemCount);
  if (page) page.textContent = total ? first + '–' + last + ' de ' + total : 'Sin DMs abiertas';
  if (prev) prev.disabled = openDmsBusy || openDmsOffset <= 0;
  if (next) next.disabled = openDmsBusy || !hasMore;
}

async function refreshOpenDms(nextOffset) {
  if (openDmsBusy) return;
  if (Number.isFinite(Number(nextOffset))) openDmsOffset = Math.max(0, Math.floor(Number(nextOffset) / OPEN_DMS_PAGE_SIZE) * OPEN_DMS_PAGE_SIZE);
  const box = document.getElementById('cdmList');
  if (!box) return;
  openDmsBusy = true;
  box.innerHTML = '<div class="remote-list-loading"><span class="loading-dot"></span> Cargando conversaciones…</div>';
  updateOpenDmPager(0, 0, false);
  try {
    const result = await pyApi('list_open_dms', openDmsOffset, OPEN_DMS_PAGE_SIZE) || {};
    if (result.ok === false) throw new Error(result.message || 'No se pudieron cargar las conversaciones');
    const items = Array.isArray(result.items) ? result.items : [];
    const total = Number(result.total ?? result.count ?? items.length) || 0;
    if (!items.length && openDmsOffset > 0 && openDmsOffset >= total) {
      openDmsOffset = Math.max(0, Math.floor(Math.max(0, total - 1) / OPEN_DMS_PAGE_SIZE) * OPEN_DMS_PAGE_SIZE);
      openDmsBusy = false;
      return refreshOpenDms(openDmsOffset);
    }
    renderOpenDmRows(items);
    updateOpenDmPager(total, items.length, result.has_more === true);
  } catch (error) {
    box.innerHTML = '<div class="remote-list-error">' + escapeDmText(error.message || error) + '</div>';
    updateOpenDmPager(0, 0, false);
  } finally {
    openDmsBusy = false;
    const total = Number(document.getElementById('cdmCount')?.textContent.replace(/\D/g, '') || 0);
    const page = document.getElementById('cdmPage');
    const prev = document.getElementById('cdmPrev');
    const next = document.getElementById('cdmNext');
    if (prev) prev.disabled = openDmsOffset <= 0;
    if (next && page && page.textContent !== 'Sin DMs abiertas') next.disabled = openDmsOffset + OPEN_DMS_PAGE_SIZE >= total;
  }
}

function prevOpenDmsPage() { return refreshOpenDms(Math.max(0, openDmsOffset - OPEN_DMS_PAGE_SIZE)); }
function nextOpenDmsPage() { return refreshOpenDms(openDmsOffset + OPEN_DMS_PAGE_SIZE); }

async function closeOneDm(id) {
  const status = document.getElementById('cdmStatus');
  if (status) status.textContent = 'Cerrando conversación…';
  try {
    const result = await pyApi('close_one_dm', String(id));
    if (status) status.textContent = typeof result === 'string' ? result : (result.message || 'Listo');
    await refreshOpenDms(openDmsOffset);
  } catch (error) {
    if (status) status.textContent = 'Error: ' + (error.message || error);
  }
}

async function closeAllOpenDms() {
  const confirm = typeof openConfirm === 'function'
    ? await openConfirm('Cerrar DMs', 'Se cerrarán todas las conversaciones abiertas.')
    : true;
  if (!confirm) return;
  const status = document.getElementById('cdmStatus');
  const delay = (document.getElementById('cdmDelay') || {}).value || '300';
  if (status) status.textContent = 'Cerrando conversaciones…';
  try {
    const result = await pyApi('close_all_dms', String(delay));
    if (status) status.textContent = typeof result === 'string' ? result : (result.message || 'Proceso terminado');
    await refreshOpenDms(0);
  } catch (error) {
    if (status) status.textContent = 'Error: ' + (error.message || error);
  }
}

window.refreshOpenDms = refreshOpenDms;
window.prevOpenDmsPage = prevOpenDmsPage;
window.nextOpenDmsPage = nextOpenDmsPage;
window.closeOneDm = closeOneDm;
window.closeAllOpenDms = closeAllOpenDms;
refreshOpenDms(0);
