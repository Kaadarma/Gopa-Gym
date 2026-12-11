# Rapikan alur dan dashboard admin

Tanggal: 2026-12-11

## Tujuan

Mengurangi klik dan pindah halaman untuk admin Gopa Gym, tanpa menambah data baru.

## Cakupan

1. **Alur anggota baru sekaligus aktif.** Form "Anggota baru" di halaman Members punya pilihan "Aktifkan membership sekarang" (paket, tanggal mulai, pembayaran opsional) dalam satu layar. Halaman Memberships dihapus. Perpanjangan dilakukan lewat tombol "Perpanjang" di baris anggota, dan riwayat per anggota lewat tombol "Riwayat".
2. **Sidebar sesuai urutan kerja.** Dashboard, lalu Operasional (QR Check-in, Members, Transactions, Attendance), lalu Setup (Packages), lalu Insights (Analytics).
3. **Dashboard lebih jujur.** Panel "Today's classes" yang berisi data tetap dihapus. Diganti donat status membership (aktif, kedaluwarsa, belum punya membership) dari data nyata. Label "Sample data" pada panel yang sebenarnya memakai data nyata dihapus.

## Di luar cakupan

- Gender anggota, pengeluaran, stok, dan peran owner. Datanya belum ada.
- Tombol aksi cepat di dashboard.

## Keputusan yang saya ambil sendiri

- Mode API: `saveMember` mengembalikan `id` anggota baru supaya aktivasi bisa langsung dilakukan setelahnya.
- Nama dan urutan menu baru hanya mengubah urutan dan kelompok di `Layout.jsx`. Kunci `can()` tidak berubah.
- Donat dibuat dengan CSS `conic-gradient`, tanpa pustaka grafik baru.
