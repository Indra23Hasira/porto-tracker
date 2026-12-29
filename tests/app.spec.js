// Tes ujung-ke-ujung Porto Tracker di Mode Demo (tanpa akun, tanpa Firebase).
const { test, expect } = require('@playwright/test');

const TABS = ['dash', 'saham', 'etf', 'emas', 'btc', 'rdana', 'obligasi', 'saldo', 'div', 'dana', 'hutang',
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

test('hutang dibayar sekaligus: ditabung dulu, bayar lunas dari tabungan, lalu bisa dibatalkan', async ({ page }) => {
  await bukaDemo(page);
  await keMenu(page, 'hutang');
  await page.evaluate(() => htOpenEdit());
  await page.locator('.hte-cara button[data-v="sekaligus"]').click();
  await expect(page.locator('#hte_cicilan')).toBeHidden();
  await page.locator('#hte_nama').fill('Hutang ke Ibu');
  await page.locator('#hte_awal').fill('1000000');
  await page.locator('#hte_kumpul').fill('900000');
  await page.getByRole('button', { name: /Simpan/ }).click();
  const id = await page.evaluate(() => APP.data.hutang.find(h => h.nama === 'Hutang ke Ibu').id);
  const s0 = await page.evaluate(id => { const h = htFind(id); return { cara: h.cara, cicilan: h.cicilan, ...htSkgInfo(h), g: undefined }; }, id);
  expect(s0.cara).toBe('sekaligus');
  expect(s0.cicilan).toBe(0);
  expect(s0.ada).toBe(900000);
  expect(s0.kurang).toBe(100000);

  await page.evaluate(id => htOpenTabung(id), id);
  await page.getByRole('button', { name: 'Simpan tabungan' }).click();
  expect(await page.evaluate(id => htSkgInfo(htFind(id)).cukup, id)).toBe(true);

  await page.evaluate(id => htOpenPay(id), id);
  await page.getByRole('button', { name: 'Simpan pembayaran' }).click();
  expect(await page.evaluate(id => htSisa(htFind(id)), id)).toBe(0);
  expect(await page.evaluate(id => htGoal(htFind(id)), id)).toBeNull();

  await page.evaluate(id => htUndo(id), id);
  const s1 = await page.evaluate(id => ({ sisa: htSisa(htFind(id)), ada: htGoal(htFind(id)).terkumpul }), id);
  expect(s1).toEqual({ sisa: 1000000, ada: 1000000 });
});

test('harga diubah langsung di tabel, dan menu aksi baris membuka form jual', async ({ page }) => {
  await bukaDemo(page);
  await keMenu(page, 'saham');
  const i = await page.evaluate(() => APP.data.saham.findIndex(x => x.kode === 'BBCA'));
  await page.locator(`button.ce[data-a="saham"][data-i="${i}"][data-f="now"]`).click();
  await page.locator('input.ce-in').fill('7000');
  await page.locator('input.ce-in').press('Enter');
  expect(await page.evaluate(i => APP.data.saham[i].now, i)).toBe(7000);
  await page.getByRole('button', { name: 'Aksi BBCA' }).click();
  await expect(page.getByRole('menuitem', { name: 'Jual' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Jual' }).click();
  await expect(page.locator('#jl_q')).toBeVisible();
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

test('Beli Bulanan: kunci rencana lalu centang item menambah ke baris kode yang sama, dan bisa dibatalkan', async ({ page }) => {
  await bukaDemo(page);
  await page.evaluate(() => { const S = bbState(); S.dana = 5000000; });
  await keMenu(page, 'beli');
  await page.getByRole('button', { name: /Kunci rencana/ }).click();
  const item = await page.evaluate(() => APP.data.rencanaBeli.items.find(x => x.k === 'saham'));
  const awal = await page.evaluate(() => JSON.stringify(APP.data.saham));
  const info = k => page.evaluate(k => {
    const r = APP.data.saham.filter(x => x.kode === k);
    return { baris: APP.data.saham.length, lot: r.reduce((a, x) => a + x.lot, 0), ada: r.length };
  }, k);
  const s0 = await info(item.n);
  await page.evaluate(u => bbPlanOpen(u), item.u);
  const lot = Number(await page.locator('#bbc_0_lot').inputValue());
  await page.getByRole('button', { name: /Simpan ke holding/ }).click();
  const s1 = await info(item.n);
  expect(s1.lot).toBe(s0.lot + lot);
  expect(s1.baris).toBe(s0.ada ? s0.baris : s0.baris + 1);
  expect(await page.evaluate(u => !!APP.data.rencanaBeli.items.find(x => x.u === u).done, item.u)).toBe(true);
  await page.evaluate(u => bbPlanUndoItem(u), item.u);
  expect(await page.evaluate(() => JSON.stringify(APP.data.saham))).toBe(awal);
});

test('isian angka menerima koma maupun titik sebagai desimal', async ({ page }) => {
  await bukaDemo(page);
  const hasil = await page.evaluate(() => [
    normAngka('0,105', 'dec'), normAngka('37.78', 'dec'), normAngka('1.234,5', 'rp'),
    normAngka('484.000', 'rp'), normAngka('Rp 2.000.000', 'rp'), normAngka('1,234.56', 'dec'),
  ]);
  expect(hasil).toEqual(['0.105', '37.78', '1234.5', '484000', '2000000', '1234.56']);
  await keMenu(page, 'btc');
  const n0 = await page.evaluate(() => APP.data.btc.length);
  await page.evaluate(() => openModal('btc'));
  await page.locator('#mf_jenis').fill('SOL');
  await page.locator('#mf_jumlah').fill('0,5');
  await page.locator('#mf_beli').fill('2.500.000');
  await page.locator('#mf_now').fill('2.600.000');
  await page.locator('.modal-box').getByRole('button', { name: /Simpan/ }).click();
  const baru = await page.evaluate(() => APP.data.btc[APP.data.btc.length - 1]);
  expect(await page.evaluate(() => APP.data.btc.length)).toBe(n0 + 1);
  expect(baru.jumlah).toBe(0.5);
  expect(baru.beli).toBe(2500000);
});

test('crypto dari Beli Bulanan masuk ke baris yang sama dengan harga rata-rata, dan baris kembar bisa digabung', async ({ page }) => {
  await bukaDemo(page);
  const btc = () => page.evaluate(() => APP.data.btc.filter(x => x.jenis === 'BTC'));
  const [b0] = await btc();
  await page.evaluate(() => { const S = bbState(); S.dana = 5000000; S.target = { saham: 0, etf: 0, emas: 0, btc: 100, rdana: 0, obligasi: 0 }; });
  await keMenu(page, 'beli');
  await page.evaluate(() => bbOpenConfirm());
  const k = await page.evaluate(() => APP.bbConfirm.rows.findIndex(r => r.n === 'BTC'));
  await page.evaluate(() => APP.bbConfirm.rows.forEach((r, i) => { if (r.n !== 'BTC') document.getElementById(`bbc_${i}_on`).checked = false; }));
  await page.locator(`#bbc_${k}_rp`).fill('200.000');
  await page.locator(`#bbc_${k}_koin`).fill('0,0002');
  await page.getByRole('button', { name: /Simpan ke holding/ }).click();
  const b1 = await btc();
  expect(b1.length).toBe(1);
  expect(b1[0].jumlah).toBeCloseTo(b0.jumlah + 0.0002, 10);
  expect(b1[0].beli).toBe(Math.round((b0.jumlah * b0.beli + 200000) / (b0.jumlah + 0.0002)));
  expect(b1[0].log.length).toBe(2);
  const id = await page.evaluate(() => APP.data.riwayatBeli[0].id);
  await page.evaluate(id => bbUndo(id), id);
  expect(await btc()).toEqual([b0]);

  // dua baris BTC yang sudah terlanjur terpisah bisa digabung, lalu dibatalkan
  await page.evaluate(() => { APP.data.btc.push({ tgl: '2026-12-04', jenis: 'BTC', jumlah: 0.0002, beli: 1000000000, now: 1100000000, ket: '' }); });
  await keMenu(page, 'btc');
  const sebelum = await page.evaluate(() => JSON.stringify(APP.data.btc));
  await page.locator('.hb-gabung').getByRole('button', { name: 'Gabungkan' }).click();
  const g = await btc();
  expect(g.length).toBe(1);
  expect(g[0].jumlah).toBeCloseTo(b0.jumlah + 0.0002, 10);
  await page.getByRole('button', { name: 'Batalkan' }).click();
  expect(await page.evaluate(() => JSON.stringify(APP.data.btc))).toBe(sebelum);
  await page.locator('.hb-gabung').getByRole('button', { name: 'Gabungkan' }).click();
  await page.locator('.hb-badge').first().click();
  await expect(page.locator('.modal-box')).toContainText('Riwayat beli BTC');
  await expect(page.locator('.modal-box .hb-log tbody tr')).toHaveCount(2);
});

test('jual setelah pembelian digabung, lalu batal jual tetap menyimpan pembelian sesudahnya', async ({ page }) => {
  await bukaDemo(page);
  await keMenu(page, 'saham');
  const lot = () => page.evaluate(() => APP.data.saham.filter(x => x.kode === 'BBRI').reduce((a, x) => a + x.lot, 0));
  const l0 = await lot();
  await page.evaluate(() => jlOpen('saham', APP.data.saham.findIndex(x => x.kode === 'BBRI')));
  await page.locator('#jl_q').fill('10');
  await page.locator('#jl_h').fill('3.600');
  await page.getByRole('button', { name: 'Simpan penjualan' }).click();
  const sid = await page.evaluate(() => APP.data.jual[APP.data.jual.length - 1].id);
  await page.evaluate(() => hbBeli('saham', { kode: 'BBRI', posisi: 'hold', lot: 2, beli: 3500 }, 2, 2 * 3500, { tgl: '2026-12-05', bb: 'bbTes' }));
  expect(await lot()).toBe(l0 - 10 + 2);
  await page.evaluate(id => jlUndo(id), sid);
  expect(await lot()).toBe(l0 + 2);
  expect(await page.evaluate(() => APP.data.saham.filter(x => x.kode === 'BBRI').length)).toBe(1);
});

test('investasi bersih tidak dikurangi dana darurat di Dashboard maupun Rekap Harta', async ({ page }) => {
  await bukaDemo(page);
  const r = await page.evaluate(() => ({
    net: Math.round(invBersih()), inv: Math.round(totInvest() + sdTotal() + goalHutangTotal()), hut: Math.round(htTotalSisa()), dd: Math.round(tDana()),
  }));
  expect(r.dd).toBeGreaterThan(0);
  // investasi bersih = aset + saldo sekuritas + goal untuk hutang − hutang (dana darurat & goal lain tidak ikut)
  expect(Math.abs(r.net - (r.inv - r.hut))).toBeLessThanOrEqual(1);
  await keMenu(page, 'spt');
  const teks = await page.locator('main').innerText();
  expect(teks).not.toContain('HARTA BERSIH UNTUK SPT');
  const rekap = await page.locator('.sp-net tfoot td').last().innerText();
  expect(rekap.replace(/\D/g, '')).toBe(String(Math.abs(r.net)));
});

test('pemakaian dana darurat mengurangi saldo, bisa dihapus, dan diisi ulang lewat Beli Bulanan', async ({ page }) => {
  await bukaDemo(page);
  await keMenu(page, 'dana');
  const awal = await page.evaluate(() => ({ kurang: ddStatus().kurang, bank: JSON.stringify(APP.data.dana[0]) }));
  await page.evaluate(() => ddOpen('pakai'));
  await page.locator('#dd_jml').fill('1500000');
  await page.locator('#dd_ket').fill('Servis mobil');
  await page.locator('#dd_item').selectOption('0');
  await page.getByRole('button', { name: 'Simpan pemakaian' }).click();
  const s1 = await page.evaluate(() => ({ kurang: ddStatus().kurang, now: APP.data.dana[0].now, id: APP.data.ddLog[APP.data.ddLog.length - 1].id }));
  expect(s1.kurang).toBe(awal.kurang + 1500000);
  expect(s1.now).toBe(JSON.parse(awal.bank).now - 1500000);
  await page.evaluate(id => ddHapus(id), s1.id);
  expect(await page.evaluate(() => JSON.stringify(APP.data.dana[0]))).toBe(awal.bank);
  expect(await page.evaluate(() => ddStatus().kurang)).toBe(awal.kurang);

  // Beli Bulanan: isi ulang disisihkan dulu, dan tidak melonjak lagi setelah disetor
  await page.evaluate(() => { bbState().dana = 5000000; });
  const b0 = await page.evaluate(() => { const r = bbCalc(); return { inv: r.dana, dd: r.dd.amt }; });
  expect(b0.dd).toBeGreaterThan(0);
  expect(b0.inv).toBe(5000000 - b0.dd);
  await keMenu(page, 'beli');
  await page.locator('.bb-dd').getByRole('button', { name: /Sudah disetor/ }).click();
  await page.getByRole('button', { name: 'Simpan isi ulang' }).click();
  const b1 = await page.evaluate(() => ({ inv: bbCalc().dana, kurang: ddStatus().kurang }));
  expect(b1.inv).toBe(b0.inv);
  expect(b1.kurang).toBe(awal.kurang - b0.dd);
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
    APP.data.ddLog.push({ id: 'x1', tgl: bbToday(), jenis: 'pakai', jumlah: 1000, item: bad, ket: bad, kat: 'lain', adj: null });
    const skg = APP.data.hutang.find(h => h.cara === 'sekaligus');
    skg.nama = bad; skg.pemberi = bad; skg.tabung[0].ket = bad; APP.data.goals.find(g => g.hutang === skg.id).deadline = bad;
  });
  for (const t of ['saham', 'hutang', 'div', 'spt', 'dash', 'dana']) await keMenu(page, t);
  await page.evaluate(() => { APP.ddHistOpen = true; render(); });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__xss)).toBe(0);
  expect(errors).toEqual([]);
});

test('Liquid Glass satu-satunya tampilan: slider bening ↔ berwarna di Pengaturan, ikut data akun, halaman masuk ikut Liquid Glass', async ({ page }) => {
  const errors = await bukaDemo(page);
  const ui = () => page.evaluate(() => document.documentElement.getAttribute('data-ui'));
  const k = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--lg-k').trim());
  const geser = v => page.evaluate(v => { const i = document.getElementById('lg-k'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  expect(await ui()).toBe('lg');
  expect(await k()).toBe('0.5');
  expect(await page.evaluate(() => /blur\(/.test(getComputedStyle(document.querySelector('.sidebar')).backdropFilter || getComputedStyle(document.querySelector('.sidebar')).webkitBackdropFilter))).toBe(true);
  await keMenu(page, 'setting');
  await expect(page.locator('.gy-opt')).toHaveCount(0);
  await expect(page.locator('#lg-k')).toHaveValue('50');
  await expect(page.locator('#lg-k-lbl b')).toHaveText('Bawaan');
  await geser(0);
  expect(await k()).toBe('0');
  expect(await page.evaluate(() => APP.data.kaca)).toBe(0);
  await expect(page.locator('#lg-k-lbl b')).toHaveText('Bening');
  await geser(53);
  await expect(page.locator('#lg-k')).toHaveValue('50');
  expect(await page.evaluate(() => 'kaca' in APP.data)).toBe(false);

  // akun login (database diganti tiruan): nilai ikut tersimpan di dokumen akun
  await page.evaluate(() => {
    window.__saved = null;
    APP.db = { collection: () => ({ doc: () => ({ set: async d => { window.__saved = JSON.parse(JSON.stringify(d)); } }) }) };
    APP.demo = false;
    APP.user = { uid: 'tes', email: 'tes@contoh.id', metadata: {}, providerData: [] };
    APP.data = JSON.parse(JSON.stringify(DEFAULT_DATA));
    APP.data.kaca = 80;
    APP.tab = 'setting';
    render();
  });
  expect(await k()).toBe('0.8');
  await expect(page.locator('#lg-k')).toHaveValue('80');
  await geser(98);
  await page.waitForFunction(() => window.__saved && window.__saved.kaca === 100);
  expect(await k()).toBe('1');
  expect(await page.evaluate(() => localStorage.getItem('pt_kaca'))).toBe('100');

  // keluar akun → halaman masuk tetap Liquid Glass dengan nilai bawaan
  await page.evaluate(() => { APP.user = null; APP.data = null; render(); });
  expect(await ui()).toBe('lg');
  expect(await k()).toBe('0.5');
  expect(await page.evaluate(() => localStorage.getItem('pt_kaca'))).toBe(null);
  expect(await page.evaluate(() => /blur\(/.test(getComputedStyle(document.querySelector('.login-card')).backdropFilter || getComputedStyle(document.querySelector('.login-card')).webkitBackdropFilter))).toBe(true);
  expect(errors).toEqual([]);
});

test('Liquid Glass tidak membuat layar HP bergeser ke samping; laci menu kaca di dalam layar', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const errors = await bukaDemo(page);
  for (const tab of ['dash', 'saham', 'etf', 'beli', 'hutang', 'setting']) {
    await page.evaluate(t => { APP.tab = t; render(); }, tab);
    const geser = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    expect(geser, tab).toBe(false);
  }
  await page.locator('.hamburger').click();
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => { const b = document.querySelector('.sidebar').getBoundingClientRect(); return { l: b.left, r: b.right, b: b.bottom }; });
  expect(r.l).toBeGreaterThanOrEqual(8);
  expect(r.r).toBeLessThan(360);
  expect(r.b).toBeLessThanOrEqual(780);
  expect(errors).toEqual([]);
});

test('form tambah data di HP satu kolom, kotak tanggal tidak menabrak kotak lain', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  const errors = await bukaDemo(page);
  for (const a of ['saham', 'etf', 'emas', 'btc']) {
    await page.evaluate(a => openModal(a), a);
    const hasil = await page.evaluate(() => {
      const g = document.querySelector('.modal-box .form-grid');
      const tgl = document.querySelector('.modal-box input[type="date"]');
      const r = tgl.getBoundingClientRect(), p = tgl.closest('.form-group').getBoundingClientRect();
      return { kolom: getComputedStyle(g).gridTemplateColumns.split(' ').length, keluar: r.right > p.right + 1 };
    });
    expect(hasil, a).toEqual({ kolom: 1, keluar: false });
    await page.evaluate(() => { APP.modal = null; render(); });
  }
  expect(errors).toEqual([]);
});

test('selama popup terbuka halaman di belakang terkunci, dan posisi gulir kembali saat ditutup', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 760 });
  const errors = await bukaDemo(page);
  await keMenu(page, 'saham');
  await page.evaluate(() => scrollTo(0, 300));
  await page.evaluate(() => openModal('saham'));
  expect(await page.evaluate(() => document.body.classList.contains('modal-open'))).toBe(true);
  await page.mouse.move(5, 400);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => Math.round(document.body.getBoundingClientRect().top))).toBe(-300);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.modal-box')).overscrollBehaviorY)).toBe('contain');
  await page.evaluate(() => { APP.modal = null; render(); });
  expect(await page.evaluate(() => document.body.classList.contains('modal-open'))).toBe(false);
  expect(await page.evaluate(() => scrollY)).toBe(300);
  expect(errors).toEqual([]);
});

test('tombol Update Harga berubah jadi lingkaran berputar, tidak bisa diklik dua kali, lalu ✓ dan kembali', async ({ page }) => {
  const errors = await bukaDemo(page);
  await keMenu(page, 'saham');
  await page.evaluate(() => {
    window.__calls = 0;
    fetchYahooPrice = async () => { window.__calls++; await new Promise(r => setTimeout(r, 400)); return 5000; };
  });
  const btn = page.locator('#btnUpdateHarga');
  const lebar = (await btn.boundingBox()).width;
  await btn.click();
  await expect(btn).toHaveClass(/bm-load/);
  await expect(btn).toBeDisabled();
  await page.evaluate(() => updateHargaOtomatis());          // panggilan kedua diabaikan
  await page.evaluate(() => render());                        // render ulang di tengah proses
  await expect(page.locator('#btnUpdateHarga')).toHaveClass(/bm-load/);
  await expect(page.locator('#btnUpdateHarga')).toHaveClass(/bm-ok/, { timeout: 15000 });
  const kode = await page.evaluate(() => new Set(APP.data.saham.map(s => s.kode.toUpperCase())).size);
  expect(await page.evaluate(() => window.__calls)).toBe(kode);
  await expect(page.locator('#btnUpdateHarga')).not.toHaveClass(/\bbm\b/, { timeout: 5000 });
  await expect(page.locator('#btnUpdateHarga')).toBeEnabled();
  await expect(page.locator('#btnUpdateHarga')).toHaveText('🔄 Update Harga');
  expect(Math.abs((await page.locator('#btnUpdateHarga').boundingBox()).width - lebar)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('tombol Masuk berputar lalu ✕ kalau password salah, pesannya tetap tampil', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/');
  await page.evaluate(() => {
    APP.auth.signInWithEmailAndPassword = () => new Promise((r, j) => setTimeout(() => j({ code: 'auth/invalid-credential' }), 400));
  });
  await page.fill('#login-email', 'tes@contoh.id');
  await page.fill('#login-pass', 'salahsalah');
  await page.locator('#btn-masuk').click();
  await expect(page.locator('#btn-masuk')).toHaveClass(/bm-load/);
  await expect(page.locator('#btn-masuk')).toHaveClass(/bm-err/, { timeout: 5000 });
  await expect(page.locator('#login-err')).toContainText('salah');
  await expect(page.locator('#btn-masuk')).not.toHaveClass(/\bbm\b/, { timeout: 5000 });
  await expect(page.locator('#btn-masuk')).toHaveText('Masuk');
  expect(errors).toEqual([]);
});

test('jual US: salin Total Diterima dari broker, fee dihitung otomatis', async ({ page }) => {
  const errors = await bukaDemo(page);
  const kurs = await page.evaluate(() => {
    APP.data.etf.push({ tgl: '2026-12-01', kode: 'SOXL', unit: 1.309336967, beli: 38, now: 40, posisi: 'hold', ket: '' });
    APP.tab = 'etf'; render();
    jlOpen('etf', APP.data.etf.findIndex(x => x.kode === 'SOXL'));
    return APP.data.kurs;
  });
  await page.getByRole('button', { name: /Jual semua/ }).click();
  await page.locator('#jl_h').fill('40');
  await page.locator('#jl_h').dispatchEvent('input');
  await page.locator('#jl_net').fill('52,13');
  await page.locator('#jl_net').dispatchEvent('input');
  await expect(page.locator('#jl_fee')).toHaveValue('0,46');
  await expect(page.locator('#jl-prev')).toContainText('($0,24)');
  await page.locator('#jl_fee').fill('0,5');
  await page.locator('#jl_fee').dispatchEvent('input');
  await expect(page.locator('#jl_net')).toHaveValue('52,11');
  await page.locator('#jl_net').fill('52,13');
  await page.locator('#jl_net').dispatchEvent('input');
  await page.getByRole('button', { name: 'Simpan penjualan' }).click();
  const s = await page.evaluate(() => APP.data.jual[APP.data.jual.length - 1]);
  expect(s.kode).toBe('SOXL');
  expect(s.terima).toBe(Math.round(52.13 * kurs));
  expect(s.fee).toBeCloseTo(0.4649, 3);
  expect(errors).toEqual([]);
});

test('saldo: setor, tarik (tidak boleh melebihi saldo), dan cocokkan dengan saldo sebenarnya', async ({ page }) => {
  const errors = await bukaDemo(page);
  await keMenu(page, 'saldo');
  const awal = await page.evaluate(() => sdSaldo('adRdn'));
  const kartu = page.locator('.sd-card', { hasText: 'RDN Stockbit' });
  await kartu.getByRole('button', { name: '+ Setor' }).click();
  await page.locator('#sd_jml').fill('1.000.000');
  await page.locator('#sd_jml').dispatchEvent('input');
  await expect(page.locator('#sd-prev')).toContainText('Saldo setelah setor');
  await page.locator('.modal-box').getByRole('button', { name: 'Simpan' }).click();
  expect(await page.evaluate(() => sdSaldo('adRdn'))).toBe(awal + 1000000);

  await kartu.getByRole('button', { name: '− Tarik' }).click();
  await page.locator('#sd_jml').fill('999.999.999');
  await page.locator('.modal-box').getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('#sd-err')).toBeVisible();
  await page.locator('#sd_jml').fill('400.000');
  await page.locator('.modal-box').getByRole('button', { name: 'Simpan' }).click();
  expect(await page.evaluate(() => sdSaldo('adRdn'))).toBe(awal + 600000);

  await page.locator('.sd-card', { hasText: 'Gotrade' }).getByRole('button', { name: 'Cocokkan' }).click();
  await page.locator('#sd_jml').fill('125,5');
  await page.locator('.modal-box').getByRole('button', { name: 'Simpan' }).click();
  expect(await page.evaluate(() => sdSaldo('adGotrade'))).toBe(125.5);
  const m = await page.evaluate(() => sdMutasi()[sdMutasi().length - 1]);
  expect(m.jenis).toBe('sesuai');
  await expect(page.locator('.sd-mut')).toContainText('Penyesuaian');
  expect(errors).toEqual([]);
});

test('jual US: uang diterima masuk saldo broker, batal jual mengeluarkannya lagi', async ({ page }) => {
  const errors = await bukaDemo(page);
  const awal = await page.evaluate(() => {
    APP.data.etf.push({ tgl: '2026-12-01', kode: 'SOXL', unit: 1.309336967, beli: 38, now: 40, posisi: 'hold', ket: '' });
    APP.tab = 'etf'; render();
    jlOpen('etf', APP.data.etf.findIndex(x => x.kode === 'SOXL'));
    return sdSaldo('adGotrade');
  });
  await expect(page.locator('#jl_akun')).toHaveValue('adGotrade');
  await page.getByRole('button', { name: /Jual semua/ }).click();
  await page.locator('#jl_h').fill('40');
  await page.locator('#jl_net').fill('52,13');
  await page.locator('#jl_net').dispatchEvent('input');
  await page.getByRole('button', { name: 'Simpan penjualan' }).click();
  await expect(page.locator('main')).toContainText('Saldo Gotrade bertambah');
  expect(await page.evaluate(() => sdSaldo('adGotrade'))).toBeCloseTo(awal + 52.13, 2);
  const id = await page.evaluate(() => APP.data.jual[APP.data.jual.length - 1].id);
  await page.evaluate(id => jlUndo(id), id);
  expect(await page.evaluate(() => sdSaldo('adGotrade'))).toBeCloseTo(awal, 2);
  expect(await page.evaluate(id => sdMutasi().some(m => m.ref && m.ref.jual === id), id)).toBe(false);
  expect(errors).toEqual([]);
});

test('Beli Bulanan memotong saldo tiap akun, batal mengembalikannya', async ({ page }) => {
  const errors = await bukaDemo(page);
  const awal = await page.evaluate(() => {
    const S = bbState(); S.dana = 6000000; S.target = {saham: 50, etf: 50, emas: 0, btc: 0, rdana: 0, obligasi: 0};
    APP.tab = 'beli'; render(); bbOpenConfirm();
    return {rdn: sdSaldo('adRdn'), us: sdSaldo('adGotrade')};
  });
  await expect(page.locator('#bbc_sd')).toBeChecked();
  await expect(page.locator('#bbc-sd-info')).toContainText('RDN Stockbit −Rp');
  await expect(page.locator('#bbc-sd-info')).toContainText('Gotrade −$');
  await page.getByRole('button', { name: /Simpan ke holding/ }).click();
  const m = await page.evaluate(() => sdMutasi().filter(m => m.ref && m.ref.bb));
  expect(m.map(x => x.akun).sort()).toEqual(['adGotrade', 'adRdn']);
  expect(m.every(x => x.jumlah < 0 && x.jenis === 'beli')).toBe(true);
  expect(await page.evaluate(() => sdSaldo('adRdn'))).toBeLessThan(awal.rdn);
  await page.evaluate(id => bbUndo(id), m[0].ref.bb);
  expect(await page.evaluate(() => [sdSaldo('adRdn'), sdSaldo('adGotrade')])).toEqual([awal.rdn, awal.us]);
  expect(errors).toEqual([]);
});

test('tambah aset dari form memotong saldo, dividen masuk saldo, hapus baris membatalkannya', async ({ page }) => {
  const errors = await bukaDemo(page);
  const awal = await page.evaluate(() => sdSaldo('adRdn'));
  await page.evaluate(() => { APP.tab = 'saham'; render(); openModal('saham'); });
  await expect(page.locator('#mf_sdakun')).toHaveValue('adRdn');
  await page.locator('#mf_kode').fill('TLKM');
  await page.locator('#mf_lot').fill('3');
  await page.locator('#mf_beli').fill('2.800');
  await page.locator('.modal-box').getByRole('button', { name: /Simpan/ }).click();
  expect(await page.evaluate(() => sdSaldo('adRdn'))).toBe(awal - 840000);
  await page.evaluate(() => del('saham', APP.data.saham.length - 1));
  expect(await page.evaluate(() => sdSaldo('adRdn'))).toBe(awal);

  await page.evaluate(() => { APP.tab = 'div'; render(); openModal('divBei'); });
  await page.locator('#mf_saham').fill('BBRI');
  await page.locator('#mf_bruto').fill('100.000');
  await page.locator('.modal-box').getByRole('button', { name: /Simpan/ }).click();
  expect(await page.evaluate(() => sdSaldo('adRdn'))).toBe(awal + 100000);
  await page.evaluate(() => del('divBei', APP.data.divBei.length - 1));
  expect(await page.evaluate(() => sdSaldo('adRdn'))).toBe(awal);
  expect(errors).toEqual([]);
});

test('saldo ikut dihitung di Investasi Bersih, Dashboard, Rekap Harta, dan export', async ({ page }) => {
  const errors = await bukaDemo(page);
  const t = await page.evaluate(() => ({inv: totInvest(), sd: sdTotal(), gh: goalHutangTotal(), ht: htTotalSisa(), net: invBersih()}));
  expect(t.sd).toBeGreaterThan(0);
  expect(t.net).toBeCloseTo(t.inv + t.sd + t.gh - t.ht, 0);
  await keMenu(page, 'dash');
  await expect(page.locator('main')).toContainText('investasi + saldo + goal hutang − hutang');
  await keMenu(page, 'spt');
  await expect(page.locator('.sp-rk tr', { hasText: 'RDN Stockbit' })).toHaveCount(1);
  await expect(page.locator('main')).toContainText('Saldo sekuritas (uang di RDN / broker)');
  const rows = await page.evaluate(() => EXPORT_SECTIONS.find(s => s.id === 'saldo').rows());
  expect(rows[0]).toEqual(['Akun', 'Mata uang', 'Saldo', 'Saldo (Rp)', 'Otomatis untuk']);
  expect(rows.some(r => r[0] === 'RDN Stockbit')).toBe(true);
  expect(errors).toEqual([]);
});

test('di iPhone semua isian berhuruf 16px supaya Safari tidak memperbesar halaman saat isian disentuh', async ({ page }) => {
  await bukaDemo(page);
  // aturan khusus iOS ada di @supports (-webkit-touch-callout:none) yang tidak aktif di Chromium, jadi dicek lewat CSSOM
  const r = await page.evaluate(() => {
    for (const sh of document.styleSheets) for (const rule of sh.cssRules) {
      if (rule instanceof CSSSupportsRule && rule.conditionText.includes('touch-callout')) {
        for (const x of rule.cssRules) if (/\binput\b/.test(x.selectorText) && /\bselect\b/.test(x.selectorText)) {
          return {size: x.style.fontSize, pr: x.style.getPropertyPriority('font-size'), sel: x.selectorText};
        }
      }
    }
    return null;
  });
  expect(r).not.toBeNull();
  expect(r.size).toBe('16px');
  expect(r.pr).toBe('important');
  expect(r.sel).toContain('textarea');
  expect(r.sel).toContain(':not([type="checkbox"])');
});

test('penjualan sebelum ada saldo bisa dimasukkan ke saldo tanpa saldo jadi dobel, dan bisa dilepas lagi', async ({ page }) => {
  const errors = await bukaDemo(page);
  // SOXL dijual tanpa saldo (seperti sebelum menu Saldo ada)
  await page.evaluate(() => {
    APP.data.etf.push({ tgl: '2026-12-01', kode: 'SOXL', unit: 1.309336967, beli: 38, now: 40, posisi: 'hold', ket: '' });
    APP.tab = 'etf'; render();
    jlOpen('etf', APP.data.etf.findIndex(x => x.kode === 'SOXL'));
  });
  await page.getByRole('button', { name: /Jual semua/ }).click();
  await page.locator('#jl_h').fill('40');
  await page.locator('#jl_net').fill('52,13');
  await page.locator('#jl_net').dispatchEvent('input');
  await page.locator('#jl_akun').selectOption('');
  await page.getByRole('button', { name: 'Simpan penjualan' }).click();
  const jualId = await page.evaluate(() => APP.data.jual[APP.data.jual.length - 1].id);
  // lalu akun PLUANG dibuat dengan saldo yang sudah termasuk hasil jual itu
  const aid = await page.evaluate(() => {
    APP.data.saldo.akun.push({ id: 'aPl', nama: 'PLUANG', cur: 'USD', kelas: [] });
    sdTambah('aPl', 'awal', 64.38, 'USD', '', null, bbToday());
    APP.tab = 'saldo'; render(); return 'aPl';
  });
  await expect(page.locator('.sd-jl-lama')).toContainText('SOXL');
  await page.locator('.sd-jl-lama').getByRole('button', { name: 'Masukkan ke saldo' }).click();
  await page.locator('#sdl_akun').selectOption(aid);
  await expect(page.locator('#sdl_awal')).toBeChecked();
  await expect(page.locator('#sdl-prev')).toContainText('(tetap)');
  await page.locator('.modal-box').getByRole('button', { name: 'Simpan' }).click();
  const m = await page.evaluate(id => sdMutasi().filter(x => x.akun === id).map(x => [x.jenis, x.jumlah]), aid);
  expect(m).toEqual([['awal', 12.25], ['jual', 52.13]]);
  expect(await page.evaluate(id => sdSaldo(id), aid)).toBe(64.38);
  await expect(page.locator('.sd-jl-lama')).toHaveCount(0);
  await page.evaluate(() => { APP.tab = 'jual'; render(); });
  await expect(page.locator('main')).toContainText('→ saldo PLUANG');
  await page.evaluate(id => sdLinkLepas(id), jualId);
  const m2 = await page.evaluate(id => sdMutasi().filter(x => x.akun === id).map(x => [x.jenis, x.jumlah]), aid);
  expect(m2).toEqual([['awal', 64.38]]);
  expect(await page.evaluate(id => !APP.data.jual.find(s => s.id === id).akun, jualId)).toBe(true);
  expect(errors).toEqual([]);
});

test('goal untuk bayar hutang ikut dihitung di Investasi Bersih, maksimal sebesar sisa hutangnya', async ({ page }) => {
  const errors = await bukaDemo(page);
  const t = await page.evaluate(() => {
    const kpr = htFind('hdemo1'), adik = htFind('hdemo2');
    return {g: goalHutangTotal(), kpr: htGoalAda(kpr), sisa2: htSisa(adik), ada2: htGoalAda(adik), net: invBersih(), inv: totInvest() + sdTotal(), hut: htTotalSisa()};
  });
  expect(t.kpr).toBe(12500000);
  expect(t.g).toBe(t.kpr + Math.min(t.ada2, t.sisa2));
  expect(Math.abs(t.net - (t.inv + t.g - t.hut))).toBeLessThanOrEqual(1);
  // goal lebih besar dari sisa hutang hanya dihitung sebesar sisa hutangnya
  const lebih = await page.evaluate(() => { const g = APP.data.goals.find(x => x.hutang === 'hdemo2'); g.terkumpul = 5000000; return [htGoalDana(htFind('hdemo2')), htSisa(htFind('hdemo2'))]; });
  expect(lebih[0]).toBe(lebih[1]);
  // tambah goal baru lewat form, ditautkan ke KPR
  await page.evaluate(() => { APP.data.goals.find(x => x.hutang === 'hdemo2').terkumpul = 900000; APP.tab = 'dana'; render(); openModal('goals'); });
  await page.locator('#mf_nama').fill('Rumah (krom bank)');
  await page.locator('#mf_target').fill('50.000.000');
  await page.locator('#mf_terkumpul').fill('18.908.688');
  await page.locator('#mf_untuk').selectOption('hdemo1');
  await page.locator('.modal-box').getByRole('button', { name: /Simpan/ }).click();
  expect(await page.evaluate(() => htGoalAda(htFind('hdemo1')))).toBe(12500000 + 18908688);
  await expect(page.locator('.goal-card', { hasText: 'Rumah (krom bank)' })).toContainText('untuk KPR Rumah');
  await page.evaluate(() => { APP.tab = 'spt'; render(); });
  await expect(page.locator('.sp-net')).toContainText('Goal untuk bayar utang');
  expect(errors).toEqual([]);
});

test('pelunasan KPR bisa diambil dari beberapa goal; Investasi Bersih tetap, batal mengembalikan goal', async ({ page }) => {
  const errors = await bukaDemo(page);
  const awal = await page.evaluate(() => {
    APP.data.goals.push({ nama: 'Rumah (krom bank)', target: 50000000, deadline: '2027', terkumpul: 18908688, untuk: 'hdemo1' });
    APP.tab = 'hutang'; render(); htOpenPay('hdemo1'); htPayJenis('pelunasan');
    return {net: invBersih(), sisa: htSisa(htFind('hdemo1'))};
  });
  await expect(page.locator('.htp-goal')).toHaveCount(2);
  await page.locator('#htp_nom').fill('20000000');
  await page.locator('#htp_nom').dispatchEvent('input');
  await expect(page.locator('#htp-prev')).toContainText('Dari Goal');
  await page.getByRole('button', { name: 'Simpan pembayaran' }).click();
  const r = await page.evaluate(() => ({net: invBersih(), sisa: htSisa(htFind('hdemo1')), goals: htFind('hdemo1').riwayat.slice(-1)[0].goals,
    isi: APP.data.goals.filter(g => g.untuk === 'hdemo1').map(g => g.terkumpul)}));
  expect(r.sisa).toBe(awal.sisa - 20000000);
  expect(Math.abs(r.net - awal.net)).toBeLessThanOrEqual(1);
  expect(r.goals).toEqual([{ nama: 'Pelunasan KPR (tabungan bank)', amt: 12500000 }, { nama: 'Rumah (krom bank)', amt: 7500000 }]);
  expect(r.isi).toEqual([0, 11408688]);
  await page.evaluate(() => htUndo('hdemo1'));
  expect(await page.evaluate(() => APP.data.goals.filter(g => g.untuk === 'hdemo1').map(g => g.terkumpul))).toEqual([12500000, 18908688]);
  expect(errors).toEqual([]);
});

test('Rekap Harta dikelompokkan seperti tabel SPT, dana khusus dirinci per goal, filter dan total tetap sama', async ({ page }) => {
  const errors = await bukaDemo(page);
  await page.evaluate(() => { APP.tab = 'spt'; render(); });
  const grup = await page.locator('.sp-rk .sp-g').allTextContents();
  expect(grup.map(x => x.toLowerCase())).toEqual(['kas & setara kas', 'investasi / sekuritas', 'harta lainnya', 'dana khusus']);
  // total harta = semua aset + saldo + dana darurat + goals (sama seperti sebelum dikelompokkan)
  const t = await page.evaluate(() => ({ harap: Rp(Math.round(totInvest() + sdTotal() + tDana() + APP.data.goals.reduce((a, g) => a + (+g.terkumpul || 0), 0))),
    tampil: document.querySelector('.sp-rk tfoot .c-n').textContent }));
  expect(t.tampil).toBe(t.harap);
  await expect(page.locator('.sp-rk tr', { hasText: 'Pelunasan KPR (tabungan bank)' })).toContainText('untuk KPR Rumah');
  await expect(page.locator('.sp-rk tr', { hasText: 'Aset kripto' })).toHaveCount(1);
  await page.locator('.sp-chip', { hasText: 'Dana khusus' }).click();
  await expect(page.locator('.sp-rk .sp-g')).toHaveCount(1);
  await expect(page.locator('.sp-rk tfoot')).toContainText('TOTAL DANA KHUSUS');
  await page.locator('.sp-chip', { hasText: 'USD' }).click();
  await expect(page.locator('.sp-rk tr.sp-it')).toHaveCount(2);
  await page.locator('.sp-chip', { hasText: 'Semua' }).click();
  await expect(page.locator('.sp-rk .sp-g')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('batas konsentrasi: kedua kotak isian sejajar di laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await bukaDemo(page);
  await page.evaluate(() => { APP.tab = 'setting'; render(); });
  const a = await page.locator('#bt_saham').boundingBox(), b = await page.locator('#bt_sektor').boundingBox();
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  expect(Math.abs(a.height - b.height)).toBeLessThan(1);
});

test('halaman masuk: label mengambang naik saat kotak diisi, tombol mata menampilkan password', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/');
  const label = page.locator('label[for="login-email"]');
  await expect(label).toBeVisible();
  const atas0 = (await label.boundingBox()).y;
  await page.fill('#login-email', 'tes@contoh.id');
  await page.locator('#login-pass').focus();
  await page.waitForTimeout(300);
  const atas1 = (await label.boundingBox()).y;
  expect(atas1).toBeLessThan(atas0 - 4);
  await page.fill('#login-pass', 'rahasia123');
  await page.locator('.fl-pw .fl-mata').first().click();
  await expect(page.locator('#login-pass')).toHaveAttribute('type', 'text');
  await expect(page.locator('.fl-pw .fl-mata').first()).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.fl-pw .fl-mata').first().click();
  await expect(page.locator('#login-pass')).toHaveAttribute('type', 'password');
  expect(errors).toEqual([]);
});

test('halaman masuk tetap tampil walau SDK Firebase gagal dimuat (tanpa error)', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(/gstatic\.com|firebase/, r => r.abort());
  await page.goto('/');
  await expect(page.locator('.login-card')).toBeVisible({ timeout: 10000 });
  expect(errors).toEqual([]);
});

test('penanda menu samping bergeser memanjang ke menu baru dan menempel pas di menu aktif', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors = await bukaDemo(page);
  await page.evaluate(() => { setMotion(true); APP.tab = 'saham'; render(); });
  await page.waitForTimeout(300);
  await page.locator('.sb-scroll .sb-item[data-tab="dana"]').click();
  await expect(page.locator('.sb-ind')).toHaveClass(/geser/);
  await expect(page.locator('.sb-ind')).not.toHaveClass(/geser/, { timeout: 3000 });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const i = document.querySelector('.sb-ind').getBoundingClientRect(), a = document.querySelector('.sb-scroll .sb-item.active');
    return { dy: Math.abs(i.top - a.getBoundingClientRect().top), tab: a.dataset.tab, bg: getComputedStyle(a).backgroundColor, ind: getComputedStyle(document.querySelector('.sb-ind')).backgroundImage };
  });
  expect(r.tab).toBe('dana');
  expect(r.dy).toBeLessThan(1);
  expect(r.bg).toBe('rgba(0, 0, 0, 0)');
  expect(r.ind).toContain('linear-gradient');
  expect(errors).toEqual([]);
});

test('pindah satu menu: penanda tidak terlempar lewat atau mundur di layar, regangan kecil', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors = await bukaDemo(page);
  await page.evaluate(() => { setMotion(true); APP.tab = 'dana'; render(); });
  await page.waitForTimeout(900);
  for (const [dari, ke] of [['dana', 'hutang'], ['hutang', 'dana']]) {
    if (dari !== 'dana') { await page.evaluate(d => setTab(d), dari); await page.waitForTimeout(900); }
    await page.evaluate(() => {
      window._log = []; const t0 = performance.now();
      (function f() {
        const i = document.querySelector('.sb-ind');
        if (i) { const r = i.getBoundingClientRect(); const sc = getComputedStyle(i).scale; window._log.push([r.top + r.height / 2, sc && sc !== 'none' ? (sc.split(' ')[1] || sc) : '1']); }
        if (performance.now() - t0 < 800) requestAnimationFrame(f);
      })();
    });
    await page.locator(`.sb-scroll .sb-item[data-tab="${ke}"]`).click();
    await page.waitForTimeout(950);
    const h = await page.evaluate(k => {
      const a = document.querySelector(`.sb-scroll .sb-item[data-tab="${k}"]`).getBoundingClientRect();
      return { log: window._log, tg: a.top + a.height / 2 };
    }, ke);
    const awal = h.log[0][0], arah = Math.sign(h.tg - awal);
    const lewat = Math.max(...h.log.map(x => arah * (x[0] - h.tg)));
    const mundur = Math.max(...h.log.map(x => -arah * (x[0] - awal)));
    expect(lewat).toBeLessThan(3);
    expect(mundur).toBeLessThan(2);
    const sy = h.log.map(x => parseFloat(x[1])).filter(v => v > 0);
    expect(Math.max(...sy)).toBeLessThan(1.05);
  }
  expect(errors).toEqual([]);
});


test('dividen US: isi net dari broker, bruto & pajak AS 15% dihitung, saldo bertambah sebesar net', async ({ page }) => {
  const errors = await bukaDemo(page);
  const awal = await page.evaluate(() => sdSaldo('adGotrade'));
  await page.evaluate(() => { APP.tab = 'div'; render(); openModal('divEtf'); });
  await expect(page.locator('#mf_ppct')).toHaveValue('15');
  await page.locator('#mf_kode').fill('VEA');
  await page.locator('#mf_net').pressSequentially('7,89');
  await expect(page.locator('#mf_bruto')).toHaveValue('9,28');
  await expect(page.locator('#dv-us-prev')).toContainText('pajak AS $1,39');
  await expect(page.locator('#mf_sdakun')).toHaveValue('adGotrade');
  await page.locator('.modal-box').getByRole('button', { name: /Simpan/ }).click();
  const r = await page.evaluate(() => { const d = APP.data.divEtf[APP.data.divEtf.length - 1]; return { bruto: d.bruto, pajak: d.pajak, tarif: d.tarif, net: divUsNet(d), saldo: sdSaldo('adGotrade') }; });
  expect(r).toEqual({ bruto: 9.28, pajak: 1.39, tarif: 15, net: 7.89, saldo: Math.round((awal + 7.89) * 100) / 100 });
  // tabel: kolom Pajak AS + Net, tidak ada lagi Pajak 30%
  await expect(page.locator('main')).not.toContainText('Pajak 30%');
  await expect(page.locator('main thead', { hasText: 'Pajak AS' })).toContainText('Net USD');
  // dari bruto ke net
  await page.evaluate(() => openModal('divEtf'));
  await page.locator('#mf_bruto').pressSequentially('6,55');
  await expect(page.locator('#mf_net')).toHaveValue('5,57');
  await page.locator('.modal-box').getByRole('button', { name: 'Batal' }).click();
  await page.evaluate(() => del('divEtf', APP.data.divEtf.length - 1));
  expect(await page.evaluate(() => sdSaldo('adGotrade'))).toBeCloseTo(awal, 2);
  expect(errors).toEqual([]);
});

test('perapian dividen lama: US dibaca net (pajak 15%), BEI penuh, saldo tertaut disamakan, sekali saja', async ({ page }) => {
  const errors = await bukaDemo(page);
  const r = await page.evaluate(() => {
    const D = { divEtf: [{ tgl: '2026-12-02', kode: 'JEPQ', bruto: 0.65, sid: 'x1' }, { tgl: '2026-12-20', kode: 'VWO', bruto: 5.57, sid: 'x2' }, { tgl: '2026-12-23', kode: 'VEA', bruto: 7.89 }],
      divBei: [{ tgl: '2026-06-10', saham: 'BBRI', bruto: 100000, sid: 'x3' }],
      saldo: { akun: [{ id: 'pl', nama: 'PLUANG', cur: 'USD' }, { id: 'rdn', nama: 'RDN', cur: 'IDR' }], mutasi: [
        { id: 'x1', akun: 'pl', jenis: 'dividen', jumlah: 0.46 }, { id: 'x2', akun: 'pl', jenis: 'dividen', jumlah: 3.9 }, { id: 'x3', akun: 'rdn', jenis: 'dividen', jumlah: 90000 }] } };
    const pertama = divRapikan(D), kedua = divRapikan(D);
    return { pertama, kedua, us: D.divEtf.map(x => [x.kode, x.bruto, x.pajak, x.tarif, divUsNet(x)]), mut: D.saldo.mutasi.map(m => m.jumlah), info: D.divRapi,
      kosong: divRapikan(JSON.parse(JSON.stringify(DEFAULT_DATA))) };
  });
  expect(r.pertama).toBe(true);
  expect(r.kedua).toBe(false);
  expect(r.kosong).toBe(false);
  expect(r.us).toEqual([['JEPQ', 0.76, 0.11, 15, 0.65], ['VWO', 6.55, 0.98, 15, 5.57], ['VEA', 9.28, 1.39, 15, 7.89]]);
  expect(r.mut).toEqual([0.65, 5.57, 100000]);
  expect(r.info.saldo).toEqual({ pl: 1.86, rdn: 10000 });
  // catatan tampil di Dividen & Saldo lalu bisa ditutup
  await page.evaluate(() => { const D = APP.data; delete D.divVer; D.divEtf = [{ tgl: '2026-12-23', kode: 'VEA', bruto: 7.89, sid: 'xv' }];
    sdData().mutasi.push({ id: 'xv', tgl: '2026-12-23', akun: 'adGotrade', jenis: 'dividen', jumlah: 5.52 }); divRapikan(D); APP.tab = 'div'; render(); });
  await expect(page.locator('.dv-rapi')).toContainText('1 dividen US lama dibaca sebagai net');
  await keMenu(page, 'saldo');
  await expect(page.locator('.dv-rapi')).toContainText('Gotrade +$2,37');
  await page.locator('.dv-rapi').getByRole('button', { name: 'Mengerti' }).click();
  await expect(page.locator('.dv-rapi')).toHaveCount(0);
  expect(await page.evaluate(() => APP.data.divRapi)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('pulihkan backup lama: dividen US ikut dirapikan', async ({ page }) => {
  const errors = await bukaDemo(page);
  const r = await page.evaluate(() => {
    APP.restore = { nama: 'lama.json', data: { divEtf: [{ tgl: '2026-12-23', kode: 'VEA', bruto: 7.89 }], divBei: [] } };
    bkUnduhFile = () => {};
    bkTerapkan();
    const d = APP.data.divEtf[0];
    return [d.bruto, d.pajak, divUsNet(d), APP.data.divVer];
  });
  expect(r).toEqual([9.28, 1.39, 7.89, 2]);
  expect(errors).toEqual([]);
});

test('pendapatan dividen Dashboard & export: tahun berjalan saja, BEI penuh, US net', async ({ page }) => {
  const errors = await bukaDemo(page);
  const r = await page.evaluate(() => {
    const y = new Date().getFullYear(), k = APP.data.kurs || 17800;
    APP.data.divBei = [{ tgl: `${y}-03-01`, saham: 'BBCA', bruto: 200000 }, { tgl: `${y - 1}-03-01`, saham: 'BBCA', bruto: 999000 }];
    APP.data.divEtf = [{ tgl: `${y}-03-01`, kode: 'VEA', bruto: 9.28, pajak: 1.39, tarif: 15 }, { tgl: `${y - 1}-03-01`, kode: 'VEA', bruto: 50, pajak: 7.5 }];
    const ex = EXPORT_SECTIONS.find(x => x.id === 'divEtf').rows();
    return { bei: tDivBei(), us: R(tDivEtf()), harap: R(7.89 * k), head: ex[0], total: ex[ex.length - 1] };
  });
  expect(r.bei).toBe(200000);
  expect(r.us).toBe(r.harap);
  expect(r.head).toEqual(['Tanggal', 'Kode', 'Bruto (USD)', 'Pajak AS (USD)', 'Net (USD)', 'Net (IDR)', 'Keterangan']);
  expect(r.total.slice(2, 5)).toEqual(['59.28', '8.89', '50.39']);
  expect(errors).toEqual([]);
});

test('catatan terbaru di atas: tabel dividen & riwayat beli, hapus tetap kena baris yang benar', async ({ page }) => {
  const errors = await bukaDemo(page);
  await page.evaluate(() => {
    const y = new Date().getFullYear();
    APP.data.divEtf = [{ tgl: `${y}-01-05`, kode: 'AAA', bruto: 1, pajak: 0.15, tarif: 15 }, { tgl: `${y}-03-05`, kode: 'CCC', bruto: 3, pajak: 0.45, tarif: 15 },
      { tgl: `${y}-02-05`, kode: 'BBB', bruto: 2, pajak: 0.3, tarif: 15 }, { tgl: `${y}-03-05`, kode: 'DDD', bruto: 4, pajak: 0.6, tarif: 15 }];
    APP.divFilter = { preset: 'custom', from: `${y}-01-01`, to: `${y}-12-31` };
    APP.tab = 'div'; render();
  });
  const usTbody = page.locator('table:has(th:text("Pajak AS")) tbody');
  const kode = () => usTbody.locator('tr td:nth-child(2)').allTextContents();
  expect(await kode()).toEqual(['DDD', 'CCC', 'BBB', 'AAA']);
  // hapus baris paling atas (DDD) lewat tombolnya
  await usTbody.locator('tr').first().locator('button').click();
  expect(await kode()).toEqual(['CCC', 'BBB', 'AAA']);
  expect(await page.evaluate(() => APP.data.divEtf.map(d => d.kode))).toEqual(['AAA', 'CCC', 'BBB']);
  // riwayat beli: terbaru di atas
  const tgl = await page.evaluate(() => {
    const y = new Date().getFullYear();
    APP.data.etf[0].log = [{ tgl: `${y}-01-10`, q: 1, h: 10, awal: 1 }, { tgl: `${y}-03-10`, q: 1, h: 12 }, { tgl: `${y}-02-10`, q: 1, h: 11 }];
    hbOpen('etf', 0);
    return [...document.querySelectorAll('.hb-log tbody tr td:first-child')].map(td => td.textContent);
  });
  expect(tgl).toEqual(await page.evaluate(() => { const y = new Date().getFullYear(); return [`${y}-03-10`, `${y}-02-10`, `${y}-01-10`].map(tglID); }));
  expect(errors).toEqual([]);
});

test('harga US: ETF UCITS diambil dari bursa London (USD), kode salah ketik dapat saran + ganti sekali klik', async ({ page }) => {
  const errors = await bukaDemo(page);
  const harga = { 'CSPX.L': [792.88, 'USD', 'iShares Core S&P 500 UCITS ETF USD (Acc)'], 'CSP1.L': [61000, 'GBp', 'iShares (GBp)'] };
  await page.route(/workers\.dev/, route => {
    const u = new URL(route.request().url()), inner = u.searchParams.get('url');
    const sym = inner ? decodeURIComponent(new URL(inner).pathname.split('/').pop()) : null;
    if (!sym) return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    const h = harga[sym] || (/^[A-Z]{2,4}$/.test(sym) && !['CPSX', 'CSPX', 'PCSX', 'CPXS'].includes(sym) ? [100, 'USD', sym] : null);
    if (!h) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ chart: { result: null, error: { code: 'Not Found' } } }) });
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: h[0], currency: h[1], longName: h[2] } }] } }) });
  });
  await page.evaluate(() => {
    APP.data.etf.push({ tgl: '2026-12-23', kode: 'CPSX', unit: 0.05, beli: 825.9, now: 792.88, posisi: 'hold', ket: '' });
    const S = bbState(); S.porsi['etf:CPSX'] = 40;
    APP.tab = 'etf'; render();
  });
  await page.locator('#btnUpdateEtf').click();
  await expect(page.locator('#updateStatusEtf')).toContainText('Gagal: CPSX', { timeout: 20000 });
  const saran = page.locator('.etf-saran');
  await expect(saran).toContainText('Mungkin maksudnya CSPX');
  await expect(saran).toContainText('bursa London, USD');
  await page.evaluate(() => { window.confirm = () => true; });
  await saran.getByRole('button', { name: 'Ganti ke CSPX' }).click();
  const r = await page.evaluate(() => ({ kode: APP.data.etf.filter(x => /CSPX|CPSX/.test(x.kode)).map(x => [x.kode, x.now]), porsi: [APP.data.beliBulanan.porsi['etf:CSPX'], APP.data.beliBulanan.porsi['etf:CPSX']] }));
  expect(r.kode).toEqual([['CSPX', 792.88]]);
  expect(r.porsi).toEqual([40, undefined]);
  await expect(page.locator('.etf-saran')).toHaveCount(0);
  // update berikutnya: CSPX langsung terbaca dari bursa London
  await page.evaluate(() => { APP.data.etf.find(x => x.kode === 'CSPX').now = 1; });
  await page.locator('#btnUpdateEtf').click();
  await expect(page.locator('#updateStatusEtf')).toContainText('berhasil diupdate', { timeout: 20000 });
  await expect(page.locator('#updateStatusEtf')).not.toContainText('Gagal');
  expect(await page.evaluate(() => APP.data.etf.find(x => x.kode === 'CSPX').now)).toBe(792.88);
  // harga London bukan USD tidak dipakai
  expect(await page.evaluate(() => fetchHargaEtf('CSP1'))).toBeNull();
  expect(errors).toEqual([]);
});

test('compounding: Hitung Otomatis tidak memperpanjang data < 1 tahun, memakai Perkembangan kalau ≥ 12 bulan', async ({ page }) => {
  const errors = await bukaDemo(page);
  // aset baru ±4 bulan, Perkembangan < 12 bulan → return tidak diisi
  const r1 = await page.evaluate(() => {
    const t = ymd(new Date(Date.now() - 120 * 864e5));
    ['saham', 'etf', 'emas', 'btc', 'obligasi'].forEach(k => (APP.data[k] || []).forEach(r => { r.tgl = t; }));
    APP.data.snapshot = (APP.data.snapshot || []).slice(-3);
    APP.data.compound = { modalAwal: 67829192, kontribusi: 3500000, returnPct: 5, tahun: 3 };
    APP.tab = 'compound'; render(); autoReturnCompound();
    return [APP.data.compound.returnPct, APP.compoundAutoMsg];
  });
  expect(r1[0]).toBe(5);
  expect(r1[1]).toContain('Return tidak diisi');
  // Perkembangan 13 bulan, nilai naik 1% per bulan tanpa setoran → 12,7% per tahun
  const r2 = await page.evaluate(() => {
    const now = ymNow(), S = [];
    for (let j = 12; j >= 0; j--) { const d = ymAdd(now.y, now.m, -j); S.push({ bln: `${d.y}-${String(d.m).padStart(2, '0')}`, nilai: Math.round(1e8 * Math.pow(1.01, 12 - j)), modal: 1e8, manual: true }); }
    APP.data.snapshot = S; APP.data.divBei = []; APP.data.divEtf = []; APP.data.jual = [];
    autoReturnCompound();
    return [APP.data.compound.returnPct, APP.compoundAutoMsg];
  });
  expect(r2[0]).toBe(12.7);
  expect(r2[1]).toContain('selama 12 bulan di Perkembangan');
  // grafik: skala ikut total disetor walau return negatif (garis setoran tidak terpotong)
  await page.evaluate(() => { APP.data.compound.returnPct = -33.4; APP.compoundAutoMsg = null; render(); });
  await expect(page.locator('main')).toContainText('turun 33,4% setiap tahun');
  const ax = await page.locator('svg[viewBox="0 0 600 220"] text').allTextContents();
  expect(ax).toContain('193,8jt');
  expect(errors).toEqual([]);
});

test('compounding: skenario pesimis/moderat/optimis dari data pasar (lonjakan data rusak dibuang)', async ({ page }) => {
  const errors = await bukaDemo(page);
  // data tiruan 10 tahun: IHSG datar, VT naik 1%/bulan, kurs 15.000 dengan satu bulan rusak (1,35)
  const ts = [], start = Date.UTC(2017, 0, 1);
  for (let i = 0; i <= 119; i++) ts.push(Math.floor(new Date(Date.UTC(2017, i, 1)).getTime() / 1000));
  const seri = { '^JKSE': ts.map(() => 5000), '^GSPC': ts.map((_, i) => 2000 * Math.pow(1.008, i)), 'IDR=X': ts.map((_, i) => i === 7 ? 1.35 : 15000), 'VT': ts.map((_, i) => 60 * Math.pow(1.01, i)) };
  await page.route(/workers\.dev/, route => {
    const inner = new URL(route.request().url()).searchParams.get('url');
    const sym = inner ? decodeURIComponent(new URL(inner).pathname.split('/').pop()) : null, c = seri[sym];
    if (!c) return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ chart: { result: [{ meta: {}, timestamp: ts, indicators: { quote: [{ close: c }], adjclose: [{ adjclose: c }] } }] } }) });
  });
  await page.evaluate(() => { APP.idx = null; APP.data.compound = { modalAwal: 1e8, kontribusi: 1e6, returnPct: 0, tahun: 3 }; APP.tab = 'compound'; render(); });
  await expect(page.locator('.cp-sk-o')).toHaveCount(3, { timeout: 15000 });
  const S = await page.evaluate(() => { const S = compSkenario(); return { w: S.w, us: S.us, ihsg: S.ihsg, m: S.moderat, p: S.pesimis, o: S.optimis }; });
  expect(S.us).toBeCloseTo(Math.pow(1.01, 12) - 1, 4);
  expect(S.ihsg).toBeCloseTo(0, 6);
  const harap = Math.pow(1 + (1 - S.w) * 0.01, 12) - 1;
  expect(S.m).toBeCloseTo(harap, 4);
  expect(S.p).toBeCloseTo(harap, 4);
  expect(S.o).toBeCloseTo(harap, 4);
  await page.locator('.cp-sk-o', { hasText: 'Moderat' }).click();
  expect(await page.evaluate(() => APP.data.compound.returnPct)).toBe(Math.round(harap * 1000) / 10);
  await expect(page.locator('.cp-sk-o', { hasText: 'Moderat' })).toHaveClass(/\bon\b/);
  await expect(page.locator('.cp-sk')).toContainText('porsi Saham BEI');
  expect(errors).toEqual([]);
});

test('yield portofolio: perkiraan dividen ÷ total investasi, net, tanda data belum setahun, kartu di Dashboard', async ({ page }) => {
  const errors = await bukaDemo(page);
  const P = await page.evaluate(() => { const P = divProyeksi(); return { tot: P.tot, inv: P.inv, yp: P.yp, net: P.net, ypNet: P.ypNet, inv2: totInvest(), baru: P.baru, n: P.rows.length }; });
  expect(P.inv).toBeCloseTo(P.inv2, 0);
  expect(P.yp).toBeCloseTo(P.tot / P.inv, 8);
  expect(P.net).toBeLessThan(P.tot);           // US dipotong pajak AS, BEI penuh
  expect(P.ypNet).toBeCloseTo(P.net / P.inv, 8);
  expect(P.baru).toBeGreaterThan(0);           // dividen demo semua dalam 12 bulan terakhir
  await keMenu(page, 'div');
  await expect(page.locator('.dv-card')).toContainText('Yield portofolio');
  await expect(page.locator('.dv-card')).toContainText('Yield di harga kini');
  await expect(page.locator('.dv-card .dv-baru').first()).toContainText(/data \d+ bln/);
  await keMenu(page, 'dash');
  await expect(page.locator('.mg-rows')).toContainText('Yield portofolio');
  await expect(page.locator('.mg-rows')).toContainText('data belum setahun');
  expect(errors).toEqual([]);
});

for (const [w, h] of [[1180, 820], [1024, 768]]) {
  test(`iPad landscape ${w}px: semua tabel muat tanpa digeser, menu kiri dibuka maupun diciutkan`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await bukaDemo(page);
    const lewat = await page.evaluate(() => {
      const out = [];
      for (const ciut of [false, true]) {
        APP.sidebarCollapsed = ciut;
        for (const t of ['saham', 'etf', 'emas', 'btc', 'rdana', 'obligasi', 'saldo', 'div', 'dana', 'hutang', 'kembang', 'jual', 'spt']) {
          APP.tab = t; render();
          document.querySelectorAll('.table-wrap').forEach(e => { if (e.offsetParent && e.scrollWidth - e.clientWidth > 1) out.push(`${t}${ciut ? ' (ciut)' : ''}: ${e.scrollWidth - e.clientWidth}px`); });
        }
      }
      return out;
    });
    expect(lewat).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('menu ⋯ di Emas & Obligasi (pengganti ✏️ 🗑) membuka Ubah; laptop lebar tetap punya kolom %', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await bukaDemo(page);
  await keMenu(page, 'emas');
  await page.locator('main table tbody tr').first().locator('.row-more').click();
  await expect(page.locator('.row-menu')).toContainText('Ubah');
  await expect(page.locator('.row-menu')).toContainText('Hapus');
  await page.locator('.row-menu button', { hasText: 'Ubah' }).click();
  await expect(page.locator('.modal-box')).toBeVisible();
  await page.locator('.modal-box').getByRole('button', { name: 'Batal' }).click();
  await keMenu(page, 'obligasi');
  await expect(page.locator('main thead')).toContainText('Beli → Jatuh tempo');
  await page.locator('main table tbody tr').first().locator('.row-more').click();
  await page.locator('.row-menu button', { hasText: 'Ubah' }).click();
  await expect(page.locator('.modal-box')).toBeVisible();
  await page.locator('.modal-box').getByRole('button', { name: 'Batal' }).click();
  await keMenu(page, 'saham');
  await expect(page.locator('.rt-saham thead th.c-pct')).toBeVisible();
  await expect(page.locator('.rt-saham tbody .pl-pct').first()).toBeHidden();
  expect(errors).toEqual([]);
});

test('cicilan KPR: isi sisa pokok dari bank, pokok & bunga dihitung sendiri, riwayat menampilkan persennya', async ({ page }) => {
  const errors = await bukaDemo(page);
  await keMenu(page, 'hutang');
  const id = await page.evaluate(() => APP.data.hutang[0].id);
  const sisa0 = await page.evaluate(id => htSisa(htFind(id)), id);
  const sb = sisa0 - 1114044;
  const titik = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  await page.evaluate(id => htOpenPay(id), id);
  await expect(page.locator('#htp_bunga')).toHaveCount(0);
  await page.locator('#htp_bayar').fill('1850000');
  await page.locator('#htp_sisa').fill(titik(sb));
  const prev = page.locator('#htp-prev');
  await expect(prev).toContainText('Rp 1.114.044');
  await expect(prev).toContainText('60,2%');
  await expect(prev).toContainText('Rp 735.956');
  await expect(prev).toContainText('39,8%');
  await expect(prev).toContainText('per tahun');
  await expect(prev).not.toContainText('perkiraan');
  await page.getByRole('button', { name: 'Simpan pembayaran' }).click();
  expect(await page.evaluate(id => htSisa(htFind(id)), id)).toBe(sb);
  expect(await page.evaluate(id => htFind(id).riwayat.slice(-1)[0], id)).toMatchObject({ bayar: 1850000, pokok: 1114044, bunga: 735956, sisaBank: sb });
  const row = page.locator('table.rt-ht tbody tr').first();
  await expect(row.locator('.c-pokok')).toContainText('Rp 1.114.044');
  await expect(row.locator('.c-pokok')).toContainText('60,2%');
  await expect(row.locator('.c-bunga')).toContainText('39,8%');
  await expect(row.locator('.c-sisa')).toContainText(`Rp ${titik(sb)}`);
  await expect(page.locator('.ht-riw-sum')).toContainText('ke pokok');
  const ex = await page.evaluate(() => EXPORT_SECTIONS.find(s => s.id === 'hutang').rows());
  const hd = ex.find(r => r[0] === 'Hutang' && r[1] === 'Tanggal');
  expect(hd).toContain('% ke pokok');
  const last = ex.filter(r => r[4] === 1114044).pop();
  expect(last[hd.indexOf('% ke pokok')]).toBe(60.2);
  expect(last[hd.indexOf('Sisa pokok')]).toBe(sb);
  expect(errors).toEqual([]);
});

test('cicilan KPR: sisa pokok yang tidak masuk akal ditolak, dikosongkan = perkiraan bunga', async ({ page }) => {
  const errors = await bukaDemo(page);
  await keMenu(page, 'hutang');
  const id = await page.evaluate(() => APP.data.hutang[0].id);
  const sisa0 = await page.evaluate(id => htSisa(htFind(id)), id);
  const n0 = await page.evaluate(id => htFind(id).riwayat.length, id);
  await page.evaluate(id => htOpenPay(id), id);
  await page.locator('#htp_bayar').fill('1850000');
  await page.locator('#htp_sisa').fill(String(sisa0 + 5000000));
  await expect(page.locator('#htp-prev')).toContainText('lebih besar dari sisa sebelum bayar');
  await page.getByRole('button', { name: 'Simpan pembayaran' }).click();
  await expect(page.locator('#htp-err')).toBeVisible();
  await page.locator('#htp_sisa').fill(String(sisa0 - 3000000));
  await expect(page.locator('#htp-prev')).toContainText('lebih besar dari yang dibayar');
  await page.locator('#htp_sisa').fill(String(sisa0 - 350000));
  await expect(page.locator('#htp-prev')).toContainText('Jauh dari bunga hutang');
  expect(await page.evaluate(id => htFind(id).riwayat.length, id)).toBe(n0);
  await page.locator('#htp_sisa').fill('');
  await expect(page.locator('#htp-prev')).toContainText('Masih perkiraan');
  await page.getByRole('button', { name: 'Simpan pembayaran' }).click();
  expect(await page.evaluate(id => htFind(id).riwayat.slice(-1)[0].kira, id)).toBe(1);
  await expect(page.locator('table.rt-ht tbody tr').first()).toContainText('bunga perkiraan');
  await page.setViewportSize({ width: 390, height: 844 });
  await keMenu(page, 'hutang');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('table.rt-ht tbody tr')).display)).toBe('grid');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('popup kaca bening seperti folder iPhone: halaman di belakang buram, panel tembus pandang, Berwarna lebih pekat', async ({ page }) => {
  const errors = await bukaDemo(page);
  const baca = () => page.evaluate(() => {
    const o = getComputedStyle(document.querySelector('.modal-overlay')), m = getComputedStyle(document.querySelector('.modal-box'));
    const a = [...m.backgroundImage.matchAll(/rgba\(255, 255, 255, ([\d.]+)\)/g)].map(x => +x[1]);
    return { ob: o.backdropFilter || o.webkitBackdropFilter, mb: m.backdropFilter || m.webkitBackdropFilter, tengah: a[1], r: parseFloat(m.borderTopLeftRadius), sh: m.boxShadow };
  });
  await page.evaluate(() => openModal('saham'));
  let v = await baca();
  expect(v.ob).toContain('blur(');
  expect(v.mb === 'none' || v.mb === '').toBe(true);
  expect(v.tengah).toBeLessThan(0.4);
  expect(v.r).toBeGreaterThanOrEqual(30);
  expect(v.sh).toContain('inset');
  await page.evaluate(() => { closeModal(); APP.data.kaca = 100; render(); openModal('saham'); });
  v = await baca();
  expect(v.tengah).toBeGreaterThan(0.8);
  expect(errors).toEqual([]);
});

test('layar pembuka menampilkan indikator memuat selama sistem login & data akun belum siap', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  let lepas; const tahan = new Promise(r => { lepas = r; });
  await page.route(/firebasejs/, async r => { await tahan; await r.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('.splash-load')).toBeVisible();
  await expect(page.locator('#splash-msg')).toHaveText('Menyiapkan aplikasi…');
  await expect.poll(() => page.evaluate(() => +getComputedStyle(document.querySelector('.splash-load')).opacity), { timeout: 3000 }).toBe(1);
  lepas();
  await expect(page.locator('.login-card')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 5000 });
  expect(errors).toEqual([]);
});

test('data akun gagal dimuat: tidak memakai portofolio kosong, ada Coba lagi; berhasil → Dashboard', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/');
  await expect(page.locator('.login-card')).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => {
    window.__n = 0; window.__set = 0;
    APP.db = { collection: () => ({ doc: () => ({
      get: async () => { window.__n++; await new Promise(r => setTimeout(r, 300)); if (window.__n === 1) throw new Error('offline'); return { exists: true, data: () => getDemoData() }; },
      set: async () => { window.__set++; } }) }) };
    APP.user = { uid: 'tes', email: 'tes@contoh.id', metadata: {}, providerData: [] };
    APP.data = null;
    muatUlang();
  });
  await expect(page.locator('.memuat-spin')).toBeVisible();
  await expect(page.locator('.memuat-row')).toContainText('Memuat data akun');
  await expect(page.locator('.memuat-row')).toContainText('gagal dimuat');
  await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  expect(await page.evaluate(() => APP.data)).toBe(null);
  await page.getByRole('button', { name: 'Coba lagi' }).click();
  await expect(page.locator('.sidebar')).toBeVisible();
  expect(await page.evaluate(() => [window.__n, window.__set, APP.data.saham.length > 0])).toEqual([2, 0, true]);
  expect(errors).toEqual([]);
});

test('tombol hijau tetap hijau: disorot tetikus jadi hijau tua, di HP tidak tertinggal abu-abu setelah disentuh', async ({ browser }) => {
  for (const hp of [false, true]) {
    const ctx = await browser.newContext(hp ? { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    const errors = await bukaDemo(page);
    await page.evaluate(() => { APP.tab = 'emas'; render(); });
    const btn = page.locator('.section-header .btn-success').first();
    const warna = () => btn.evaluate(b => getComputedStyle(b).backgroundColor);
    if (hp) {
      expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(false);
      // iPhone: :hover menempel di tombol yang terakhir disentuh → paksa :hover lewat DevTools, warnanya harus tetap hijau
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
      const { root } = await cdp.send('DOM.getDocument');
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.section-header .btn-success' });
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
      expect(await btn.evaluate(b => b.matches(':hover'))).toBe(true);
      await page.waitForTimeout(300);
      expect(await warna()).toBe('rgb(59, 109, 17)');
      expect(await btn.evaluate(b => getComputedStyle(b).backgroundImage)).toContain('linear-gradient');
    } else {
      expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(true);
      await btn.hover();
      await expect.poll(warna).toBe('rgb(47, 90, 13)');
      await page.mouse.move(5, 500);
      await expect.poll(warna).toBe('rgb(59, 109, 17)');
    }
    expect(errors).toEqual([]);
    await ctx.close();
  }
});

// ── Mode gelap (permintaan Indra 26 Des 2026): Terang / Gelap / Sistem ──
test('mode tampilan: Sistem ikut perangkat langsung tanpa muat ulang; Terang/Gelap tersimpan di akun', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const errors = await bukaDemo(page);
  const mode = () => page.evaluate(() => document.documentElement.getAttribute('data-mode'));
  expect(await mode()).toBe('light');
  await keMenu(page, 'setting');
  await expect(page.locator('.tm-o')).toHaveCount(3);
  await expect(page.locator('.tm-o.on')).toHaveAttribute('data-tema', 'sistem');
  await expect(page.locator('#tm-sys-now')).toHaveText('sekarang terang');
  // perangkat berganti gelap (mis. iPhone gelap otomatis di malam hari): aplikasi ikut tanpa dimuat ulang
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(mode).toBe('dark');
  await expect(page.locator('#tm-sys-now')).toHaveText('sekarang gelap');
  expect(await page.evaluate(() => [getComputedStyle(document.body).color, getComputedStyle(document.documentElement).colorScheme])).toEqual(['rgb(242, 243, 245)', 'dark']);
  // Terang: tetap terang walau perangkat gelap
  await page.locator('.tm-o[data-tema=terang]').click();
  expect(await mode()).toBe('light');
  expect(await page.evaluate(() => APP.data.tema)).toBe('terang');
  await expect(page.locator('.tm-o.on')).toHaveAttribute('data-tema', 'terang');
  await expect(page.locator('.tm-o[data-tema=terang]')).toHaveAttribute('aria-checked', 'true');
  // Gelap: tetap gelap walau perangkat terang
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('.tm-o[data-tema=gelap]').click();
  expect(await mode()).toBe('dark');
  await page.locator('.tm-o[data-tema=sistem]').click();
  expect(await mode()).toBe('light');
  expect(await page.evaluate(() => 'tema' in APP.data)).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('pt_tema'))).toBe(null); // Mode Demo tidak meninggalkan petunjuk

  // akun login (database diganti tiruan): pilihan tersimpan di dokumen akun + petunjuk untuk layar memuat berikutnya
  await page.evaluate(() => {
    window.__saved = null;
    APP.db = { collection: () => ({ doc: () => ({ set: async d => { window.__saved = JSON.parse(JSON.stringify(d)); } }) }) };
    APP.demo = false;
    APP.user = { uid: 'tes', email: 'tes@contoh.id', metadata: {}, providerData: [] };
    APP.data = JSON.parse(JSON.stringify(DEFAULT_DATA));
    APP.tab = 'setting';
    render();
  });
  await page.locator('.tm-o[data-tema=gelap]').click();
  await page.waitForFunction(() => window.__saved && window.__saved.tema === 'gelap');
  expect(await mode()).toBe('dark');
  expect(await page.evaluate(() => localStorage.getItem('pt_tema'))).toBe('gelap');
  // keluar akun → halaman masuk mengikuti perangkat, petunjuk dihapus
  await page.evaluate(() => { APP.user = null; APP.data = null; render(); });
  expect(await mode()).toBe('light');
  expect(await page.evaluate(() => localStorage.getItem('pt_tema'))).toBe(null);
  expect(errors).toEqual([]);
});

test('mode gelap sejak layar pembuka: petunjuk akun & tampilan perangkat dipasang sebelum aplikasi dimuat', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  let lepas; const tahan = new Promise(r => { lepas = r; });
  await page.route(/firebasejs/, async r => { await tahan; await r.continue(); });
  // SDK ditahan sejak halaman pertama supaya aplikasi belum sempat menghapus petunjuk
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('.splash')).toHaveCount(1);
  await page.evaluate(() => localStorage.setItem('pt_tema', 'gelap'));
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('.splash-load')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-mode'))).toBe('dark');
  lepas();
  await expect(page.locator('.login-card')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 5000 });
  // belum login → ikut perangkat (di sini terang) dan petunjuk akun dihapus
  expect(await page.evaluate(() => [document.documentElement.getAttribute('data-mode'), localStorage.getItem('pt_tema'), document.querySelector('meta[name="theme-color"]').content])).toEqual(['light', null, '#eef0f6']);
  // perangkat gelap → halaman masuk gelap, warna bilah browser ikut
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(page.locator('.login-card')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 5000 });
  expect(await page.evaluate(() => [document.documentElement.getAttribute('data-mode'), document.querySelector('meta[name="theme-color"]').content])).toEqual(['dark', '#0b0c10']);
  expect(errors).toEqual([]);
});

// teks kontras rendah / kotak terang yang tertinggal di mode gelap (warna yang ditulis langsung, bukan variabel)
const auditGelap = () => {
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]]; };
  const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const blend = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const bgOf = el => { const ch = []; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { ch.push(c); if (c[3] >= .99) break; } } return ch.reverse().reduce((b, c) => blend(c, b), [11, 12, 16, 1]); };
  const out = [];
  for (const el of document.querySelectorAll('#root *')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.closest('.lg-pv,.tm-pv')) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden') continue;
    if (el.matches('.metric-card,.table-wrap,.set-card,.donut-container,.goal-card,.bb-panel,thead th,input:not([type=checkbox]):not([type=radio]):not([type=range]),select,.alert,.modal-box,.row-menu,.login-card') && lum(bgOf(el)) > .08) out.push('kotak terang: ' + el.className + ' ' + s.backgroundColor);
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
    const fg0 = parse(el.tagName === 'text' ? s.fill : s.color); if (!fg0) continue;
    const bg = bgOf(el), fg = fg0[3] < 1 ? blend(fg0, bg) : fg0, a = lum(fg), b = lum(bg);
    const k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (k < 4.5) out.push(`kontras ${k.toFixed(2)}: ${el.tagName} ${el.className} "${el.textContent.trim().slice(0, 30)}"`);
  }
  return out;
};
for (const width of [1280, 390]) {
  test(`mode gelap: semua menu & popup terbaca, tanpa kotak terang (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    const errors = await bukaDemo(page);
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-mode'))).toBe('dark');
    for (const t of TABS) {
      await page.evaluate(t => { APP.tab = t; render(); }, t);
      expect(await page.evaluate(auditGelap), t).toEqual([]);
    }
    for (const [nama, buka] of [['tambah saham', "APP.tab='saham'; render(); openModal('saham')"], ['bayar hutang', "APP.tab='hutang'; render(); htOpenPay(APP.data.hutang[0].id)"], ['jual', "APP.tab='saham'; render(); jlOpen('saham', 0)"], ['export', "openExport()"]]) {
      await page.evaluate(js => { APP.modal = null; APP.htPay = null; APP.jualForm = null; APP.exportOpen = false; render(); window.__buka = js; }, buka);
      await page.evaluate(new Function(buka));
      await expect(page.locator('.modal-overlay')).toHaveCount(1);
      expect(await page.evaluate(auditGelap), nama).toEqual([]);
    }
    // grafik ikut mode: titik & donut memakai warna terang di latar gelap
    await page.evaluate(() => { APP.modal = null; APP.htPay = null; APP.jualForm = null; APP.exportOpen = false; APP.tab = 'dash'; render(); });
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.donut-wrap circle[stroke="var(--c-bei)"]')).stroke)).toBe('rgb(90, 169, 255)');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.donut-wrap circle[stroke="var(--c-bei)"]')).stroke)).toBe('rgb(24, 95, 165)');
    expect(errors).toEqual([]);
  });
}

// ── Titik ribuan otomatis di semua isian angka (permintaan Indra 29 Des 2026) ──
test('titik ribuan otomatis saat mengetik: 40000000 → 40.000.000, kursor tetap, Backspace di titik, hasil terhitung', async ({ page }) => {
  const errors = await bukaDemo(page);
  await keMenu(page, 'compound');
  const inp = page.locator('.form-group:has(label:text("Modal Awal")) input');
  const st = () => inp.evaluate(e => [angkaTampil(e), e.value, e.selectionStart]);
  expect(await inp.getAttribute('data-num')).toBe('rp');
  expect((await st())[0]).toMatch(/^\d{1,3}(\.\d{3})+$/); // nilai awal juga bertitik
  await inp.click(); await inp.evaluate(e => e.select()); await inp.press('Backspace');
  await inp.pressSequentially('40000000');
  expect(await st()).toEqual(['40.000.000', '40000000', 10]);
  await inp.evaluate(e => e.setSelectionRange(3, 3)); await inp.pressSequentially('5');   // sisip di tengah
  expect(await st()).toEqual(['405.000.000', '405000000', 3]);
  await inp.evaluate(e => e.setSelectionRange(4, 4)); await inp.press('Backspace');       // tepat setelah titik
  expect(await st()).toEqual(['40.000.000', '40000000', 2]);
  await inp.press('Delete');                                                              // tepat sebelum titik: angka sesudahnya terhapus
  expect(await st()).toEqual(['4.000.000', '4000000', 3]);                                 // kursor tetap di belakang "4" "0"
  await inp.press('Enter'); await inp.blur();
  await expect.poll(() => page.evaluate(() => APP.data.compound.modalAwal)).toBe(4000000);
  // isian lain di menu yang sama: DCA
  const dca = page.locator('.form-group:has(label:text("Kontribusi Bulanan")) input');
  await dca.click(); await dca.evaluate(e => e.select()); await dca.pressSequentially('1500000');
  expect(await dca.evaluate(e => angkaTampil(e))).toBe('1.500.000');
  expect(errors).toEqual([]);
});

test('titik ribuan: desimal pakai koma, tempel, sel tabel, isian tahun tanpa titik, contoh di placeholder', async ({ page }) => {
  const errors = await bukaDemo(page);
  await keMenu(page, 'compound');
  const ret = page.locator('.form-group:has(label:text("Return")) input');
  expect(await ret.getAttribute('data-num')).toBe('dec');
  await ret.click(); await ret.evaluate(e => e.select()); await ret.press('Backspace');
  await ret.pressSequentially('1234.5');   // titik dari keyboard laptop = desimal di isian desimal
  expect(await ret.evaluate(e => [angkaTampil(e), e.value])).toEqual(['1.234,5', '1234.5']);
  await ret.pressSequentially('.6');       // pemisah desimal kedua diabaikan
  expect(await ret.evaluate(e => [angkaTampil(e), e.value])).toEqual(['1.234,56', '1234.56']);
  await ret.blur();                          // onchange → render; tunggu sebelum pindah kotak
  await expect.poll(() => page.evaluate(() => APP.data.compound.returnPct)).toBe(1234.56);
  const inp = page.locator('.form-group:has(label:text("Modal Awal")) input');
  await inp.fill('Rp 12.500.000');          // tempel dari aplikasi bank
  expect(await inp.evaluate(e => [angkaTampil(e), e.value])).toEqual(['12.500.000', '12500000']);
  await inp.fill('484.000'); expect(await inp.evaluate(e => e.value)).toBe('484000');
  await inp.fill('2,5'); expect(await inp.evaluate(e => [angkaTampil(e), e.value])).toEqual(['2,5', '2.5']);

  // Hutang: tahun mulai tanpa titik, sisa pokok & contoh bertitik, bunga desimal koma
  await page.evaluate(() => { APP.tab = 'hutang'; render(); htOpenEdit(APP.data.hutang[0].id); });
  expect(await page.locator('#hte_th').evaluate(e => [e.dataset.num, angkaTampil(e), e.value])).toEqual(['th', '2022', '2022']);
  expect(await page.locator('#hte_awal').evaluate(e => [angkaTampil(e), e.value, e.placeholder])).toEqual(['96.000.000', '96000000', 'mis. 129.000.000']);
  expect(await page.locator('#hte_bunga').evaluate(e => [angkaTampil(e), e.placeholder])).toEqual(['9,5', 'mis. 10,75']);
  await page.evaluate(() => { APP.htEdit = null; render(); });

  // sel tabel yang diklik untuk diubah (Harga sekarang Saham BEI)
  await keMenu(page, 'saham');
  const cell = page.locator('table.rt-saham button.ce[data-f="now"]').first();
  await cell.click();
  const ci = page.locator('input.ce-in');
  await ci.press('Backspace'); await ci.pressSequentially('12500');
  expect(await ci.evaluate(e => angkaTampil(e))).toBe('12.500');
  await ci.press('Enter');
  expect(await page.evaluate(() => APP.data.saham.some(r => r.now === 12500))).toBe(true);

  // isian yang dibuat lewat kode juga bertitik (popup Jual: jumlah lembar penuh)
  await page.evaluate(() => { jlOpen('saham', 0); });
  await page.evaluate(() => jlSemua());
  expect(await page.locator('#jl_q').evaluate(e => angkaTampil(e) === (+e.value).toLocaleString('id-ID', { maximumFractionDigits: 20 }))).toBe(true);
  expect(errors).toEqual([]);
});

test('data pasar yang datang saat sedang mengetik tidak menghapus ketikan (render ulang ditunda sampai kotak ditinggalkan)', async ({ page }) => {
  let lepas; const tahan = new Promise(r => { lepas = r; });
  await page.route(/workers\.dev/, async route => { await tahan; await route.fulfill({ status: 404, body: '' }); });
  const errors = await bukaDemo(page);
  await page.evaluate(() => { APP.user = APP.user || { uid: 'demo' }; APP.idx = null; APP.idxLoading = false; APP.tab = 'compound'; render(); });
  const inp = page.locator('.form-group:has(label:text("Modal Awal")) input');
  await inp.click(); await inp.evaluate(e => e.select()); await inp.press('Backspace');
  await inp.pressSequentially('400');
  lepas();                                   // data pasar datang di tengah ketikan
  await expect.poll(() => page.evaluate(() => APP.idxLoading)).toBe(false);
  await inp.pressSequentially('00000');
  expect(await inp.evaluate(e => [angkaTampil(e), document.activeElement === e])).toEqual(['40.000.000', true]);
  await inp.blur();
  await expect.poll(() => page.evaluate(() => APP.data.compound.modalAwal)).toBe(40000000);
  await expect.poll(() => page.evaluate(() => APP._renderTunda)).toBe(false);
  expect(errors).toEqual([]);
});

// ── Kalkulator Compounding: jangka waktu Bulan (permintaan Indra 29 Des 2026) ──
test('compounding jangka pendek dalam bulan: 40 jt, 5%/tahun, 6 & 3 bulan → perkiraan return per bulan; Tahun tetap diingat', async ({ page }) => {
  const errors = await bukaDemo(page);
  await page.evaluate(() => { APP.data.compound = { modalAwal: 40000000, kontribusi: 0, returnPct: 5, tahun: 10 }; APP.tab = 'compound'; render(); });
  await expect(page.locator('#cp-akhir')).toHaveText('Rp 65.155.785');   // 10 tahun
  await page.getByRole('button', { name: 'Bulan', exact: true }).click();
  expect(await page.evaluate(() => [APP.data.compound.satuan, APP.data.compound.bulan, APP.data.compound.tahun])).toEqual(['bulan', 6, 10]);
  await expect(page.getByRole('button', { name: 'Bulan', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // 40 jt × (1,05^(6/12) − 1) = 987.803
  await expect(page.locator('#cp-akhir')).toHaveText('Rp 40.987.803');
  await expect(page.locator('#cp-hasil')).toHaveText('Rp 987.803');
  await expect(page.locator('.metric-label', { hasText: 'Nilai Akhir' })).toContainText('Bln 6');
  await expect(page.locator('table.rt-cp tbody tr')).toHaveCount(6);
  await expect(page.locator('table.rt-cp tbody tr').first()).toContainText('Bulan 1');
  await expect(page.locator('table.rt-cp tbody tr').first()).toContainText('Rp 162.965'); // return bulan pertama
  const dur = page.locator('#cp_dur');
  await dur.click({ position: { x: 16, y: 14 } }); await dur.evaluate(e => e.select()); await dur.pressSequentially('3'); await dur.blur();
  await expect(page.locator('#cp-hasil')).toHaveText('Rp 490.889');
  await expect(page.locator('table.rt-cp tbody tr')).toHaveCount(3);
  // grafik mode bulan tidak dimulai dari 0 (kenaikan beberapa bulan tetap terlihat)
  expect(await page.locator('svg text[text-anchor="end"]').first().textContent()).not.toBe('0');
  // kembali ke Tahun: 10 tahun masih ada, bulan tetap diingat
  await page.getByRole('button', { name: 'Tahun', exact: true }).click();
  await expect(page.locator('#cp-akhir')).toHaveText('Rp 65.155.785');
  expect(await page.evaluate(() => ['satuan' in APP.data.compound, APP.data.compound.bulan])).toEqual([false, 3]);
  await expect(page.locator('table.rt-cp tbody tr').first()).toContainText('Tahun 1');
  expect(errors).toEqual([]);
});

// ── Safari: angka bertitik tetap tersimpan (temuan Indra di iPad 29 Des 2026: kontribusi 10 juta → hasil Rp 0) ──
test('angka bertitik tetap tersimpan saat kotak ditinggalkan atau Enter (Safari tidak mengirim change sendiri) @safari', async ({ page }) => {
  const errors = await bukaDemo(page);
  await page.evaluate(() => {
    APP.data.compound = { modalAwal: 0, kontribusi: 0, returnPct: 5, tahun: 10, satuan: 'bulan', bulan: 4 }; APP.tab = 'compound'; render();
    window.__chg = 0; document.addEventListener('change', () => window.__chg++, true);
  });
  const k = page.locator('.form-group:has(label:text("Kontribusi Bulanan")) input');
  await k.click(); await k.evaluate(e => e.select()); await k.pressSequentially('10000000');
  await k.evaluate(e => e.blur());
  await expect.poll(() => page.evaluate(() => APP.data.compound.kontribusi)).toBe(10000000);
  await expect(page.locator('#cp-akhir')).toHaveText('Rp 40.409.076');   // 4 × 10 jt + return
  await expect(page.locator('#cp-hasil')).toHaveText('Rp 409.076');
  expect(await page.evaluate(() => window.__chg)).toBe(1);                // satu kali, tidak dobel di Chrome
  // Enter juga menyimpan
  const m = page.locator('.form-group:has(label:text("Modal Awal")) input');
  await m.click(); await m.evaluate(e => e.select()); await m.pressSequentially('2500000'); await m.press('Enter');
  await expect.poll(() => page.evaluate(() => APP.data.compound.modalAwal)).toBe(2500000);
  // Beli Bulanan: dana bulan ini (onchange) juga tersimpan
  await page.evaluate(() => { APP.tab = 'beli'; render(); });
  const dana = page.locator('.form-group:has(label:text("Dana bulan ini")) input');
  await dana.click(); await dana.evaluate(e => e.select()); await dana.pressSequentially('7500000'); await dana.evaluate(e => e.blur());
  await expect.poll(() => page.evaluate(() => bbState().dana)).toBe(7500000);
  expect(errors).toEqual([]);
});

// ── Compounding: jenis simpanan (Investasi / Deposito / Tabungan / SBN ritel) ──
test('jenis simpanan: deposito, tabungan, SBN dipotong pajak dengan cara hitung masing-masing; Investasi tetap seperti dulu', async ({ page }) => {
  const errors = await bukaDemo(page);
  await page.evaluate(() => { APP.data.compound = { modalAwal: 40000000, kontribusi: 0, returnPct: 5, tahun: 10, satuan: 'bulan', bulan: 6 }; APP.tab = 'compound'; render(); });
  const hasil = page.locator('#cp-hasil'), sub = page.locator('#cp-pajak-sub');
  await expect(page.locator('.cp-jn button.on')).toHaveAttribute('data-jenis', 'invest');
  await expect(hasil).toHaveText('Rp 987.803');
  await expect(page.locator('#cp_pajak')).toHaveCount(0);
  // Deposito (bawaan tenor 1 bulan, ARO): bunga bulanan diputar, pajak 20%
  await page.locator('[data-jenis=deposito]').click();
  expect(await page.evaluate(() => [APP.data.compound.jenis, APP.data.compound.tenor])).toEqual(['deposito', 1]);
  await expect(page.locator('#cp_pajak')).toHaveValue('20');
  await expect(hasil).toHaveText('Rp 806.696');
  await expect(page.locator('.cp-jn button.on')).toHaveText('Deposito');
  // tenor 6 bulan: bunga biasa 40 jt × 5% × 6/12 = 1 jt − pajak 200 rb
  await page.locator('#cp_tenor').selectOption('6');
  await expect(hasil).toHaveText('Rp 800.000');
  await expect(sub).toHaveText('bunga Rp 1.000.000 − pajak Rp 200.000 (20%)');
  await expect(page.locator('table.rt-cp tbody tr').first()).toContainText('belum jatuh tempo');
  // dicairkan: sama untuk satu tenor
  await page.locator('#cp_putar').selectOption('0');
  await expect(hasil).toHaveText('Rp 800.000');
  // pajak bisa diubah
  const pj = page.locator('#cp_pajak');
  await pj.click(); await pj.evaluate(e => e.select()); await pj.pressSequentially('0'); await pj.evaluate(e => e.blur());
  await expect(hasil).toHaveText('Rp 1.000.000');
  // 4 bulan dengan tenor 3: bunga bulan ke-4 belum dibayar → catatan
  await page.evaluate(() => { Object.assign(APP.data.compound, { tenor: 3, bulan: 4, putar: true }); delete APP.data.compound.pajak; render(); });
  await expect(hasil).toHaveText('Rp 400.000');
  await expect(page.locator('.cp-tunda').first()).toContainText('belum jatuh tempo');
  // Tabungan: pajak kembali ke bawaan, bunga bulanan masuk saldo
  await page.evaluate(() => { APP.data.compound.bulan = 6; render(); });
  await page.locator('[data-jenis=tabungan]').click();
  await expect(page.locator('#cp_pajak')).toHaveValue('20');
  await expect(hasil).toHaveText('Rp 806.696');
  await expect(page.locator('#cp_tenor')).toHaveCount(0);
  // saldo ≤ Rp 7,5 juta tidak dipotong pajak
  await page.evaluate(() => { APP.data.compound.modalAwal = 5000000; render(); });
  await expect(sub).toContainText('tidak kena pajak');
  // SBN ritel: kupon bulanan tidak diputar, pajak 10%, tidak ada batas 7,5 juta
  await page.evaluate(() => { APP.data.compound.modalAwal = 40000000; render(); });
  await page.locator('[data-jenis=sbn]').click();
  await expect(page.locator('#cp_pajak')).toHaveValue('10');
  await expect(hasil).toHaveText('Rp 900.000');
  await expect(sub).toHaveText('kupon Rp 1.000.000 − pajak Rp 100.000 (10%)');
  // skenario pasar & Hitung Otomatis hanya untuk Investasi
  await expect(page.locator('.cp-sk')).toHaveCount(0);
  await page.locator('[data-jenis=invest]').click();
  expect(await page.evaluate(() => ['jenis' in APP.data.compound, 'pajak' in APP.data.compound])).toEqual([false, false]);
  await expect(hasil).toHaveText('Rp 987.803');
  await expect(page.locator('.cp-sk')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('deposito dengan setoran bulanan: tiap setoran jadi deposito sendiri yang langsung berbunga', async ({ page }) => {
  const errors = await bukaDemo(page);
  await page.evaluate(() => { APP.data.compound = { modalAwal: 0, kontribusi: 10000000, returnPct: 5, tahun: 10, satuan: 'bulan', bulan: 4, jenis: 'deposito', tenor: 1 }; APP.tab = 'compound'; render(); });
  // Σ 10 jt × (1 + 5%/12 × 0,8)^n, n = 4..1 − 40 jt = 334.446
  await expect(page.locator('#cp-hasil')).toHaveText('Rp 334.446');
  await expect(page.locator('#cp-akhir')).toHaveText('Rp 40.334.446');
  expect(errors).toEqual([]);
});

// ── Compounding: kotak isian rapi (temuan Indra di iPad 29 Des 2026: kotak tidak sejajar) ──
for (const [w, h] of [[1180, 820], [1024, 768], [393, 852]]) {
  test(`kotak isian Compounding sejajar & sama lebar (${w}px) @safari`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await bukaDemo(page);
    await page.evaluate(() => { APP.tab = 'compound'; render(); });
    await expect.poll(() => page.evaluate(() => !!APP.idx && !APP.idxLoading)).toBe(true);   // data pasar selesai (render ulang)
    for (const jenis of ['invest', 'deposito']) {
      await page.evaluate(j => { APP.data.compound = { modalAwal: 0, kontribusi: 10000000, returnPct: 5, tahun: 10, satuan: 'bulan', bulan: 4 }; if (j !== 'invest') APP.data.compound.jenis = j; APP.tab = 'compound'; render(); }, jenis);
      const box = await page.evaluate(() => [...document.querySelectorAll('.cp-grid > .form-group')].map(g => { const r = g.querySelector('input,select').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }));
      const rows = {}; box.forEach(b => { (rows[b[1]] = rows[b[1]] || []).push(b); });
      const tops = Object.keys(rows).map(Number);
      if (w >= 1000) {
        expect(rows[tops[0]].length, `${jenis}: baris pertama berisi 4 kotak`).toBe(4);
        expect(tops.length, `${jenis}: jumlah baris`).toBe(jenis === 'deposito' ? 2 : 1);
        // kolom baris kedua sama dengan baris pertama
        if (jenis === 'deposito') expect(rows[tops[1]].map(b => b[0])).toEqual(rows[tops[0]].slice(0, 3).map(b => b[0]));
      } else expect(new Set(box.map(b => b[0])).size, `${jenis}: HP satu kolom`).toBe(1);
      expect(new Set(box.map(b => b[2])).size, `${jenis}: semua kotak sama lebar`).toBe(1);
      expect(new Set(box.map(b => b[3])).size, `${jenis}: semua kotak sama tinggi`).toBe(1);
      // pilihan Tahun | Bulan di dalam kotak Jangka Waktu, angka tidak tertutup
      const d = await page.evaluate(() => { const e = document.getElementById('cp_dur'), r = e.getBoundingClientRect(), s = e.parentElement.querySelector('.ht-seg').getBoundingClientRect(); return [s.left >= r.left, s.right <= r.right + 0.5, s.top >= r.top - 0.5, s.bottom <= r.bottom + 0.5, r.width - s.width - 12 >= 40, JSON.stringify([r.left, r.right, r.top, r.bottom, s.left, s.right, s.top, s.bottom])]; });
      expect(d.slice(0, 5), `${jenis}: Tahun|Bulan di dalam kotak ${d[5]}`).toEqual([true, true, true, true, true]);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
