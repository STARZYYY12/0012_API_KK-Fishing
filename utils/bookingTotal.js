// Utilitas perhitungan tarif booking (Fase 2).
// total_harga booking = tarif kolam per jam x durasi (jam_selesai - jam_mulai).

const POLA_JAM = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

// "HH:MM" / "HH:MM:SS" -> detik sejak 00:00, atau null kalau format salah.
function parseJam(nilai) {
  if (typeof nilai !== 'string') return null;
  const m = POLA_JAM.exec(nilai.trim());
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + (m[3] ? Number(m[3]) : 0);
}

// null kalau jam tidak valid / selesai <= mulai. Dibulatkan 2 desimal (rupiah).
function hitungTotalSewa(tarifPerJam, jamMulai, jamSelesai) {
  const mulai = parseJam(jamMulai);
  const selesai = parseJam(jamSelesai);
  if (mulai === null || selesai === null || selesai <= mulai) return null;
  const durasiJam = (selesai - mulai) / 3600;
  return Math.round(Number(tarifPerJam) * durasiJam * 100) / 100;
}

module.exports = { parseJam, hitungTotalSewa };
