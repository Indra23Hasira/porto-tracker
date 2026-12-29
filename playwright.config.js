// Konfigurasi tes Playwright: menyajikan folder ini sebagai situs statis lalu membuka Mode Demo.
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
  },
  // WebKit (mesin Safari iPhone/iPad) hanya untuk tes bertanda @safari: perilaku yang berbeda dari Chrome
  // (mis. Safari tidak mengirim 'change' setelah isi kotak diubah lewat kode selagi diketik)
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@safari/ },
  ],
  webServer: {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
});
