// Tes ujung-ke-ujung Porto Tracker di Mode Demo (tanpa akun, tanpa Firebase).
const { test, expect } = require('@playwright/test');

const TABS = ['dash', 'saham', 'etf', 'emas', 'btc', 'rdana', 'obligasi', 'div', 'dana', 'hutang',
  'beli', 'compound', 'kembang', 'jual', 'spt', 'setting'];

// pindah menu langsung (tanpa jeda animasi) supaya isian form tidak tertimpa render berikutnya
const keMenu = (page, t) => page.evaluate(t => { APP.tab = t; render(); }, t);

async function bukaDemo(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());
  await page.goto('/');
  await page.getByRole('button', { name: /Lihat Demo/ }).click();
  await page.waitForFunction(() => typeof APP !== 'undefined' && APP.demo === true && !!document.querySelector('main'));
  return errors;
}

test('halaman masuk tampil dan Mode Demo bisa dibuka', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Masuk/ }).first()).toBeVisible();
  const errors = await bukaDemo(page);
  await expect(page.locator('main')).toContainText('Total Investasi');
  expect(errors).toEqual([]);
});

test('Mode Demo tidak memanggil Firebase sama sekali', async ({ page }) => {
  const calls = [];
  page.on('request', r => { if (/googleapis\.com|firebaseio\.com|firestore/.test(r.url())) calls.push(r.url()); });
  await bukaDemo(page);
  const sebelum = calls.length;
  for (const t of TABS) await page.evaluate(t => { APP.tab = t; render(); }, t);
  await page.evaluate(() => { APP.data.saham[0].now += 10; scheduleSave(); });
  await page.waitForTimeout(1200);
  expect(calls.slice(sebelum)).toEqual([]);
});

for (const width of [1280, 390]) {
  test(`semua menu tampil tanpa error dan tanpa geser samping (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await bukaDemo(page);
    for (const t of TABS) {
      await page.evaluate(t => { APP.tab = t; render(); window.scrollTo(0, 0); }, t);
      const lebar = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(lebar, `menu ${t}`).toBeLessThanOrEqual(width);
    }
    expect(errors).toEqual([]);
  });
}

test('hitungan hutang: tenor, bunga, dan pelunasan sebagian', async ({ page }) => {
  await bukaDemo(page);
  const r = await page.evaluate(() => {
    const h = { awal: 129000000, bunga: 10.75, cicilan: 2168498, mode: 'cicilan', riwayat: [] };
    const base = htSim(h, 0, 0, 'cicilan'), plan = htSim(h, 50e6, 10, 'cicilan'), tenor = htSim(h, 50e6, 10, 'tenor');
    return {
      tenorBulan: htTenor(129000000, 10.75, 2168498), n: base.n, bunga: Math.round(base.bunga),
      planLebihCepat: plan.n < base.n, planHemat: plan.bunga < base.bunga, tenorLebihCepat: tenor.n <= plan.n,
      macet: htSim({ awal: 100e6, bunga: 12, cicilan: 500000, riwayat: [] }, 0, 0, 'tenor').macet,
      tanpaBunga: htTenor(12e6, 0, 1e6),
    };
  });
  expect(r.tenorBulan).toBe(86);
  expect(r.n).toBe(86);
  expect(r.bunga).toBe(56096796);
  expect(r.planLebihCepat && r.planHemat && r.tenorLebihCepat).toBe(true);
  expect(r.macet).toBe(true);
  expect(r.tanpaBunga).toBe(12);
});

test('target tahun lunas menghitung pelunasan sebagian per tahun otomatis', async ({ page }) => {
  await bukaDemo(page);
  const r = await page.evaluate(() => {
    const y = ymNow().y;
    const h = { awal: 129000000, bunga: 10.75, cicilan: 2168498, mode: 'cicilan', riwayat: [],
      planMode: 'target', target: y + 3, prepay: { bulan: 7, nominal: 0 } };
    const dekat = htRencana(h), info = htLunasInfo(h);
    const jauh = htRencana({ ...h, target: y + 5 });
    const mustahil = htRencana({ ...h, target: y - 1 }).status;
    return { status: dekat.status, nominal: dekat.nominal, jauh: jauh.nominal,
      selesai: info.plan ? info.plan.end.y * 12 + info.plan.end.m : 0, batas: (y + 3) * 12 + 12, mustahil };
  });
  expect(r.status).toBe('ok');
  expect(r.nominal).toBeGreaterThan(0);
  expect(r.selesai).toBeGreaterThan(0);
  expect(r.selesai).toBeLessThanOrEqual(r.batas);
  expect(r.jauh).toBeLessThan(r.nominal);
  expect(r.mustahil).toBe('mustahil');
});

test('catat cicilan mengurangi sisa pokok dan bisa dibatalkan', async ({ page }) => {
  await bukaDemo(page);
  await keMenu(page, 'hutang');
  const id = await page.evaluate(() => APP.data.hutang[0].id);
  const sisa0 = await page.evaluate(id => htSisa(htFind(id)), id);
  await page.evaluate(id => htOpenPay(id), id);
  await page.getByRole('button', { name: 'Simpan pembayaran' }).click();
  const sisa1 = await page.evaluate(id => htSisa(htFind(id)), id);
  expect(sisa1).toBeLessThan(sisa0);
  await page.evaluate(id => htUndo(id), id);
  expect(await page.evaluate(id => htSisa(htFind(id)), id)).toBe(sisa0);
});

test('jual sebagian lalu batal mengembalikan holding persis', async ({ page }) => {
  await bukaDemo(page);
  await keMenu(page, 'saham');
  const awal = await page.evaluate(() => JSON.stringify(APP.data.saham));
  await page.evaluate(() => jlOpen('saham', APP.data.saham.findIndex(x => x.kode === 'BBRI')));
  await page.locator('#jl_q').fill('10');
  await page.locator('#jl_h').fill('3600');
  await page.locator('#jl_fee').fill('0.25');
  await page.getByRole('button', { name: 'Simpan penjualan' }).click();
  const s = await page.evaluate(() => APP.data.jual[APP.data.jual.length - 1]);
  expect(s.terima).toBe(Math.round(1000 * 3600 * 0.9975));
  expect(s.untung).toBe(s.terima - 1000 * 3520);
  expect(await page.evaluate(() => APP.data.saham.find(x => x.kode === 'BBRI').lot)).toBe(15);
  await page.evaluate(id => jlUndo(id), s.id);
  expect(await page.evaluate(() => JSON.stringify(APP.data.saham))).toBe(awal);
});

test('Beli Bulanan: kunci rencana lalu centang item menambah holding', async ({ page }) => {
  await bukaDemo(page);
  await page.evaluate(() => { const S = bbState(); S.dana = 5000000; });
  await keMenu(page, 'beli');
  await page.getByRole('button', { name: /Kunci rencana/ }).click();
  const item = await page.evaluate(() => APP.data.rencanaBeli.items.find(x => x.k === 'saham'));
  const n0 = await page.evaluate(() => APP.data.saham.length);
  await page.evaluate(u => bbPlanOpen(u), item.u);
  await page.getByRole('button', { name: /Simpan ke holding/ }).click();
  expect(await page.evaluate(() => APP.data.saham.length)).toBe(n0 + 1);
  expect(await page.evaluate(u => !!APP.data.rencanaBeli.items.find(x => x.u === u).done, item.u)).toBe(true);
});

test('backup bisa diunduh dan berisi data', async ({ page }) => {
  await bukaDemo(page);
  await keMenu(page, 'setting');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Unduh backup/ }).click()]);
  const path = await dl.path();
  const j = JSON.parse(require('fs').readFileSync(path, 'utf8'));
  expect(j.app).toBe('porto-tracker');
  expect(Array.isArray(j.data.saham) && j.data.saham.length > 0).toBe(true);
});

test('teks dari pengguna tidak dijalankan sebagai kode', async ({ page }) => {
  const errors = await bukaDemo(page);
  await page.evaluate(() => {
    window.__xss = 0;
    const bad = '<img src=x onerror="window.__xss=1">';
    APP.data.saham[0].kode = bad; APP.data.hutang[0].nama = bad; APP.data.divBei.push({ tgl: bbToday(), saham: bad, bruto: 1000 });
  });
  for (const t of ['saham', 'hutang', 'div', 'spt', 'dash']) await keMenu(page, t);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__xss)).toBe(0);
  expect(errors).toEqual([]);
});
