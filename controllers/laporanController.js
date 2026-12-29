const { QueryTypes } = require('sequelize');
const sequelize = require('../config/database');

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const ZONA = 'Asia/Jakarta';
const GRUP_VALID = ['hari', 'bulan'];

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });
const isAdmin = (req) => req.user && req.user.role === 'ADMIN';

// "2026-12-28" -> Date 00:00:00 Asia/Jakarta
const awalHari = (tgl) => new Date(`${tgl}T00:00:00+07:00`);

// Tanggal + 1 hari (batas atas eksklusif) supaya transaksi di hari terakhir ikut terhitung.
const hariBerikutnya = (tgl) => {
  const d = awalHari(tgl);
  d.setUTCDate(d.getUTCDate() + 1);
  return d;
};

const tanggalHariIni = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const awalBulanIni = () => `${tanggalHariIni().slice(0, 7)}-01`;

// Validasi rentang tanggal dari query (?dari=YYYY-MM-DD&sampai=YYYY-MM-DD).
// Default: dari = awal bulan berjalan, sampai = hari ini.
// opsi.defaultHari: bila diisi, default dari = (defaultHari-1) hari sebelum sampai.
// opsi.maksHari: batas panjang rentang (ditolak 400 bila lebih).
function rentang(req, res, opsi = {}) {
  const sampai = req.query.sampai === undefined ? tanggalHariIni() : String(req.query.sampai);
  let dari;
  if (req.query.dari !== undefined) {
    dari = String(req.query.dari);
  } else if (opsi.defaultHari) {
    const mundur = new Date(`${sampai}T00:00:00Z`);
    mundur.setUTCDate(mundur.getUTCDate() - (opsi.defaultHari - 1));
    dari = mundur.toISOString().slice(0, 10);
  } else {
    dari = awalBulanIni();
  }

  if (!POLA_TANGGAL.test(dari) || !POLA_TANGGAL.test(sampai)) {
    res.status(400).json({ success: false, message: 'Format tanggal harus YYYY-MM-DD' });
    return null;
  }
  if (awalHari(dari) > awalHari(sampai)) {
    res.status(400).json({ success: false, message: 'Tanggal "dari" tidak boleh setelah "sampai"' });
    return null;
  }
  if (opsi.maksHari) {
    const hari = Math.round((awalHari(sampai) - awalHari(dari)) / 86400000) + 1;
    if (hari > opsi.maksHari) {
      res.status(400).json({ success: false, message: `Rentang maksimal ${opsi.maksHari} hari` });
      return null;
    }
  }
  return { dari, sampai, dariDate: awalHari(dari), sampaiDate: hariBerikutnya(sampai) };
}

// GET /api/laporan/ringkasan?dari=&sampai=
// Ringkasan pendapatan (hanya transaksi LUNAS pada dibayar_pada di rentang) + status operasional.
exports.ringkasan = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);
    const r = rentang(req, res);
    if (!r) return undefined;

    const pendapatan = await sequelize.query(
      `SELECT COALESCE(SUM(total_bayar), 0) AS total, COUNT(*)::int AS jumlah
         FROM transaksi
        WHERE status = 'LUNAS'
          AND dibayar_pada >= :dari AND dibayar_pada < :sampai`,
      { replacements: { dari: r.dariDate, sampai: r.sampaiDate }, type: QueryTypes.SELECT }
    );

    const belumLunas = await sequelize.query(
      `SELECT COALESCE(SUM(total_bayar), 0) AS total, COUNT(*)::int AS jumlah
         FROM transaksi WHERE status = 'BELUM_LUNAS'`,
      { type: QueryTypes.SELECT }
    );

    const bookingPending = await sequelize.query(
      `SELECT COUNT(*)::int AS jumlah FROM bookings WHERE status = 'PENDING'`,
      { type: QueryTypes.SELECT }
    );

    const pesananAktif = await sequelize.query(
      `SELECT COUNT(*)::int AS jumlah FROM pesanan
        WHERE status IN ('PENDING', 'DITERIMA', 'DIPROSES', 'SIAP_DIANTAR')`,
      { type: QueryTypes.SELECT }
    );

    return res.json({
      success: true,
      data: {
        dari: r.dari,
        sampai: r.sampai,
        pendapatan: Number(pendapatan[0].total),
        jumlahTransaksiLunas: Number(pendapatan[0].jumlah),
        transaksiBelumLunas: {
          jumlah: Number(belumLunas[0].jumlah),
          nominal: Number(belumLunas[0].total),
        },
        bookingMenungguPersetujuan: Number(bookingPending[0].jumlah),
        pesananBerjalan: Number(pesananAktif[0].jumlah),
      },
    });
  } catch (err) {
    console.error('[controllers/laporanController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/laporan/pendapatan?dari=&sampai=&metodeBayar=&grup=hari|bulan
// Rincian pendapatan per periode + daftar transaksi LUNAS pada rentang tsb.
exports.pendapatan = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);
    // Dashboard admin: default 7 hari terakhir, maksimal 90 hari.
    const r = rentang(req, res, { defaultHari: 7, maksHari: 90 });
    if (!r) return undefined;

    const grup = req.query.grup === undefined ? 'hari' : String(req.query.grup);
    if (!GRUP_VALID.includes(grup)) {
      return res.status(400).json({ success: false, message: 'grup harus "hari" atau "bulan"' });
    }
    // Postgres: date_trunc memakai 'day' / 'month', bukan 'hari' / 'bulan'.
    const satuanWaktu = grup === 'bulan' ? 'month' : 'day';

    const metode = req.query.metodeBayar;
    const filterMetode = metode !== undefined;
    if (filterMetode && !['TUNAI', 'TRANSFER'].includes(metode)) {
      return res.status(400).json({ success: false, message: 'metodeBayar harus TUNAI atau TRANSFER' });
    }

    const kondisiMetode = filterMetode ? ' AND metode_bayar = :metode' : '';
    const replacements = { dari: r.dariDate, sampai: r.sampaiDate, ...(filterMetode ? { metode } : {}) };

    const perPeriode = await sequelize.query(
      `SELECT to_char(date_trunc('${satuanWaktu}', dibayar_pada AT TIME ZONE '${ZONA}'), 'YYYY-MM-DD') AS periode,
              COALESCE(SUM(total_bayar), 0) AS total,
              COUNT(*)::int AS jumlah
         FROM transaksi
        WHERE status = 'LUNAS'
          AND dibayar_pada >= :dari AND dibayar_pada < :sampai${kondisiMetode}
        GROUP BY 1
        ORDER BY 1`,
      { replacements, type: QueryTypes.SELECT }
    );

    const total = perPeriode.reduce((acc, row) => acc + Number(row.total), 0);
    const jumlah = perPeriode.reduce((acc, row) => acc + Number(row.jumlah), 0);

    const daftar = await sequelize.query(
      `SELECT id, kode, pesanan_id AS "pesananId", booking_id AS "bookingId", metode_bayar AS "metodeBayar",
              total_bayar AS "totalBayar", dibayar_pada AS "dibayarPada"
         FROM transaksi
        WHERE status = 'LUNAS'
          AND dibayar_pada >= :dari AND dibayar_pada < :sampai${kondisiMetode}
        ORDER BY dibayar_pada DESC, id DESC`,
      { replacements, type: QueryTypes.SELECT }
    );

    // Deret harian untuk grafik batang dashboard: SEMUA hari pada rentang,
    // hari tanpa pendapatan bernilai 0 (zona Asia/Jakarta, hanya transaksi LUNAS).
    const harian = await sequelize.query(
      `SELECT to_char(dibayar_pada AT TIME ZONE '${ZONA}', 'YYYY-MM-DD') AS tanggal,
              COALESCE(SUM(total_bayar), 0) AS total
         FROM transaksi
        WHERE status = 'LUNAS'
          AND dibayar_pada >= :dari AND dibayar_pada < :sampai${kondisiMetode}
        GROUP BY 1`,
      { replacements, type: QueryTypes.SELECT }
    );
    const petaHarian = new Map(harian.map((row) => [row.tanggal, Number(row.total)]));
    const deretHarian = [];
    const kursor = new Date(`${r.dari}T00:00:00Z`);
    const akhirDeret = new Date(`${r.sampai}T00:00:00Z`);
    while (kursor <= akhirDeret) {
      const kunci = kursor.toISOString().slice(0, 10);
      deretHarian.push({ tanggal: kunci, total: petaHarian.get(kunci) || 0 });
      kursor.setUTCDate(kursor.getUTCDate() + 1);
    }

    return res.json({
      success: true,
      data: {
        dari: r.dari,
        sampai: r.sampai,
        grup,
        metodeBayar: filterMetode ? metode : null,
        totalPendapatan: total,
        jumlahTransaksi: jumlah,
        deretHarian,
        perPeriode: perPeriode.map((row) => ({
          periode: row.periode,
          total: Number(row.total),
          jumlah: Number(row.jumlah),
        })),
        transaksi: daftar.map((row) => ({ ...row, totalBayar: Number(row.totalBayar) })),
      },
    });
  } catch (err) {
    console.error('[controllers/laporanController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/dashboard — ringkasan cepat untuk halaman depan admin.
exports.dashboard = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);

    const hariIni = tanggalHariIni();
    const pendapatanHariIni = await sequelize.query(
      `SELECT COALESCE(SUM(total_bayar), 0) AS total, COUNT(*)::int AS jumlah
         FROM transaksi
        WHERE status = 'LUNAS' AND dibayar_pada >= :dari AND dibayar_pada < :sampai`,
      { replacements: { dari: awalHari(hariIni), sampai: hariBerikutnya(hariIni) }, type: QueryTypes.SELECT }
    );

    const bulanIni = await sequelize.query(
      `SELECT COALESCE(SUM(total_bayar), 0) AS total, COUNT(*)::int AS jumlah
         FROM transaksi
        WHERE status = 'LUNAS' AND dibayar_pada >= :dari AND dibayar_pada < :sampai`,
      { replacements: { dari: awalHari(awalBulanIni()), sampai: hariBerikutnya(hariIni) }, type: QueryTypes.SELECT }
    );

    const hitung = async (sql) => {
      const rows = await sequelize.query(sql, { type: QueryTypes.SELECT });
      return Number(rows[0].jumlah);
    };

    const belumLunas = await sequelize.query(
      `SELECT COUNT(*)::int AS jumlah, COALESCE(SUM(total_bayar), 0) AS total
         FROM transaksi WHERE status = 'BELUM_LUNAS'`,
      { type: QueryTypes.SELECT }
    );

    return res.json({
      success: true,
      data: {
        tanggal: hariIni,
        pendapatanHariIni: Number(pendapatanHariIni[0].total),
        transaksiLunasHariIni: Number(pendapatanHariIni[0].jumlah),
        pendapatanBulanIni: Number(bulanIni[0].total),
        transaksiLunasBulanIni: Number(bulanIni[0].jumlah),
        transaksiBelumLunas: Number(belumLunas[0].jumlah),
        nominalBelumLunas: Number(belumLunas[0].total),
        bookingMenungguPersetujuan: await hitung("SELECT COUNT(*)::int AS jumlah FROM bookings WHERE status = 'PENDING'"),
        pesananBerjalan: await hitung(
          "SELECT COUNT(*)::int AS jumlah FROM pesanan WHERE status IN ('PENDING', 'DITERIMA', 'DIPROSES', 'SIAP_DIANTAR')"
        ),
        jumlahKolam: await hitung('SELECT COUNT(*)::int AS jumlah FROM kolam'),
        jumlahProduk: await hitung('SELECT COUNT(*)::int AS jumlah FROM produk_kantin'),
        jumlahBooking: await hitung('SELECT COUNT(*)::int AS jumlah FROM bookings'),
        jumlahPesanan: await hitung('SELECT COUNT(*)::int AS jumlah FROM pesanan'),
        jumlahStafAktif: await hitung(
          "SELECT COUNT(*)::int AS jumlah FROM users WHERE is_active = true AND role IN ('ADMIN', 'KASIR')"
        ),
      },
    });
  } catch (err) {
    console.error('[controllers/laporanController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
