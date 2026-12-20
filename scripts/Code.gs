/**
 * ============================================================================
 * IT SUPPORT TASK DASHBOARD - GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * Panduan Pemasangan:
 * 1. Buka Google Sheets baru (atau existing), klik menu Ekstensi > Apps Script.
 * 2. Salin seluruh kode ini ke dalam file `Code.gs`.
 * 3. Buat file HTML baru bernama `index` (index.html) di editor Apps Script,
 *    lalu salin kode dari `index.html` ke dalamnya.
 * 4. Klik "Terapkan" (Deploy) > "Deployment baru" > Pilih jenis "Aplikasi web"
 *    > Jalankan sebagai: "Saya" > Yang memiliki akses: sesuai kebutuhan.
 * ============================================================================
 */

const SHEET_NAMES = {
  TASKS: 'Tasks',
  CATEGORIES: 'Categories'
};

const TASK_HEADERS = [
  'id',
  'title',
  'description',
  'categoryId',
  'priority',
  'status',
  'dueDate',
  'createdAt',
  'statusUpdatedAt',
  'completedAt'
];

const CATEGORY_HEADERS = [
  'id',
  'name',
  'color',
  'icon'
];

/**
 * Entry point Web App Google Apps Script
 */
function doGet(e) {
  ensureSheetsInitialized_();
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Task Dashboard - IT Support Engineer')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

/**
 * Mengambil seluruh data Tasks dan Categories dari Google Sheets
 */
function getInitialData() {
  try {
    const ss = ensureSheetsInitialized_();
    const categories = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.CATEGORIES), CATEGORY_HEADERS);
    const tasks = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.TASKS), TASK_HEADERS);

    // Urutkan task terbaru di atas
    tasks.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    return {
      success: true,
      categories: categories,
      tasks: tasks,
      spreadsheetUrl: ss.getUrl()
    };
  } catch (err) {
    return {
      success: false,
      error: err.message || 'Gagal memuat data dari Google Sheets.'
    };
  }
}

/**
 * Menyimpan task baru atau memperbarui task yang sudah ada
 */
function saveTask(taskPayload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = ensureSheetsInitialized_();
    const sheet = ss.getSheetByName(SHEET_NAMES.TASKS);
    const nowISO = new Date().toISOString();
    const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

    if (taskPayload.id) {
      const rowIndex = findRowIndexById_(sheet, taskPayload.id);
      if (rowIndex > 1) {
        const existingRow = sheet.getRange(rowIndex, 1, 1, TASK_HEADERS.length).getValues()[0];
        const prevStatus = existingRow[5];
        const prevCreatedAt = existingRow[7] || nowISO;
        const prevStatusUpdatedAt = existingRow[8] || prevCreatedAt;
        const prevCompletedAt = existingRow[9] || '';

        const statusChanged = prevStatus !== taskPayload.status;
        const statusUpdatedAt = statusChanged ? nowISO : prevStatusUpdatedAt;
        const completedAt = taskPayload.status === 'Done'
          ? (prevCompletedAt || todayStr)
          : '';

        const updatedRow = [
          taskPayload.id,
          String(taskPayload.title || '').trim(),
          String(taskPayload.description || '').trim(),
          taskPayload.categoryId || 'cat_uncategorized',
          taskPayload.priority || 'Medium',
          taskPayload.status || 'To Do',
          formatDateCell_(taskPayload.dueDate),
          prevCreatedAt,
          statusUpdatedAt,
          completedAt
        ];

        sheet.getRange(rowIndex, 1, 1, TASK_HEADERS.length).setValues([updatedRow]);
        return getInitialData();
      }
    }

    // Tambah task baru
    const newId = 'task_' + Date.now();
    const completedAt = taskPayload.status === 'Done' ? todayStr : '';
    const newRow = [
      newId,
      String(taskPayload.title || '').trim(),
      String(taskPayload.description || '').trim(),
      taskPayload.categoryId || 'cat_uncategorized',
      taskPayload.priority || 'Medium',
      taskPayload.status || 'To Do',
      formatDateCell_(taskPayload.dueDate),
      nowISO,
      nowISO,
      completedAt
    ];

    sheet.appendRow(newRow);
    return getInitialData();
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Mengubah status task secara cepat dari daftar
 */
function updateTaskStatus(taskId, newStatus) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = ensureSheetsInitialized_();
    const sheet = ss.getSheetByName(SHEET_NAMES.TASKS);
    const rowIndex = findRowIndexById_(sheet, taskId);
    if (rowIndex <= 1) {
      throw new Error('Task tidak ditemukan di spreadsheet.');
    }

    const nowISO = new Date().toISOString();
    const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const completedAt = newStatus === 'Done' ? todayStr : '';

    // Kolom ke-6: status, ke-9: statusUpdatedAt, ke-10: completedAt
    sheet.getRange(rowIndex, 6).setValue(newStatus);
    sheet.getRange(rowIndex, 9).setValue(nowISO);
    sheet.getRange(rowIndex, 10).setValue(completedAt);

    return getInitialData();
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Menghapus task berdasarkan ID
 */
function deleteTask(taskId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!taskId) {
      throw new Error('ID task tidak valid atau kosong.');
    }

    const ss = ensureSheetsInitialized_();
    const sheet = ss.getSheetByName(SHEET_NAMES.TASKS);

    // Validasi hak akses edit pada spreadsheet
    try {
      const protections = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET);
      const me = Session.getEffectiveUser();
      const lockedByOther = protections.some(p => p.canEdit && !p.canEdit());
      if (lockedByOther) {
        throw new Error('Anda tidak memiliki hak akses untuk menghapus data pada sheet ini.');
      }
    } catch (permErr) {
      if (String(permErr.message || '').includes('hak akses')) {
        throw permErr;
      }
    }

    const rowIndex = findRowIndexById_(sheet, taskId);
    if (rowIndex <= 1) {
      throw new Error('Data task tidak ditemukan atau sudah dihapus sebelumnya.');
    }

    sheet.deleteRow(rowIndex);
    SpreadsheetApp.flush();

    return getInitialData();
  } catch (err) {
    return {
      success: false,
      error: err.message || 'Terjadi kesalahan saat menghapus task dari Google Sheets.'
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Menambah atau memperbarui kategori
 */
function saveCategory(catPayload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = ensureSheetsInitialized_();
    const sheet = ss.getSheetByName(SHEET_NAMES.CATEGORIES);
    const name = String(catPayload.name || '').trim();
    if (!name) throw new Error('Nama kategori wajib diisi.');

    const allCats = readSheetAsObjects_(sheet, CATEGORY_HEADERS);
    const duplicate = allCats.some(c =>
      c.id !== catPayload.id && String(c.name || '').trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate || name.toLowerCase() === 'tanpa kategori') {
      throw new Error('Nama kategori sudah ada.');
    }

    if (catPayload.id) {
      const rowIndex = findRowIndexById_(sheet, catPayload.id);
      if (rowIndex > 1) {
        const existingIcon = sheet.getRange(rowIndex, 4).getValue() || 'tag';
        sheet.getRange(rowIndex, 2, 1, 3).setValues([[name, catPayload.color || 'blue', existingIcon]]);
        return getInitialData();
      }
    }

    const newId = 'cat_' + Date.now();
    sheet.appendRow([newId, name, catPayload.color || 'blue', catPayload.icon || 'tag']);
    return getInitialData();
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Menghapus kategori sekaligus memigrasikan task terdampak ke kategori pengganti
 */
function deleteCategoryAndMigrate(catId, targetCatId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = ensureSheetsInitialized_();
    const catSheet = ss.getSheetByName(SHEET_NAMES.CATEGORIES);
    const taskSheet = ss.getSheetByName(SHEET_NAMES.TASKS);
    const destination = targetCatId || 'cat_uncategorized';

    // Migrasi seluruh task yang menggunakan catId
    const lastTaskRow = taskSheet.getLastRow();
    if (lastTaskRow > 1) {
      const catColRange = taskSheet.getRange(2, 4, lastTaskRow - 1, 1);
      const catValues = catColRange.getValues();
      let changed = false;
      for (let i = 0; i < catValues.length; i++) {
        if (String(catValues[i][0]) === String(catId)) {
          catValues[i][0] = destination;
          changed = true;
        }
      }
      if (changed) {
        catColRange.setValues(catValues);
      }
    }

    const rowIndex = findRowIndexById_(catSheet, catId);
    if (rowIndex > 1) {
      catSheet.deleteRow(rowIndex);
    }

    return getInitialData();
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Memulihkan data contoh awal di Google Sheets
 */
function resetDemoData() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = ensureSheetsInitialized_();
    const catSheet = ss.getSheetByName(SHEET_NAMES.CATEGORIES);
    const taskSheet = ss.getSheetByName(SHEET_NAMES.TASKS);

    catSheet.clearContents();
    taskSheet.clearContents();

    seedDefaultData_(catSheet, taskSheet);
    return getInitialData();
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function ensureSheetsInitialized_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let catSheet = ss.getSheetByName(SHEET_NAMES.CATEGORIES);
  let taskSheet = ss.getSheetByName(SHEET_NAMES.TASKS);

  let isFresh = false;
  if (!catSheet) {
    catSheet = ss.insertSheet(SHEET_NAMES.CATEGORIES);
    isFresh = true;
  }
  if (!taskSheet) {
    taskSheet = ss.insertSheet(SHEET_NAMES.TASKS);
    isFresh = true;
  }

  if (isFresh || catSheet.getLastRow() === 0 || taskSheet.getLastRow() === 0) {
    seedDefaultData_(catSheet, taskSheet);
  }

  return ss;
}

function seedDefaultData_(catSheet, taskSheet) {
  catSheet.getRange(1, 1, 1, CATEGORY_HEADERS.length).setValues([CATEGORY_HEADERS]).setFontWeight('bold');
  taskSheet.getRange(1, 1, 1, TASK_HEADERS.length).setValues([TASK_HEADERS]).setFontWeight('bold');

  const initialCategories = [
    ['cat_it_support', 'IT Support', 'blue', 'headset'],
    ['cat_network', 'Network', 'cyan', 'wifi'],
    ['cat_maintenance', 'Maintenance', 'amber', 'wrench'],
    ['cat_instalasi', 'Instalasi', 'indigo', 'hard-drive-download'],
    ['cat_dokumentasi', 'Dokumentasi', 'emerald', 'file-text'],
    ['cat_security', 'Security', 'rose', 'shield-check'],
    ['cat_admin', 'Admin', 'purple', 'key-round']
  ];
  catSheet.getRange(2, 1, initialCategories.length, CATEGORY_HEADERS.length).setValues(initialCategories);

  const tz = Session.getScriptTimeZone();
  const relDate = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  };
  const relIso = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toISOString();
  };

  const initialTasks = [
    ['task_101', 'Troubleshoot internet cabang', 'Koneksi VPN & internet kantor cabang Selatan putus-nyambung sejak pagi, cek router Mikrotik & ISP.', 'cat_network', 'Urgent', 'In Progress', relDate(0), relIso(-2), relIso(-1), ''],
    ['task_102', 'Cek CCTV tidak merekam', 'NVR lantai 2 menampilkan peringatan HDD penuh dan tidak menyimpan rekaman 2 hari terakhir.', 'cat_maintenance', 'High', 'To Do', relDate(-2), relIso(-18), relIso(-16), ''],
    ['task_103', 'Install printer di Finance', 'Instalasi driver printer network HP LaserJet Pro & sharing IP static untuk 4 staf Finance.', 'cat_instalasi', 'Medium', 'Done', relDate(-1), relIso(-5), relIso(-1), relDate(-1)],
    ['task_104', 'Backup server harian', 'Verifikasi log incremental backup database ERP & file server ke NAS Synology.', 'cat_maintenance', 'High', 'Done', relDate(0), relIso(-3), relIso(0), relDate(0)],
    ['task_105', 'Buat laporan incident mingguan', 'Rekapitulasi tiket helpdesk, downtime jaringan, dan SLA penyelesaian minggu ini untuk manajemen.', 'cat_dokumentasi', 'Medium', 'To Do', relDate(2), relIso(-6), relIso(-6), ''],
    ['task_106', 'Reset password user', 'Reset akun Active Directory & email Microsoft 365 untuk 3 karyawan divisi Marketing.', 'cat_admin', 'Low', 'Done', relDate(-3), relIso(-10), relIso(-3), relDate(-3)],
    ['task_107', 'Update antivirus endpoint', 'Push definisi patch keamanan & agent antivirus terbaru ke 45 workstation Windows.', 'cat_security', 'High', 'In Progress', relDate(1), relIso(-12), relIso(-9), ''],
    ['task_108', 'Setup laptop user baru', 'Join domain, install Office, VPN client, Slack, dan konfigurasi email untuk karyawan baru HRD.', 'cat_it_support', 'Medium', 'Blocked', relDate(3), relIso(-22), relIso(-15), ''],
    ['task_109', 'Perencanaan upgrade switch core', 'Menyusun topologi dan kebutuhan port untuk migrasi switch core lantai 1 bulan depan.', 'cat_network', 'Medium', 'Plan', relDate(10), relIso(-1), relIso(-1), '']
  ];
  taskSheet.getRange(2, 1, initialTasks.length, TASK_HEADERS.length).setValues(initialTasks);
}

function readSheetAsObjects_(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const tz = Session.getScriptTimeZone();

  return data
    .filter(row => String(row[0] || '').trim() !== '')
    .map(row => {
      const obj = {};
      headers.forEach((h, idx) => {
        let val = row[idx];
        if (val instanceof Date) {
          if (h === 'dueDate' || h === 'completedAt') {
            val = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
          } else {
            val = val.toISOString();
          }
        }
        obj[h] = val !== null && val !== undefined ? String(val) : '';
      });
      return obj;
    });
}

function findRowIndexById_(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      return i + 2;
    }
  }
  return -1;
}

function formatDateCell_(val) {
  if (!val) return '';
  return String(val).split('T')[0];
}