const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Needs a MongoDB. Use a DEDICATED test database: its collections are wiped at the start.
// e.g.  MONGODB_URI_TEST="mongodb+srv://user:pass@cluster0.xxxx.mongodb.net/campus_lost_found_test" npm test
const TEST_URI = process.env.MONGODB_URI_TEST;
const dbName = TEST_URI ? new URL(TEST_URI).pathname.replace('/', '') : '';
if (!TEST_URI) { console.log('Skipping: set MONGODB_URI_TEST to run the API tests'); process.exit(0); }
if (!dbName.endsWith('_test')) throw new Error("MONGODB_URI_TEST must point to a database whose name ends with '_test'");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-'));
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.DISPOSAL_FILE = path.join(tmp, 'disposal.ndjson');

const app = require('../src/app');
const { seedIfEmpty } = require('../src/seed');
const { connect, disconnect } = require('../src/db');
const mongoose = require('mongoose');
const { Report } = require('../src/models');
const { runDisposal } = require('../src/disposal');

let base;
let server;
test.before(async () => {
  await connect(TEST_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await seedIfEmpty();
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { server.close(); await disconnect(); });

async function call(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + url, { method, headers, body: payload });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, body: ct.includes('json') ? await res.json() : await res.arrayBuffer() };
}
const login = async (email, password) => (await call('POST', '/auth/login', { body: { email, password } })).body.token;
const today = new Date().toISOString().slice(0, 10);

const S = {};
test('auth and roles', async () => {
  const r = await call('POST', '/auth/register', { body: { name: 'Asha', email: 'asha@campus.edu', password: 'password1' } });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.role, 'student');
  S.asha = r.body.token;
  S.bob = (await call('POST', '/auth/register', { body: { name: 'Bob', email: 'bob@campus.edu', password: 'password1' } })).body.token;
  S.admin = await login('admin@campus.edu', 'admin12345');
  S.sec = await login('security@campus.edu', 'security12345');

  assert.equal((await call('GET', '/items')).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { email: 'asha@campus.edu', password: 'wrong' } })).status, 401);
  assert.equal((await call('POST', '/auth/register', { body: { name: 'x', email: 'asha@campus.edu', password: 'password1' } })).status, 409);
  // student cannot create categories or users; admin can
  assert.equal((await call('POST', '/categories', { token: S.asha, body: { name: 'Umbrellas' } })).status, 403);
  assert.equal((await call('POST', '/categories', { token: S.admin, body: { name: 'Umbrellas' } })).status, 201);
  assert.equal((await call('POST', '/users', { token: S.asha, body: { name: 'n', email: 'n@x.io', password: 'password1', role: 'admin' } })).status, 403);
});

test('lost -> found -> match -> claim -> handover', async () => {
  const cats = (await call('GET', '/categories', { token: S.asha })).body;
  const locs = (await call('GET', '/locations', { token: S.asha })).body;
  const elec = cats.find((c) => c.name === 'Electronics').id;
  const lib = locs.find((l) => l.name === 'Library').id;

  // Asha reports a lost phone
  const lost = await call('POST', '/reports', { token: S.asha, body: { type: 'lost', title: 'Black iPhone 13', description: 'black phone with blue case', category_id: elec, location_id: lib, event_date: today } });
  assert.equal(lost.status, 201);
  const lostItem = lost.body.item.id;

  // validation
  assert.equal((await call('POST', '/reports', { token: S.asha, body: { type: 'lost' } })).status, 400);
  assert.equal((await call('POST', '/reports', { token: S.asha, body: { type: 'lost', title: 't', category_id: 'f'.repeat(24), location_id: lib, event_date: today } })).status, 400);

  // Bob finds one -> security desk logs it; suggestions should include Asha's lost report (staff only)
  const found = await call('POST', '/reports', { token: S.sec, body: { type: 'found', title: 'Black phone, blue case', description: 'found on table', category_id: elec, location_id: lib, event_date: today } });
  assert.equal(found.status, 201);
  assert.ok(found.body.suggested_matches.some((m) => m.item_id === lostItem), 'staff sees lost match');
  const foundItem = found.body.item.id;

  // Asha's lost report now suggests the found item
  const m = await call('GET', `/items/${lostItem}/matches`, { token: S.asha });
  assert.equal(m.status, 200);
  assert.equal(m.body.matches[0].item_id, foundItem);

  // privacy: Bob cannot see Asha's lost report
  assert.equal((await call('GET', `/items/${lostItem}`, { token: S.bob })).status, 404);

  // photo upload (owner of found item is security; Asha is forbidden)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
  const mk = () => { const f = new FormData(); f.append('photo', new Blob([png], { type: 'image/png' }), 'x.png'); return f; };
  assert.equal((await call('POST', `/items/${foundItem}/photo`, { token: S.asha, form: mk() })).status, 403);
  const up = await call('POST', `/items/${foundItem}/photo`, { token: S.sec, form: mk() });
  assert.equal(up.status, 201);
  assert.equal(up.body.has_photo, true);
  assert.equal(fs.readdirSync(process.env.UPLOAD_DIR).length, 1);
  const get = await call('GET', `/items/${foundItem}/photo`, { token: S.asha });
  assert.equal(get.status, 200);
  const bad = new FormData(); bad.append('photo', new Blob(['hi'], { type: 'text/plain' }), 'x.txt');
  assert.equal((await call('POST', `/items/${foundItem}/photo`, { token: S.sec, form: bad })).status, 400);

  // claims
  assert.equal((await call('POST', '/claims', { token: S.asha, body: { item_id: lostItem } })).status, 404); // not a found item
  assert.equal((await call('GET', '/items/not-an-id', { token: S.asha })).status, 404);
  const claim = await call('POST', '/claims', { token: S.asha, body: { item_id: foundItem, lost_item_id: lostItem, message: 'mine, lock screen is a dog' } });
  assert.equal(claim.status, 201);
  assert.equal((await call('POST', '/claims', { token: S.asha, body: { item_id: foundItem } })).status, 409);
  const rival = await call('POST', '/claims', { token: S.bob, body: { item_id: foundItem } });
  assert.equal(rival.status, 201);

  // students cannot decide; handover needs approval first
  assert.equal((await call('POST', `/claims/${claim.body.id}/decision`, { token: S.asha, body: { decision: 'approved' } })).status, 403);
  assert.equal((await call('POST', '/handovers', { token: S.sec, body: { claim_id: claim.body.id } })).status, 409);
  const ap = await call('POST', `/claims/${claim.body.id}/decision`, { token: S.sec, body: { decision: 'approved' } });
  assert.equal(ap.body.status, 'approved');
  assert.equal((await call('GET', `/claims/${rival.body.id}`, { token: S.bob })).body.status, 'rejected', 'rival auto-rejected');

  const ho = await call('POST', '/handovers', { token: S.sec, body: { claim_id: claim.body.id, notes: 'ID checked' } });
  assert.equal(ho.status, 201);
  assert.equal((await call('POST', '/handovers', { token: S.sec, body: { claim_id: claim.body.id } })).status, 409);
  assert.equal((await call('GET', `/items/${foundItem}`, { token: S.sec })).body.status, 'returned');
  assert.equal((await call('GET', `/items/${lostItem}`, { token: S.asha })).body.status, 'returned');
  assert.equal((await call('GET', '/reports?status=open', { token: S.asha })).body.length, 0);
});

test('GET /items filters, search, sort, pagination', async () => {
  const cats = (await call('GET', '/categories', { token: S.sec })).body;
  const locs = (await call('GET', '/locations', { token: S.sec })).body;
  const id = (a, n) => a.find((x) => x.name === n).id;
  const mk = (title, description, cat, loc, date, type = 'found') =>
    call('POST', '/reports', { token: S.sec, body: { type, title, description, category_id: id(cats, cat), location_id: id(locs, loc), event_date: date } });
  await mk('Blue water bottle', 'steel, dented', 'Water Bottles', 'Sports Complex', '2026-11-01');
  await mk('Red water bottle', 'plastic', 'Water Bottles', 'Library', '2026-11-10');
  await mk('Calculus textbook', 'Stewart 8th ed', 'Books & Stationery', 'Block A', '2026-11-05');
  await mk('Hostel keys', 'keychain with red tag', 'Keys', 'Hostel Area', '2026-11-20', 'lost');

  const list = (qs, token = S.sec) => call('GET', `/items?${qs}`, { token });
  assert.equal((await list('q=water bottle')).body.total, 2);
  assert.equal((await list('q=steel')).body.total, 1);
  assert.equal((await list('q=100%')).body.total, 0, 'wildcards are escaped');
  assert.equal((await list(`category=${id(cats, 'Water Bottles')}`)).body.total, 2);
  assert.equal((await list(`location=${id(locs, 'Library')}&q=bottle`)).body.total, 1);
  assert.equal((await list('type=lost&status=open')).body.data.every((i) => i.type === 'lost'), true);
  assert.equal((await list('from=2026-11-04&to=2026-11-10&status=open')).body.total, 2);
  const asc = (await list('sort=date&order=asc&q=bottle')).body.data.map((i) => i.event_date);
  assert.deepEqual(asc, [...asc].sort());
  const desc = (await list('sort=date&q=bottle')).body.data.map((i) => i.event_date);
  assert.deepEqual(desc, [...desc].sort().reverse());
  const p = (await list('limit=2&page=2&status=all')).body;
  assert.equal(p.limit, 2); assert.equal(p.page, 2); assert.equal(p.data.length, 2);
  assert.equal((await list('type=weird')).status, 400);
  assert.equal((await list('from=2026-12-01&to=2026-01-01')).status, 400);
  // student cannot see staff-created lost items via search
  assert.equal((await list('type=lost', S.bob)).body.total, 0);
});

test('nightly disposal stream', async () => {
  const cats = (await call('GET', '/categories', { token: S.sec })).body;
  const locs = (await call('GET', '/locations', { token: S.sec })).body;
  const mk = async (title) =>
    (await call('POST', '/reports', { token: S.sec, body: { type: 'found', title, category_id: cats[0].id, location_id: locs[0].id, event_date: '2026-01-01' } })).body;
  const oldA = await mk('Old unclaimed umbrella');
  const oldB = await mk('Old but approved claim');
  const fresh = await mk('Fresh scarf');
  // approved-but-not-yet-handed-over claim protects oldB
  const c = await call('POST', '/claims', { token: S.bob, body: { item_id: oldB.item.id } });
  await call('POST', `/claims/${c.body.id}/decision`, { token: S.sec, body: { decision: 'approved' } });
  // backdate reports of old items
  // native driver call: mongoose treats created_at as immutable
  await Report.collection.updateMany(
    { _id: { $in: [oldA.report.id, oldB.report.id].map((x) => new mongoose.Types.ObjectId(x)) } },
    { $set: { created_at: new Date(Date.now() - 45 * 86400000) } });

  const r = await call('POST', '/admin/disposal/run', { token: S.admin });
  assert.equal(r.status, 200);
  assert.equal(r.body.disposed, 1);
  const list = (await call('GET', '/admin/disposal-list', { token: S.admin })).body;
  assert.equal(list.total, 1);
  assert.equal(list.data[0].item_id, oldA.item.id);
  assert.equal((await call('GET', `/items/${oldA.item.id}`, { token: S.sec })).body.status, 'disposed');
  assert.equal((await call('GET', `/items/${oldB.item.id}`, { token: S.sec })).body.status, 'claimed');
  assert.equal((await call('GET', `/items/${fresh.item.id}`, { token: S.sec })).body.status, 'open');
  assert.equal((await call('POST', '/admin/disposal/run', { token: S.sec })).status, 403);
  // idempotent
  assert.equal((await runDisposal()).disposed, 0);
});
