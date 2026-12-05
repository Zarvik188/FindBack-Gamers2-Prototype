import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../backend/database.mjs';
import { handleApi } from '../backend/service.mjs';

async function fixture(run, options = {}) {
  const db = openDatabase(':memory:');
  async function api(path, body, cookie = '') {
    const response = await handleApi(new Request('http://localhost/api' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Cookie: cookie, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    }), { DB: db, ...options });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] || '' };
  }
  try {
    const owner = (await api('/demo', { persona: 'owner' })).cookie;
    const claimant = (await api('/demo', { persona: 'claimant' })).cookie;
    const admin = (await api('/demo', { persona: 'admin' })).cookie;
    const create = () => api('/items/demo-bag/claims', { evidence: '包里有黄色数学笔记' }, claimant);
    await run({ db, api, owner, claimant, admin, create });
  } finally { db.close(); }
}

test('B01: pending applicant can withdraw, keeps history, and can apply again', () => fixture(async ({ api, claimant, owner, create }) => {
  const claim = (await create()).data.id;
  assert.equal((await api(`/claims/${claim}/withdraw`, {}, claimant)).status, 200);
  const detail = (await api('/items/demo-bag', undefined, claimant)).data;
  assert.equal(detail.claims[0].status, 'withdrawn');
  assert.equal(detail.item.status, 'open');
  assert.ok(detail.events.some(e => e.action === '撤回认领申请'));
  assert.ok((await api('/notices', undefined, owner)).data.notices.some(n => n.title === '认领申请已撤回'));
  assert.equal((await create()).status, 201);
}));
test('B01: owner and administrator cannot withdraw another user claim', () => fixture(async ({ api, owner, admin, create }) => {
  const claim = (await create()).data.id;
  for (const cookie of [owner, admin]) assert.equal((await api(`/claims/${claim}/withdraw`, {}, cookie)).status, 403);
}));
test('B01: withdrawal requires login and unknown claims return 404', () => fixture(async ({ api, claimant, create }) => {
  const claim = (await create()).data.id;
  assert.equal((await api(`/claims/${claim}/withdraw`, {})).status, 401);
  assert.equal((await api('/claims/missing/withdraw', {}, claimant)).status, 404);
}));
test('B01: repeated withdrawal is rejected and withdrawn evidence cannot be approved', () => fixture(async ({ api, claimant, owner, create }) => {
  const claim = (await create()).data.id;
  await api(`/claims/${claim}/withdraw`, {}, claimant);
  assert.equal((await api(`/claims/${claim}/withdraw`, {}, claimant)).status, 409);
  assert.equal((await api(`/claims/${claim}/review`, { decision: 'approved', note: '已核验' }, owner)).status, 409);
}));
test('B01: approved claims cannot be withdrawn during handover', () => fixture(async ({ api, claimant, owner, create }) => {
  const claim = (await create()).data.id;
  await api(`/claims/${claim}/review`, { decision: 'approved', note: '已核验' }, owner);
  assert.equal((await api(`/claims/${claim}/withdraw`, {}, claimant)).status, 409);
  assert.equal((await api('/items/demo-bag', undefined, claimant)).data.item.status, 'claimed');
}));
test('B02: own posts have disjoint pages and never expose another owner posts', () => fixture(async ({ db, api, owner }) => {
  for (let n = 0; n < 15; n++) await db.prepare("INSERT INTO items(id,owner_id,type,title,category,place,happened_on,description,created_at,updated_at) VALUES (?,'demo-owner','lost','分页测试','其他','图书馆','2026-11-01','分页测试信息',?,?)").bind('beta-' + n, '2026-12-01', '2026-12-01').run();
  const a = (await api('/items?mine=1&page=1', undefined, owner)).data;
  const b = (await api('/items?mine=1&page=2', undefined, owner)).data;
  assert.equal(a.total, 19); assert.equal(a.items.length, 12); assert.equal(b.items.length, 7);
  assert.equal(new Set([...a.items, ...b.items].map(i => i.id)).size, 19);
  assert.ok([...a.items, ...b.items].every(i => i.owner_id === 'demo-owner'));
}));
test('B03: unread count includes messages older than display limit, only for current user', () => fixture(async ({ db, api, owner, claimant }) => {
  for (let n = 0; n < 101; n++) await db.prepare("INSERT INTO notices(id,user_id,title,body,is_read,created_at) VALUES (?,'demo-owner','消息','测试',?,?)").bind('notice-' + n, n === 0 ? 0 : 1, n === 0 ? '2026-01-01' : '2026-12-01').run();
  const data = (await api('/notices', undefined, owner)).data;
  assert.equal(data.notices.length, 100); assert.equal(data.unread_count, 1);
  assert.equal((await api('/notices', undefined, claimant)).data.unread_count, 0);
  await api('/notices/read', {}, owner);
  assert.equal((await api('/notices', undefined, owner)).data.unread_count, 0);
}));
test('B04: recognition requires login and valid image, unavailable model is explicit', () => fixture(async ({ api, claimant }) => {
  assert.equal((await api('/ai/recognize', { image: 'data:image/png;base64,AAAA' })).status, 401);
  assert.equal((await api('/ai/recognize', { image: 'https://example.org/x.png' }, claimant)).status, 400);
  assert.equal((await api('/ai/recognize', { image: 'data:image/png;base64,AAAA' }, claimant)).status, 503);
}));
test('B04: recognition forwards actual image to configured provider', () => fixture(async ({ api, claimant }) => {
  const r = await api('/ai/recognize', { image: 'data:image/png;base64,AAAA' }, claimant);
  assert.equal(r.status, 200); assert.deepEqual(r.data.tags, ['背包']);
}, { IMAGE_AI: async image => { assert.equal(image, 'data:image/png;base64,AAAA'); return { category: '生活用品', tags: ['背包'] }; } }));
test('B04: model busy/failure does not become a fake recognition result', () => fixture(async ({ api, claimant }) => {
  const r = await api('/ai/recognize', { image: 'data:image/png;base64,AAAA' }, claimant);
  assert.equal(r.status, 429); assert.equal(r.data.category, undefined);
}, { IMAGE_AI: async () => { throw Object.assign(new Error('busy'), { status: 429 }); } }));
test('B05: match shows only opposite public open posts and publisher public information', () => fixture(async ({ db, api, claimant }) => {
  await db.prepare("UPDATE items SET tags='[\"背包\"]' WHERE id='demo-bag'").run();
  await db.prepare("UPDATE items SET moderation='pending',tags='[\"背包\"]' WHERE id='demo-keys'").run();
  await db.prepare("UPDATE items SET status='returned',tags='[\"背包\"]' WHERE id='demo-book'").run();
  const r = await api('/matches', { type:'lost',category:'生活用品',tags:['背包'],place:'图书馆' }, claimant);
  assert.equal(r.status,200); assert.equal(r.data.matches[0].id,'demo-bag');
  assert.ok(r.data.matches[0].owner_name); assert.ok(r.data.matches[0].reasons.includes('相同标签：背包'));
  assert.ok(!r.data.matches.some(i=>['demo-keys','demo-book','demo-headphones','demo-cup'].includes(i.id)));
  for(const i of r.data.matches) for(const key of ['private_note','email','password','evidence']) assert.equal(i[key],undefined);
}));
test('B05: tags are validated, stored, and available after publication', () => fixture(async ({ api, claimant }) => {
  const post = { type:'lost',title:'寻找遗失的双肩包',category:'生活用品',place:'图书馆',happened_on:'2026-11-01',description:'在图书馆遗失了一个背包',tags:['背包','背包'] };
  assert.equal((await api('/items',{...post,tags:['<script>']},claimant)).status,400);
  const created=await api('/items',post,claimant); assert.equal(created.status,201);
  assert.deepEqual((await api('/items/'+created.data.id,undefined,claimant)).data.item.tags,['背包']);
}));
test('B05: matching requires authentication and rejects invalid input', () => fixture(async ({ api, claimant }) => {
  assert.equal((await api('/matches',{type:'lost',category:'生活用品',tags:[]})).status,401);
  assert.equal((await api('/matches',{type:'invalid',category:'生活用品',tags:[]},claimant)).status,400);
  assert.equal((await api('/matches',{type:'lost',category:'生活用品',tags:'背包'},claimant)).status,400);
}));
