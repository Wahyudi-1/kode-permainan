/**
 * BACKEND GAME SYSTEM - VERSI LENGKAP (5.0)
 * Fitur: 
 * 1. Menerima Data Skor dari Game (doPost)
 * 2. Menyajikan Data Leaderboard ke Web (doGet)
 * 3. Otomatis membersihkan Cache saat ada data baru masuk
 */

// ==========================================
// 1. KONFIGURASI SISTEM
// ==========================================
const CONFIG = {
  SHEET_NAME: "Sheet1",       // Pastikan nama tab di Google Sheet SAMA PERSIS dengan ini
  CACHE_KEY: "lb_data_v5",    // Kunci memori sementara
  CACHE_TIME: 600,            // Durasi simpan cache (600 detik = 10 menit)
  
  // Mapping Kolom untuk BACA DATA (doGet)
  // Hitungan index dimulai dari 0 (Kolom A=0, B=1, dst)
  // Struktur Sheet: [A:Timestamp] [B:Nama] [C:Sekolah] [D:Jenis] [E:Level] [F:Status] [G:Waktu]
  COL_NAMA: 1,      // Kolom B
  COL_SEKOLAH: 2,   // Kolom C
  COL_JENIS: 3,     // Kolom D
  COL_LEVEL: 4,     // Kolom E
  COL_STATUS: 5,    // Kolom F
  COL_WAKTU: 6      // Kolom G
};

// ==========================================
// 2. MENERIMA DATA DARI GAME (doPost)
// ==========================================
function doPost(e) {
  // LockService mencegah tabrakan data jika banyak siswa kirim bersamaan
  const lock = LockService.getScriptLock();
  lock.tryLock(10000); // Tunggu antrian maksimal 10 detik

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    
    // Ambil data yang dikirim dari HTML
    const p = e.parameter;
    
    // Validasi sederhana: Pastikan ada nama yang dikirim
    if (!p.nama) {
      return ContentService.createTextOutput("Error: Nama tidak boleh kosong");
    }

    // Buat Timestamp (Waktu saat ini)
    const timestamp = new Date();
    
    // Masukkan data ke baris paling bawah (APPEND ROW)
    // Urutan Array harus sesuai urutan kolom di Google Sheet (A sampai G)
    sheet.appendRow([
      timestamp,          // Kolom A: Waktu Input
      p.nama,             // Kolom B: Nama Pemain
      p.sekolah,          // Kolom C: Instansi
      p.jenis,            // Kolom D: Kategori Game
      p.level,            // Kolom E: Level
      p.status,           // Kolom F: Menang/Kalah
      "'" + p.waktu       // Kolom G: Durasi (tanda kutip agar jadi teks)
    ]);

    // PENTING: Hapus Cache agar Leaderboard di web langsung terupdate
    clearCache();
    
    return ContentService.createTextOutput("Sukses: Data tersimpan");
    
  } catch (error) {
    return ContentService.createTextOutput("Error: " + error.toString());
  } finally {
    lock.releaseLock(); // Lepaskan kunci antrian
  }
}

// ==========================================
// 3. MENAMPILKAN LEADERBOARD (doGet)
// ==========================================
function doGet(e) {
  return handleRequest(e);
}

function handleRequest(e) {
  // --- LAYER 1: CEK CACHE (PERFORMA) ---
  const cache = CacheService.getScriptCache();
  const cachedData = cache.get(CONFIG.CACHE_KEY);

  if (cachedData != null) {
    // Jika data ada di memori, kirim langsung (Sangat Cepat)
    return responseJSON(JSON.parse(cachedData));
  }

  // --- LAYER 2: BACA SPREADSHEET ---
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    
    if (!sheet) {
      return responseJSON({ error: true, message: "Sheet tidak ditemukan. Cek nama tab!" });
    }

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return responseJSON([]); // Sheet kosong

    // Ambil semua data sekaligus
    const dataRange = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn());
    const values = dataRange.getValues();
    
    let cleanData = [];

    // --- LAYER 3: OLAH DATA ---
    values.forEach(row => {
      const nama = row[CONFIG.COL_NAMA];
      
      // Hanya ambil baris yang ada Namanya
      if (nama) {
        // Bersihkan data agar rapi di JSON
        const statusRaw = row[CONFIG.COL_STATUS] ? row[CONFIG.COL_STATUS].toString().toUpperCase().trim() : "-";
        let waktuRaw = row[CONFIG.COL_WAKTU] ? row[CONFIG.COL_WAKTU].toString() : "0";
        let waktuBersih = waktuRaw.replace(/[^0-9.]/g, ''); // Ambil angka saja
        if (!waktuBersih) waktuBersih = "0";

        let jenisGame = row[CONFIG.COL_JENIS] ? row[CONFIG.COL_JENIS].toString() : "Umum";

        cleanData.push({
          nama: nama,
          sekolah: row[CONFIG.COL_SEKOLAH],
          jenis: jenisGame,
          level: row[CONFIG.COL_LEVEL],
          status: statusRaw,
          waktu: waktuBersih
        });
      }
    });

    // --- LAYER 4: SIMPAN KE CACHE ---
    cache.put(CONFIG.CACHE_KEY, JSON.stringify(cleanData), CONFIG.CACHE_TIME);

    return responseJSON(cleanData);

  } catch (error) {
    return responseJSON({ error: true, message: error.toString() });
  }
}

// ==========================================
// 4. FUNGSI BANTUAN (HELPER)
// ==========================================

// Format Response JSON
function responseJSON(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// Hapus Cache Manual/Otomatis
function clearCache() {
  const cache = CacheService.getScriptCache();
  cache.remove(CONFIG.CACHE_KEY);
  Logger.log("Cache dibersihkan.");
}
