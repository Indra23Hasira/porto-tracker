<div align="center">

<img src="icon-192x192.png" width="72" alt="Porto Tracker" />

# Porto Tracker

**Pencatat portofolio investasi pribadi: saham BEI, saham & ETF US, emas, crypto, reksadana, obligasi, dana darurat, dan goals dalam satu halaman.**

[**🌐 Buka aplikasi**](https://indra23hasira.github.io/porto-tracker/) · [**👀 Coba Mode Demo**](#-coba-tanpa-akun) · [Fitur](#-fitur) · [Arsitektur](#-arsitektur) · [Keamanan](#-keamanan--privasi)

![JavaScript](https://img.shields.io/badge/Vanilla_JS-tanpa_framework-F7DF1E?logo=javascript&logoColor=000)
![Firebase](https://img.shields.io/badge/Firebase-Auth_%2B_Firestore-FFCA28?logo=firebase&logoColor=000)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflareworkers&logoColor=fff)
![GitHub Pages](https://img.shields.io/badge/Hosting-GitHub_Pages-222?logo=githubpages&logoColor=fff)

</div>

> **English summary:** Porto Tracker is a personal investment portfolio tracker for an Indonesian investor. It tracks IDX stocks, US stocks/ETFs, gold, crypto, mutual funds, government bonds, emergency fund and financial goals, and includes a monthly-buy rebalancing calculator. Built as a single-file vanilla JavaScript app on Firebase Auth + Cloud Firestore (per-user security rules), with a Cloudflare Worker proxy for Yahoo Finance prices, hosted on GitHub Pages. A **Demo Mode** lets anyone explore it with fictional data and zero database calls.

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
- **Dashboard**: total investasi, dana darurat, grand total, dividen BEI & US tahun berjalan.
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
- **Dividen**: catatan dividen BEI dan US; total tahun berjalan tampil di Dashboard.
- **Dana Darurat**: komposisi Bank / RDPU / USD dengan target yang **saling terkait** — USD tetap 10%, target Bank bisa digeser dan target RDPU menyesuaikan otomatis (total selalu 100%), lalu dibagi rata ke tiap RDPU. Aplikasi memberi saran ke mana setoran berikutnya.
- **Goals keuangan** dengan progres terkumpul vs target.

### Kalkulator
- **🛒 Beli Bulanan**: masukkan dana bulan ini → keluar **daftar belanja per kode**, sudah dibulatkan ke satuan beli (lot BEI, lembar/pecahan US, gram emas, unit SBN) dan termasuk fee.
  - Mode **Rebalance** (mengisi kelas yang paling tertinggal dari target) atau **DCA rata**.
  - Aset bisa di-**skip** sementara; jatahnya ditahan jadi kas atau dialihkan.
  - Saham yang sedang **⚠️ Mahal** bisa dilewati otomatis, dikurangi porsinya, atau tetap dibeli.
  - Estimasi **USD** per kode US, siap diketik di aplikasi broker.
  - **Tandai sudah dibeli** → holding bertambah otomatis, tersimpan di riwayat, dan bisa dibatalkan.
  - **🔒 Kunci rencana** untuk beli bertahap: daftar dibekukan walau harga berubah, tiap item dicentang setelah dibeli (jumlah & harga aktual) dan langsung masuk holding, sisa dana terpantau, dan sisa item bisa dihitung ulang.
- **Compounding**: proyeksi bunga majemuk + setoran rutin per tahun.

### Laporan & lainnya
- **Rekap Harta**: ringkasan modal dan nilai per kelompok harta, membantu saat mengisi SPT tahunan.
- **Export CSV** per bagian.
- **Sembunyikan nominal** (mode privasi) untuk dipakai di tempat umum.
- **Responsif** di HP, bisa ditambahkan ke layar utama (web app manifest).
- Transisi halus yang otomatis mati bila perangkat meminta *reduce motion*.

---

## 🖼️ Tampilan

| Saham BEI — harga wajar & Hold/Swing | Beli Bulanan — daftar belanja |
|---|---|
| ![Saham BEI](docs/saham-bei.webp) | ![Beli Bulanan](docs/beli-bulanan.webp) |
| **Dana Darurat — target Bank ↔ RDPU** | **Halaman masuk** |
| ![Dana Darurat](docs/dana-darurat.webp) | ![Halaman masuk](docs/login.webp) |

<div align="center">
<img src="docs/mobile.webp" alt="Tampilan di HP" width="620" />
<br/><sub>Tampilan di HP: Dashboard dan Beli Bulanan</sub>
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
- Yahoo Finance tidak mengirim header CORS, jadi harga diambil lewat **Cloudflare Worker** milik sendiri.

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

---

<div align="center">
<sub>Dibuat oleh <a href="https://github.com/Indra23Hasira">@Indra23Hasira</a> untuk mencatat portofolio pribadi.<br/>Aplikasi ini alat bantu pencatatan, bukan saran investasi.</sub>
</div>
