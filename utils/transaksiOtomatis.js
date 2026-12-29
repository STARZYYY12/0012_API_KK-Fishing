// Pembuatan transaksi otomatis dari perubahan status booking/pesanan.
// RBAC versi 3: pemicunya KASIR (dicatat_oleh = id kasir).
const Transaksi = require('../models/transaksi');

const METODE = ['TUNAI', 'TRANSFER'];

// metode_bayar opsional: kosong = "bayar nanti" (BELUM_LUNAS).
function bacaMetode(body) {
    const mentah = body.metodeBayar !== undefined ? body.metodeBayar : body.metode_bayar;
    if (mentah === undefined || mentah === null || mentah === '') return { metode: null };
    const metode = String(mentah).toUpperCase();
    if (!METODE.includes(metode)) {
        return { galat: 'metodeBayar harus TUNAI atau TRANSFER (kosongkan untuk bayar nanti)' };
    }
    return { metode };
}

// Berat timbangan hanya untuk booking kolam KILOAN.
function bacaBerat(body) {
    const mentah = body.beratKg !== undefined ? body.beratKg : body.berat_kg;
    if (mentah === undefined || mentah === null || mentah === '') return { berat: null };
    const berat = Number(mentah);
    if (!Number.isFinite(berat) || berat <= 0) {
        return { galat: 'beratKg harus angka lebih besar dari 0' };
    }
    return { berat: Math.round(berat * 100) / 100 };
}

const kodeTransaksi = (id) => 'TRX' + String(id).padStart(3, '0');

// Membuat transaksi untuk satu booking ATAU satu pesanan. Atomik: dipanggil di dalam
// transaksi database milik pemanggil. Bila sudah ada transaksi untuk target tersebut,
// dikembalikan transaksi lama (tidak dobel).
async function catatTransaksiUntuk({ bookingId = null, pesananId = null, total, metodeBayar = null, beratKg = null, kasirId, t }) {
    const where = bookingId ? { bookingId } : { pesananId };
    const sudahAda = await Transaksi.findOne({ where, transaction: t });
    if (sudahAda) return { transaksi: sudahAda, dibuat: false };

    const lunas = Boolean(metodeBayar);
    const transaksi = await Transaksi.create({
        bookingId,
        pesananId,
        metodeBayar: metodeBayar || null,
        status: lunas ? 'LUNAS' : 'BELUM_LUNAS',
        totalBayar: Math.round(Number(total) * 100) / 100,
        beratKg,
        dibayarPada: lunas ? new Date() : null,
        dicatatOleh: kasirId,
    }, { transaction: t });

    transaksi.kode = kodeTransaksi(transaksi.id);
    await transaksi.save({ transaction: t });
    return { transaksi, dibuat: true };
}

module.exports = { catatTransaksiUntuk, bacaMetode, bacaBerat, METODE, kodeTransaksi };
