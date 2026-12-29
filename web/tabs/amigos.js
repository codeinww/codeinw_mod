const FRIENDS_PAGE_SIZE = 40;
let friendsOffset = 0;
let friendsBusy = false;

function escapeFriendText(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);
}

function renderFriendRows(items) {
  const box = document.getElementById('amgList');
  if (!box) return;
  box.replaceChildren();
  items.forEach(friend => {
    const row = document.createElement('div');
    row.className = 'token-card remote-list-card';

    const avatarWrap = document.createElement('span');
    avatarWrap.className = 'remote-list-avatar';
    const fallback = document.createElement('span');
    fallback.className = 'remote-list-avatar-fallback';
    fallback.textContent = String(friend.name || 'A').trim().charAt(0).toUpperCase() || 'A';
    avatarWrap.appendChild(fallback);
    if (friend.avatar) {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = friend.avatar;
      img.onload = () => { fallback.style.display = 'none'; };
      img.onerror = () => { img.remove(); fallback.style.display = 'grid'; };
      avatarWrap.appendChild(img);
    }

    const name = document.createElement('span');
    name.className = 'token-card-name';
    name.textContent = friend.name || 'Amigo';

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn sm danger';
    remove.textContent = 'Quitar';
    remove.addEventListener('click', () => removeOneFriend(friend.id));

    row.append(avatarWrap, name, remove);
    box.appendChild(row);
  });
}

function updateFriendsPager(total, itemCount, hasMore) {
  const count = document.getElementById('amgCount');
  const page = document.getElementById('amgPage');
  const prev = document.getElementById('amgPrev');
  const next = document.getElementById('amgNext');
  if (count) count.textContent = total ? '(' + total.toLocaleString() + ')' : '';
  const first = total && itemCount ? friendsOffset + 1 : 0;
  const last = Math.min(total, friendsOffset + itemCount);
  if (page) page.textContent = total ? first + '–' + last + ' de ' + total : 'Sin amigos';
  if (prev) prev.disabled = friendsBusy || friendsOffset <= 0;
  if (next) next.disabled = friendsBusy || !hasMore;
}

async function refreshFriends(nextOffset) {
  if (friendsBusy) return;
  if (Number.isFinite(Number(nextOffset))) friendsOffset = Math.max(0, Math.floor(Number(nextOffset) / FRIENDS_PAGE_SIZE) * FRIENDS_PAGE_SIZE);
  const box = document.getElementById('amgList');
  if (!box) return;
  friendsBusy = true;
  box.innerHTML = '<div class="remote-list-loading"><span class="loading-dot"></span> Cargando amigos…</div>';
  updateFriendsPager(0, 0, false);
  try {
    const result = await pyApi('list_friends', friendsOffset, FRIENDS_PAGE_SIZE) || {};
    if (result.ok === false) throw new Error(result.message || 'No se pudo cargar la lista');
    const items = Array.isArray(result.items) ? result.items : [];
    const total = Number(result.total ?? result.count ?? items.length) || 0;
    if (!items.length && friendsOffset > 0 && friendsOffset >= total) {
      friendsOffset = Math.max(0, Math.floor(Math.max(0, total - 1) / FRIENDS_PAGE_SIZE) * FRIENDS_PAGE_SIZE);
      friendsBusy = false;
      return refreshFriends(friendsOffset);
    }
    renderFriendRows(items);
    updateFriendsPager(total, items.length, result.has_more === true);
  } catch (error) {
    box.innerHTML = '<div class="remote-list-error">' + escapeFriendText(error.message || error) + '</div>';
    updateFriendsPager(0, 0, false);
  } finally {
    friendsBusy = false;
    const total = Number(document.getElementById('amgCount')?.textContent.replace(/\D/g, '') || 0);
    const page = document.getElementById('amgPage');
    const prev = document.getElementById('amgPrev');
    const next = document.getElementById('amgNext');
    if (prev) prev.disabled = friendsOffset <= 0;
    if (next && page && page.textContent !== 'Sin amigos') next.disabled = friendsOffset + FRIENDS_PAGE_SIZE >= total;
  }
}

function prevFriendsPage() { return refreshFriends(Math.max(0, friendsOffset - FRIENDS_PAGE_SIZE)); }
function nextFriendsPage() { return refreshFriends(friendsOffset + FRIENDS_PAGE_SIZE); }

async function removeOneFriend(id) {
  const status = document.getElementById('amgStatus');
  if (status) status.textContent = 'Eliminando…';
  try {
    const result = await pyApi('remove_one_friend', String(id));
    if (status) status.textContent = typeof result === 'string' ? result : (result.message || 'Listo');
    await refreshFriends(friendsOffset);
  } catch (error) {
    if (status) status.textContent = 'Error: ' + (error.message || error);
  }
}

async function removeAllFriends() {
  const confirm = typeof openConfirm === 'function'
    ? await openConfirm('Eliminar amigos', 'Se eliminarán todos los amigos de la cuenta.')
    : true;
  if (!confirm) return;
  const status = document.getElementById('amgStatus');
  const delay = (document.getElementById('amgDelay') || {}).value || '800';
  if (status) status.textContent = 'Eliminando amigos…';
  try {
    const result = await runCmd('remove_friends', String(delay));
    if (status) status.textContent = result || 'Proceso terminado';
    await refreshFriends(0);
  } catch (error) {
    if (status) status.textContent = 'Error: ' + (error.message || error);
  }
}

window.refreshFriends = refreshFriends;
window.prevFriendsPage = prevFriendsPage;
window.nextFriendsPage = nextFriendsPage;
window.removeOneFriend = removeOneFriend;
window.removeAllFriends = removeAllFriends;
refreshFriends(0);
