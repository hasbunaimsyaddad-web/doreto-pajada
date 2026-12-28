# Doreto Pajada (data tersimpan di server)

## Cara pasang
1. Upload **seluruh isi folder** (termasuk folder `public` dan `netlify`) ke repository GitHub **Private**.
2. Netlify: impor repository tersebut. Build command dikosongkan.
3. Netlify > Project configuration > Environment variables, tambahkan:
   - `ADMIN_PASSWORD` : password distributor (buat yang baru dan kuat)
   - `SESSION_SECRET` : teks acak minimal 32 karakter
4. Deploys > Trigger deploy (wajib setelah menambah variabel).
5. Masuk sebagai distributor (username `pajada_admin`). Saat login pertama, data di browser itu diunggah ke server.

Drag-and-drop ke Netlify tidak bisa dipakai karena server function harus di-build dari Git.
