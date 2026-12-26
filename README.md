<div align="center">

<img src="icon-192x192.png" width="72" alt="Porto Tracker" />

# Porto Tracker

**Pencatat portofolio investasi pribadi: saham BEI, saham & ETF US, emas, crypto, reksadana, obligasi, dana darurat, goals, dan hutang dalam satu halaman.**

[**🌐 Buka aplikasi**](https://indra23hasira.github.io/porto-tracker/) · [**👀 Coba Mode Demo**](#-coba-tanpa-akun) · [Fitur](#-fitur) · [Arsitektur](#-arsitektur) · [Keamanan](#-keamanan--privasi)

![JavaScript](https://img.shields.io/badge/Vanilla_JS-tanpa_framework-F7DF1E?logo=javascript&logoColor=000)
![Firebase](https://img.shields.io/badge/Firebase-Auth_%2B_Firestore-FFCA28?logo=firebase&logoColor=000)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflareworkers&logoColor=fff)
![GitHub Pages](https://img.shields.io/badge/Hosting-GitHub_Pages-222?logo=githubpages&logoColor=fff)
[![Tes](https://github.com/Indra23Hasira/porto-tracker/actions/workflows/test.yml/badge.svg)](https://github.com/Indra23Hasira/porto-tracker/actions/workflows/test.yml)

</div>

> **English summary:** Porto Tracker is a personal investment portfolio tracker for an Indonesian investor. It tracks IDX stocks, US stocks/ETFs, gold, crypto, mutual funds, government bonds, emergency fund, financial goals and debts (with payoff simulation), shows month-by-month growth against IHSG and the S&P 500, and includes a monthly-buy rebalancing calculator. Built as a single-file vanilla JavaScript app on Firebase Auth + Cloud Firestore (per-user security rules), with a Cloudflare Worker proxy for Yahoo Finance prices, hosted on GitHub Pages and covered by Playwright end-to-end tests in GitHub Actions. A **Demo Mode** lets anyone explore it with fictional data and zero database calls.

![Dashboard Porto Tracker](docs/dashboard.webp)

<sub>Semua tangkapan layar memakai **Mode Demo** — angkanya data contoh fiktif, bukan portofolio sungguhan.</sub>

---

## 👀 Coba tanpa akun

1. Buka **[indra23hasira.github.io/porto-tracker](https://indra23hasira.github.io/porto-tracker/)**
2. Klik **👀 Lihat Demo** di halaman masuk.
3. Semua menu bisa dicoba dengan data contoh. Perubahan tidak disimpan, dan Mode Demo **tidak memanggil Firebase sama sekali**.

---

## ✨ Fitur

### Ringkasan
- **Dashboard**: total investasi, dana darurat, total hutang, **investasi bersih** (investasi + saldo sekuritas + goal untuk bayar hutang − hutang; dana darurat sengaja tidak dihitung karena itu bantalan, bukan untuk bayar hutang), dividen dan untung jual tahun berjalan.
- **Perlu perhatian**: peringatan kalau satu saham atau satu sektor terlalu besar porsinya (batas bisa diatur; ETF indeks tidak dihitung).
- **Alokasi portofolio**: donut per kelas aset, P&L belum terealisasi terhadap modal dan terhadap total.
- **Target alokasi**: rentang target per kelas aset dan sub-kategori saham (Blue Chip, Menengah, Komoditas, …), lengkap dengan saran penyeimbangan.
- **Kurs USD/IDR** yang dipakai untuk semua konversi aset US.

### Aset
| Kelas | Yang dicatat |
|---|---|
| **Saham BEI** | lot, harga beli, harga kini, P&L, kategori risiko, **harga wajar** (rentang bawah–atas dari EPS & PBV dengan kelipatan per sektor), status Diskon / Wajar / Mahal, penanda **Hold / Swing** yang sekaligus jadi filter |
| **US (saham & ETF)** | lembar (boleh pecahan), harga USD, nilai dalam Rupiah, penanda Hold / Swing |
| **Emas** | fisik per gram dan digital, per lokasi & jenis |
| **Crypto** | per jenis aset |
| **Reksadana** | modal masuk vs nilai sekarang per produk |
| **Obligasi / SBN** | nominal, kupon, **bunga akrual** otomatis sampai hari ini |

- **🔄 Update Harga** saham BEI dan US dari Yahoo Finance lewat Cloudflare Worker milik sendiri (harga tetap bisa diisi manual).
- **🏷 Auto-kategori** dan **🧮 Hitung Wajar** untuk semua saham sekaligus.

### Pendapatan & perencanaan
- **💼 Saldo Sekuritas**: satu kartu per akun RDN / broker (Rupiah atau USD) supaya tidak perlu membuka aplikasi sekuritas satu per satu. Hasil jual otomatis masuk, pembelian dari Beli Bulanan dan form Tambah memotong saldo, dividen yang dicatat masuk saldo, dan semuanya bisa dimatikan per transaksi. Ada Setor, Tarik, dan **Cocokkan** (isi saldo sebenarnya, selisihnya dicatat sebagai penyesuaian), plus riwayat mutasi dengan saldo berjalan. Saldo ikut dihitung di Investasi Bersih, Rekap Harta, Perkembangan, dan export.
- **Dividen**: catatan dividen BEI dan US, **perkiraan dividen 12 bulan ke depan**, **yield portofolio** (perkiraan dividen setahun ÷ total investasi, juga versi net setelah pajak AS; tampil juga di Dashboard), yield di harga kini, dan **yield on cost** per aset. Kode yang dividennya baru tercatat kurang dari setahun diberi tanda "data N bln". Dividen BEI dicatat masuk penuh (broker tidak memotong pajak; PPh final 10% hanya disetor sendiri kalau tidak diinvestasikan kembali). Dividen US diisi **net** seperti di aplikasi broker; bruto dan **pajak AS** (bawaan 15% sesuai P3B Indonesia–AS) dihitung otomatis, dan yang masuk saldo adalah net-nya.
- **🏠 Hutang**: KPR, kendaraan, kartu kredit, atau pinjaman lain. Sisa pokok dihitung dari riwayat pembayaran. Saat mencatat cicilan cukup isi jumlah yang dibayar dan **sisa pokok dari aplikasi bank**; bagian ke pokok dan ke bunga dihitung otomatis dan riwayat menampilkan persennya (plus ringkasan per tahun), simulasi **"Kapan lunas?"** cicilan saja vs dengan pelunasan sebagian tahunan (bank menurunkan cicilan atau memperpendek tenor). Bisa diisi dari dua arah: **nominal per tahun** → kapan lunas, atau **target tahun lunas** → berapa yang perlu disiapkan tiap tahun (grafik dan rencana ikut berubah otomatis). Dana pelunasan bisa dijadikan Goal.
  - Hutang yang **dibayar sekaligus** (mis. pinjaman keluarga tanpa bunga): uangnya ditabung dulu lewat **+ Tabung** (tercatat di Goal tertaut), progres terkumpul dan kekurangannya terlihat, ada target tanggal bayar dan berapa yang perlu ditabung per bulan, lalu **Bayar lunas** memakai tabungan itu.
- **Dana Darurat**: komposisi Bank / RDPU / USD dengan target yang **saling terkait** — USD tetap 10%, target Bank bisa digeser dan target RDPU menyesuaikan otomatis (total selalu 100%), lalu dibagi rata ke tiap RDPU. Aplikasi memberi saran ke mana setoran berikutnya.
  - **Pemakaian & isi ulang**: dana darurat tetap dihitung sebagai harta, tapi tidak dipakai untuk melunasi hutang. Kalau terpakai untuk keperluan mendesak, catat pemakaiannya (keperluan, kategori, diambil dari mana); saldonya langsung berkurang dan aplikasi menghitung berapa yang harus diisi ulang, berapa per bulan, dan kapan penuh lagi. Rekap per tahun dan riwayatnya bisa diexport.
- **Goals keuangan** dengan progres terkumpul vs target. Goal bisa ditautkan ke hutang ("Untuk bayar hutang"; satu hutang boleh punya beberapa goal): dananya ikut mengurangi hutang di investasi bersih (paling banyak sebesar sisa hutangnya) dan bisa dipilih sebagai sumber uang saat mencatat pembayaran hutang, jadi melunasi dari goal tidak mengubah investasi bersih.

### Kalkulator
- **🛒 Beli Bulanan**: masukkan dana bulan ini → keluar **daftar belanja per kode**, sudah dibulatkan ke satuan beli (lot BEI, lembar/pecahan US, gram emas, unit SBN) dan termasuk fee.
  - Mode **Rebalance** (mengisi kelas yang paling tertinggal dari target) atau **DCA rata**.
  - Aset bisa di-**skip** sementara; jatahnya ditahan jadi kas atau dialihkan.
  - Saham yang sedang **⚠️ Mahal** bisa dilewati otomatis, dikurangi porsinya, atau tetap dibeli.
  - Estimasi **USD** per kode US, siap diketik di aplikasi broker.
  - **Tandai sudah dibeli** → holding bertambah otomatis, tersimpan di riwayat, dan bisa dibatalkan.
  - **🔒 Kunci rencana** untuk beli bertahap: daftar dibekukan walau harga berubah, tiap item dicentang setelah dibeli (jumlah & harga aktual) dan langsung masuk holding, sisa dana terpantau, dan sisa item bisa dihitung ulang.
  - Kalau dana darurat sedang terpakai, **isi ulangnya disisihkan dulu** dari dana bulan ini sebelum sisanya dibagi ke investasi (bisa dilewati per bulan).
- **Compounding**: proyeksi bunga majemuk + setoran rutin per tahun. "Hitung Otomatis" memakai return Perkembangan kalau datanya sudah ≥ 12 bulan, dan tidak mengisi return dari data yang lebih pendek. **Skenario pesimis / moderat / optimis** dihitung dari data pasar 10 tahun (IHSG dan ETF saham global VT dalam Rupiah) sesuai porsi Saham BEI : US.

### Laporan & lainnya
- **📈 Perkembangan**: snapshot bulanan otomatis, grafik nilai vs **modal disetor** (pembelian dari dividen atau hasil jual tidak dihitung sebagai uang baru), return *time-weighted*, dan pembanding **IHSG** serta **S&P 500** (dalam Rupiah).
- **🧾 Jual & Riwayat Jual**: tombol Jual di Saham BEI dan US memakai harga rata-rata, menghitung **untung/rugi terealisasi** setelah fee, dan bisa dibatalkan.
- **Rekap Harta**: modal dan nilai harta dikelompokkan seperti tabel harta Lampiran 1 SPT Coretax (Kas & setara kas, Investasi / sekuritas, Harta lainnya) plus kelompok **Dana khusus** (dana darurat dan tiap goal, dengan tanda "untuk <hutang>"), subtotal per kelompok, tanda USD, dan tombol saring; lalu **daftar utang**. Membantu saat mengisi SPT tahunan. Angka **investasi bersih** (investasi + saldo + goal untuk utang − utang) sama dengan Dashboard: dana darurat dan goal lain tidak dipakai untuk mengurangi utang.
- **Backup & pulihkan** data ke file JSON, dengan pengingat kalau sudah 30 hari belum backup.
- **Export CSV** per bagian.
- **Sembunyikan nominal** (mode privasi) untuk dipakai di tempat umum.
- **Responsif** di HP, bisa ditambahkan ke layar utama (web app manifest).
- Transisi halus yang otomatis mati bila perangkat meminta *reduce motion*.
- **Liquid Glass** ala iOS 27: isi (kartu, tabel, angka) tetap padat dan mudah dibaca, kaca hanya untuk yang mengambang di atasnya (bar atas, menu samping, laci menu HP, popup, menu ⋯) dengan tepi tipis dan kilau. Kejernihan kaca diatur dengan slider **Bening ↔ Berwarna** di Pengaturan › Tampilan, tersimpan di akun. *Reduce Transparency* di perangkat membuat kaca pekat.
- **Mode Terang / Gelap / Sistem** (Pengaturan › Tampilan, tersimpan di akun): Sistem mengikuti tampilan perangkat secara langsung, jadi kalau iPhone diatur gelap otomatis di malam hari, aplikasi ikut gelap tanpa dimuat ulang. Mode gelap ala iOS: latar hampir hitam dengan cahaya warna redup, kaca gelap bertepi terang tipis, grafik dan warna teks dicerahkan supaya kontras tetap ≥ 4,5:1.

---

## 🖼️ Tampilan

| Saham BEI — harga wajar & Hold/Swing | Beli Bulanan — daftar belanja |
|---|---|
| ![Saham BEI](docs/saham-bei.webp) | ![Beli Bulanan](docs/beli-bulanan.webp) |
| **Hutang — kapan lunas?** | **Perkembangan vs IHSG & S&P 500** |
| ![Hutang](docs/hutang.webp) | ![Perkembangan](docs/perkembangan.webp) |
| **Dana Darurat — target Bank ↔ RDPU** | **Halaman masuk** |
| ![Dana Darurat](docs/dana-darurat.webp) | ![Halaman masuk](docs/login.webp) |

<div align="center">
<img src="docs/mobile.webp" alt="Tampilan di HP" width="620" />
<br/><sub>Tampilan di HP: Dashboard dan Saham BEI (satu kartu per kode)</sub>
</div>

<div align="center">
<img src="docs/liquid-glass.webp" alt="Liquid Glass: bening, bawaan, berwarna" width="820" />
<br/><sub>Liquid Glass di HP dengan slider Bening, Bawaan, dan Berwarna</sub>
</div>

<div align="center">
<img src="docs/mode-gelap.webp" alt="Mode terang, mode gelap, dan pilihan mode di Pengaturan" width="820" />
<br/><sub>Mode terang dan gelap di HP, serta pilihan Terang / Gelap / Sistem di Pengaturan › Tampilan</sub>
</div>

---

## 🧭 Arsitektur

```mermaid
flowchart LR
    U["Browser / HP<br/>index.html"]
    GP["GitHub Pages<br/>(hosting statis)"]
    AU["Firebase Auth<br/>Email + Google"]
    FS[("Cloud Firestore<br/>portfolios/{uid}")]
    CW["Cloudflare Worker<br/>proxy harga"]
    YF["Yahoo Finance"]
    RL["firestore.rules"]

    GP -- "unduh aplikasi" --> U
    U -- "masuk / daftar" --> AU
    U -- "baca & simpan data milik sendiri" --> FS
    U -- "minta harga saham & ETF" --> CW
    CW --> YF
    RL -. "hanya pemilik uid" .-> FS
```

- **Satu file `index.html`** berisi HTML, CSS, dan JavaScript tanpa framework dan tanpa *build step*. Grafik digambar sendiri dengan SVG.
- Seluruh data satu pengguna disimpan sebagai satu dokumen `portfolios/{uid}`. Penyimpanan berjalan otomatis (debounce) setiap ada perubahan, sehingga data yang sama muncul di laptop dan HP.
- Yahoo Finance tidak mengirim header CORS, jadi harga saham dan data bulanan IHSG / S&P 500 diambil lewat **Cloudflare Worker** milik sendiri (Worker hanya meneruskan ke Yahoo).

---

## 🔒 Keamanan & privasi

| Lapisan | Penerapan |
|---|---|
| **Aturan database** | [`firestore.rules`](firestore.rules): pengguna yang login hanya bisa membaca dan menulis `portfolios/{uid}` miliknya; semua koleksi lain tertutup. Sudah diuji ke proyek asli: dokumen sendiri ✅, dokumen orang lain / koleksi lain / tanpa login ❌ ditolak. |
| **Kunci API Firebase** | Kunci web Firebase memang bersifat publik (pengenal proyek, bukan rahasia). Kunci ini **dibatasi per domain** (hanya domain GitHub Pages milik sendiri dan domain login Firebase), dan keamanan data tetap bertumpu pada aturan database di atas. |
| **Mode Demo** | Data contoh di memori, **nol panggilan** ke Firebase/Firestore. Aman untuk dipamerkan. |
| **Login** | Masuk dan Daftar dipisah, password baru minimal 8 karakter, dan pesan gagal masuk seragam (tidak membedakan email tak terdaftar dengan password salah). Tersedia juga masuk dengan Google. |
| **Tampilan** | Semua teks dari pengguna di-*escape* sebelum ditampilkan (mencegah XSS), ditambah **Content Security Policy** yang membatasi sumber skrip dan koneksi. |
| **Repositori** | Tidak ada kunci rahasia, token, atau data portofolio sungguhan di kode maupun riwayat git. |
| **Tes otomatis** | Setiap perubahan diuji di GitHub Actions dengan Playwright, termasuk memastikan Mode Demo tidak memanggil Firebase dan teks dari pengguna tidak dijalankan sebagai kode. |

---

## 📁 Struktur

```
porto-tracker/
├── index.html          # seluruh aplikasi (UI, logika, integrasi Firebase)
├── firestore.rules     # aturan keamanan Cloud Firestore
├── firebase.json       # konfigurasi Firebase CLI (deploy rules)
├── .firebaserc         # proyek Firebase default
├── manifest.json       # web app manifest (ikon, nama, warna)
├── icon-*.png, favicon # ikon aplikasi
├── tests/              # tes Playwright (Mode Demo)
├── playwright.config.js, package.json
├── .github/workflows/  # GitHub Actions: jalankan tes di setiap push & pull request
└── docs/               # tangkapan layar untuk README
```

---

## 🚀 Menjalankan versi sendiri

1. **Fork** repo ini.
2. Buat proyek di [Firebase Console](https://console.firebase.google.com/):
   - **Authentication** → aktifkan *Email/Password* dan *Google*; tambahkan domain GitHub Pages kamu di *Authorized domains*.
   - **Firestore Database** → buat database.
3. Ganti isi objek `firebaseConfig` di `index.html` dengan konfigurasi web app milikmu, dan ganti `default` di `.firebaserc` dengan ID proyekmu.
4. Pasang aturan keamanan:
   ```bash
   npm i -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules
   ```
5. Di Google Cloud Console → *APIs & Services* → *Credentials*, batasi kunci API ke domain situsmu (*HTTP referrers*).
6. Aktifkan **GitHub Pages** (Settings → Pages → *Deploy from a branch* → `main` / root).
7. *(Opsional)* Buat Cloudflare Worker yang meneruskan permintaan ke Yahoo Finance, lalu isi URL-nya di konstanta `CF_WORKER` dan di `connect-src` pada CSP. Tanpa worker, harga cukup diisi manual.

Untuk mencoba di komputer sendiri cukup jalankan server statis, misalnya `python3 -m http.server`, lalu buka `http://localhost:8000` dan pilih **Lihat Demo**.

Menjalankan tes:

```bash
npm install
npx playwright install chromium
npm test
```

---

<div align="center">
<sub>Dibuat oleh <a href="https://github.com/Indra23Hasira">@Indra23Hasira</a> untuk mencatat portofolio pribadi.<br/>Aplikasi ini alat bantu pencatatan, bukan saran investasi.</sub>
</div>
