# Task Management

Aplikasi untuk mencatat, melacak, dan mengelola task operasional secara terorganisir, mulai dari perencanaan sampai selesai.

## 🚀 Fitur Utama
* **Dashboard**: Ringkasan task operasional dan akses cepat ke Daftar Task Operasional.
* **Manajemen Task**: Tambah, ubah, hapus, dan pantau status task (Plan, To Do, Overdue, Done).
* **Kategori**: Pengelompokan task berdasarkan kategori agar lebih mudah dicari dan dikelola.
* **Analitik**: Statistik progres task, seperti jumlah task selesai, tertunda, dan terlambat.
* **Filter & Pencarian**: Saring task berdasarkan status, kategori, dan kata kunci.
* **Pengingat Deadline**: Notifikasi untuk task yang mendekati atau melewati tenggat waktu.

## 🛠️ Teknologi & Tools
* **Otomasi / Frontend**: React & Tailwind CSS *(atau Google Apps Script)*
* **Database**: Google Sheets *(atau Notion API)*

## 📊 Status Task
| Status  | Keterangan                                |
|---------|-------------------------------------------|
| Plan    | Task sudah direncanakan, belum dimulai    |
| To Do   | Task siap dikerjakan                      |
| Overdue | Task melewati tenggat waktu               |
| Done    | Task sudah selesai                        |

## 📂 Struktur Proyek
```text
/
├── src/          # Source code aplikasi (atau scripts/ jika menggunakan GAS)
├── docs/         # Panduan pengguna, SOP task operasional, dan catatan
├── assets/       # Gambar, screenshot UI, atau diagram
└── README.md     # Dokumentasi proyek ini

