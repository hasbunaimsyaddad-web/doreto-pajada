// Menghubungkan aplikasi ke database server (/api)
(() => {
  const KEY = 'doreto_token';
  let rev = null, base = '{}', chain = Promise.resolve(), busy = false;
  const clearSession = () => [KEY, AUTH_DIST_KEY, AUTH_RES_KEY].forEach(k => localStorage.removeItem(k));
  const logout = () => { clearSession(); location.hash = '#/'; location.reload(); };
  const cover = document.body.appendChild(document.createElement('div'));
  cover.textContent = 'Menyimpan ke server…';
  cover.style.cssText = 'position:fixed;inset:0;z-index:200;display:none;place-items:center;background:rgba(15,23,42,.5);color:#fff;font-weight:700';

  async function api(method, body) {
    const r = await fetch('/api', { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + localStorage.getItem(KEY) }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || `Server tidak tersedia (${r.status}).`), { status: r.status });
    return d;
  }
  function apply(d) { rev = d.rev; state = d.state; base = JSON.stringify(state); renderRoute(); }
  async function pull() {
    const d = await api('GET');
    // Server masih kosong: distributor mengunggah data yang ada di browser ini
    if (!d.state) { if (getDistSession()) apply(await api('PUT', { rev: null, state })); }
    else if (d.rev !== rev) apply(d);
  }
  const fail = e => { if (e.status === 401) logout(); else showToast(e.message, 'error'); };

  saveState = () => {
    chain = chain.then(async () => {
      busy = true; cover.style.display = 'grid';
      try {
        let body = { rev, state };
        if (!getDistSession()) {
          const old = JSON.parse(base);
          const fresh = k => (state[k] || []).filter(x => !(old[k] || []).some(y => y.id === x.id));
          body = { members: fresh('members'), transactions: fresh('transactions'), claims: fresh('claims'), profile: getMember(getResSession().memberId) };
        }
        apply(await api('PUT', body));
      } catch (e) {
        showToast('Belum tersimpan: ' + e.message, 'error');
        if (e.status === 401) logout(); else { rev = null; await pull().catch(() => {}); }
      } finally { busy = false; cover.style.display = 'none'; }
    });
  };

  async function login(e, role, prefix) {
    e.preventDefault();
    const username = document.getElementById(prefix === 'dist' ? 'dist-username' : 'res-identifier').value.trim();
    const password = document.getElementById(prefix + '-password').value;
    try {
      const d = await api('POST', { role, username, password });
      clearSession();
      localStorage.setItem(KEY, d.token);
      localStorage.setItem(role === 'admin' ? AUTH_DIST_KEY : AUTH_RES_KEY, JSON.stringify(role === 'admin' ? { username, name: DEMO_ADMIN.name } : { memberId: d.id, name: d.name }));
      rev = null; await pull();
      navigate(role === 'admin' ? '#/distributor' : '#/reseller');
    } catch (err) {
      const box = document.getElementById(prefix + '-login-error');
      box.textContent = err.message; box.classList.remove('hidden');
    }
  }
  window.pinHTML = () => `<form onsubmit="changePin(event)" class="bg-white rounded-2xl border border-slate-200 p-5 max-w-md mx-auto space-y-3">
    <h3 class="font-bold">Ganti PIN</h3>
    ${[['oldPin', 'PIN Lama'], ['newPin', 'PIN Baru (minimal 6 karakter)'], ['again', 'Ulangi PIN Baru']].map(([n, l]) => `<label class="block text-xs font-bold">${l}<input name="${n}" type="password" required class="${INPUT} mt-1"></label>`).join('')}
    <button class="${BTN} w-full">Simpan PIN</button></form>`;
  window.changePin = async e => {
    e.preventDefault();
    const f = e.target, { oldPin, newPin, again } = Object.fromEntries(new FormData(f));
    if (newPin !== again) return showToast('Ulangan PIN baru tidak sama.', 'error');
    try {
      await api('PATCH', { oldPin, newPin });
      f.reset(); showToast('PIN berhasil diganti.');
      await pull();
    } catch (err) { fail(err); }
  };
  handleDistLogin = e => login(e, 'admin', 'dist');
  handleResLogin = e => login(e, 'res', 'res');
  logoutDistributor = logoutReseller = logout;
  resetDemoData = () => showToast('Reset dinonaktifkan agar data server tidak terhapus.', 'info');

  if (!localStorage.getItem(KEY)) clearSession(); else pull().catch(fail);
  // Muat data terbaru berkala, kecuali sedang mengisi formulir
  setInterval(() => {
    const tab = getDistSession() ? uiState.distTab : uiState.resTab;
    const modal = !document.getElementById('modal-overlay').classList.contains('hidden');
    if (localStorage.getItem(KEY) && !busy && !modal && ['overview', 'verify', 'members', 'claims', 'history'].includes(tab)) pull().catch(fail);
  }, 20000);
})();
