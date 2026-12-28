import { getStore } from '@netlify/blobs';
import { createHmac, timingSafeEqual } from 'node:crypto';
export const config = { path: '/api' };

const json = (d, status = 200) => Response.json(d, { status, headers: { 'cache-control': 'no-store' } });
const sign = p => createHmac('sha256', process.env.SESSION_SECRET).update(p).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const makeToken = d => { const p = Buffer.from(JSON.stringify({ ...d, exp: Date.now() + 43200000 })).toString('base64url'); return `${p}.${sign(p)}`; };
function readToken(req) {
  const [p, s] = (req.headers.get('authorization') || '').replace('Bearer ', '').split('.');
  if (!p || !s || !same(s, sign(p))) return null;
  const d = JSON.parse(Buffer.from(p, 'base64url'));
  return d.exp > Date.now() ? d : null;
}

// Reseller tidak menerima PIN, rekening, atau bukti bayar milik orang lain
const view = (s, u) => u.role === 'admin' ? s : {
  ...s,
  members: s.members.map(({ pin, ...m }) => m.id === u.id ? m : { ...m, bank: '', rek: '', photo: '' }),
  transactions: s.transactions.map(({ proof, note, ...t }) => t.memberId === u.id ? { ...t, proof, note } : t),
  claims: (s.claims || []).filter(c => c.memberId === u.id)
};

const text = v => String(v ?? '').replace(/[<>"`]/g, '').slice(0, 200);
const image = v => /^data:image\/[^"<>\s]+$/.test(v || '') ? v : '';
const today = () => new Date().toISOString().slice(0, 10);

// Reseller hanya boleh menambah data baru dan mengubah profilnya sendiri
function merge(s, u, body) {
  const me = s.members.find(m => m.id === u.id), ids = {};
  for (const k of ['name', 'phone', 'city', 'bank', 'rek']) if (body.profile?.[k]) me[k] = text(body.profile[k]);
  if (image(body.profile?.photo)) me.photo = body.profile.photo;
  for (const n of body.members || []) {
    if (!s.members.some(m => m.id === n.uplineId)) continue;
    const id = 'PAJ-' + String(Math.max(...s.members.map(m => +m.id.split('-')[1])) + 1).padStart(3, '0');
    ids[n.id] = id;
    s.members.push({ id, name: text(n.name), phone: text(n.phone), city: text(n.city), uplineId: n.uplineId, pin: String(n.pin), bank: text(n.bank), rek: text(n.rek), photo: image(n.photo), status: 'PENDING', joinedAt: today() });
  }
  for (const t of body.transactions || []) {
    const memberId = ids[t.memberId] || u.id;
    const product = (s.products || []).find(p => p.id === t.product?.id);
    s.transactions.push({ id: 'TRX-' + (2001 + s.transactions.length), date: today(), type: ids[t.memberId] ? 'REGISTER' : 'REPEAT', memberId, qty: Math.max(1, parseInt(t.qty) || 1), method: 'Transfer BSI', note: text(t.note), status: 'PENDING', proof: image(t.proof), product });
  }
  s.claims = s.claims || [];
  for (const c of body.claims || []) {
    if (!['BONUS', 'CASHBACK', 'STOKIS'].includes(c.type) || !(Number(c.amount) > 0)) continue;
    s.claims.push({ id: 'CLM-' + (1001 + s.claims.length), memberId: u.id, type: c.type, amount: Number(c.amount), account: `${me.bank} ${me.rek} a.n. ${me.name}`, date: today(), status: 'PENDING' });
  }
  return s;
}

export default async req => {
  const { ADMIN_PASSWORD, SESSION_SECRET } = process.env;
  if (!ADMIN_PASSWORD || !SESSION_SECRET) return json({ error: 'ADMIN_PASSWORD dan SESSION_SECRET belum diatur di Netlify.' }, 500);
  const store = getStore({ name: 'doreto', consistency: 'strong' });
  const load = () => store.getWithMetadata('state', { type: 'json' });

  if (req.method === 'POST') {
    const b = await req.json();
    if (b.role === 'admin') {
      if (b.username === 'pajada_admin' && same(b.password, ADMIN_PASSWORD)) return json({ token: makeToken({ role: 'admin' }) });
    } else {
      const key = String(b.username).trim();
      const m = (await load())?.data.members.find(x => x.id === key.toUpperCase() || x.phone === key);
      if (m && same(b.password, m.pin)) return json({ token: makeToken({ role: 'res', id: m.id }), id: m.id, name: m.name });
    }
    return json({ error: 'ID atau password tidak sesuai.' }, 401);
  }

  const u = readToken(req);
  if (!u) return json({ error: 'Sesi berakhir, silakan masuk lagi.' }, 401);
  let cur = await load();
  if (req.method === 'GET') return json(cur ? { rev: cur.etag, state: view(cur.data, u) } : { rev: null, state: null });
  if (req.method === 'PATCH') {
    if (u.role !== 'res') return json({ error: 'Hanya untuk reseller.' }, 403);
    const { oldPin, newPin } = await req.json();
    const m = cur?.data.members.find(x => x.id === u.id);
    if (!m || !same(oldPin, m.pin)) return json({ error: 'PIN lama salah.' }, 400);
    if (String(newPin).length < 6 || newPin === 'santri123' || newPin === oldPin) return json({ error: 'PIN baru minimal 6 karakter, berbeda dari PIN lama dan PIN bawaan.' }, 400);
    m.pin = String(newPin);
    const r = await store.setJSON('state', cur.data, { onlyIfMatch: cur.etag });
    return r.modified ? json({ ok: true }) : json({ error: 'Server sedang sibuk, coba lagi.' }, 409);
  }
  if (req.method !== 'PUT') return json({ error: 'Metode tidak didukung.' }, 405);

  const body = await req.json();
  for (let i = 0; i < 3; i++) {
    if (u.role === 'admin' && (cur?.etag ?? null) !== body.rev) break;
    if (u.role !== 'admin' && !cur) break;
    const next = u.role === 'admin' ? body.state : merge(cur.data, u, body);
    const r = await store.setJSON('state', next, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (r.modified) return json({ rev: r.etag, state: view(next, u) });
    cur = await load();
  }
  return json({ error: 'Data di server sudah berubah. Data terbaru dimuat, ulangi perubahan Anda.' }, 409);
};
