// Sumber waktu tunggal untuk aturan booking (spesifikasi: zona Asia/Jakarta / WIB).
// Waktu server dapat dikontrol di tes lewat env WAKTU_UJI (contoh: "2026-12-30T13:30:00+07:00")
// supaya tes deterministik tanpa mengubah kode produksi.

const ZONA = 'Asia/Jakarta';

// Date "sekarang" (bisa di-override tes).
function sekarang() {
  // WAKTU_UJI hanya dihormati saat NODE_ENV=test (jest). Di server normal env ini
  // diabaikan supaya waktu tidak bisa dibekukan dari luar tes.
  const uji = process.env.NODE_ENV === 'test' ? process.env.WAKTU_UJI : undefined;
  if (uji) {
    const d = new Date(uji);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

// Pecah waktu WIB menjadi { tanggal: 'YYYY-MM-DD', detik: 0..86399 }.
function bagianWib(date = sekarang()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const p = {};
  for (const bagian of fmt.formatToParts(date)) p[bagian.type] = bagian.value;
  return {
    tanggal: `${p.year}-${p.month}-${p.day}`,
    detik: Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second),
  };
}

// Validasi tanggal kalender nyata (menolak 2026-13-99 / 2026-02-30).
function tanggalValid(teks) {
  if (typeof teks !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(teks)) return false;
  const [y, m, d] = teks.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

module.exports = { ZONA, sekarang, bagianWib, tanggalValid };
