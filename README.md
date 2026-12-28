# Doreto Pajada - Jaringan Santri

Prototipe portal distributor dan reseller (HTML statis, tanpa proses build).

## Isi
- `index.html` : aplikasi
- `netlify.toml` : konfigurasi Netlify

## Upload ke GitHub
1. Buat repository baru (disarankan **Private**), misalnya `doreto-pajada`.
2. Pilih **uploading an existing file**, seret ketiga file (bukan file ZIP), lalu **Commit changes**.

## Deploy ke Netlify
1. Masuk ke https://app.netlify.com, pilih menambah proyek baru dengan mengimpor dari Git.
2. Pilih GitHub dan repository tadi.
3. Build command dikosongkan, publish directory `.`, lalu Deploy.

Setiap perubahan `index.html` di GitHub akan ter-deploy otomatis.

## Batasan
Ini prototipe. Data tersimpan di localStorage masing-masing browser, dan akun serta kata sandi demo
terbaca di kode. Jangan dipakai untuk data atau transaksi asli.
