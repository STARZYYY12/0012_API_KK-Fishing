// Tes skrip cleanup development (npm run dev:cleanup): hanya kolam target + turunannya.
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const path = require('path');
const { execFileSync } = require('child_process');
const sequelize = require('../config/database');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const Booking = require('../models/booking');
const Pesanan = require('../models/pesanan');
const DetailPesanan = require('../models/detail_pesanan');
const Transaksi = require('../models/transaksi');
const User = require('../models/user');
const { pastikanDbTest } = require('./helpers/guards');

const SKRIP = path.join(__dirname, '..', 'scripts', 'dev-cleanup.js');

const jalankanCleanup = (envTambahan = {}) => execFileSync('node', [SKRIP], {
  cwd: path.join(__dirname, '..'),
  env: { ...process.env, DB_NAME: 'kk_fishing_test', CLEANUP_KODE: 'KF002', ...envTambahan },
  encoding: 'utf8',
});

let kolamA;
let kolamB;
let kolamC;
let sesiB;
let bookingB;
let pesananB;

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });

  const bcrypt = require('bcrypt');
  const customer = await User.create({
    kode: 'CST900', name: 'Customer Cleanup', email: 'cleanup.cust@test.local',
    password_hash: await bcrypt.hash('rahasia123', 10), role: 'CUSTOMER', is_active: true,
  });
  const admin = await User.create({
    kode: 'ADM900', name: 'Admin Cleanup', email: 'cleanup.admin@test.local',
    password_hash: await bcrypt.hash('rahasia123', 10), role: 'ADMIN', is_active: true,
  });

  kolamA = await Kolam.create({ kode: 'KF001', nama: 'Galatama Lele', harga: 100000, durasiJam: 3, sistem: 'SESI', kapasitas: 20 });
  kolamB = await Kolam.create({ kode: 'KF002', nama: 'Kolam Lele B', harga: 40000, sistem: 'SESI', kapasitas: 25 });
  kolamC = await Kolam.create({
    kode: 'KF003', nama: 'Ikan Mas Kiloan', harga: 35000, sistem: 'KILOAN',
    jamBuka: '08:00', jamTutup: '23:00', kapasitas: 30,
  });

  await SesiKolam.create({ kolamId: kolamA.id, nama: 'Sesi 1', jamMulai: '14:00', jamSelesai: '17:00' });
  sesiB = await SesiKolam.create({ kolamId: kolamB.id, nama: 'Sesi 1', jamMulai: '14:00', jamSelesai: '17:00' });

  const bookingA = await Booking.create({
    userId: customer.id, kolamId: kolamA.id, tanggal: '2026-12-31',
    jamMulai: '14:00', jamSelesai: '17:00', totalHarga: 100000,
  });
  bookingB = await Booking.create({
    userId: customer.id, kolamId: kolamB.id, sesiId: sesiB.id, tanggal: '2026-12-31',
    jamMulai: '14:00', jamSelesai: '17:00', totalHarga: 40000,
  });

  pesananB = await Pesanan.create({
    kode: 'PSNB01', bookingId: bookingB.id, kolamId: kolamB.id, userId: customer.id, nomorLapak: 3, totalHarga: 10000,
  });
  await Pesanan.create({
    kode: 'PSNA01', bookingId: bookingA.id, kolamId: kolamA.id, userId: customer.id, nomorLapak: 1, totalHarga: 20000,
  });
  await DetailPesanan.create({ pesananId: pesananB.id, produkKantinId: 1, jumlah: 1, hargaSatuan: 10000 });
  await Transaksi.create({
    kode: 'TRX901', pesananId: pesananB.id, metodeBayar: 'TUNAI', status: 'BELUM_LUNAS',
    totalBayar: 10000, dicatatOleh: admin.id,
  });
});

afterAll(async () => {
  await sequelize.close();
});

describe('Skrip cleanup development', () => {
  it('menolak jalan di NODE_ENV=production', () => {
    expect(() => jalankanCleanup({ NODE_ENV: 'production' })).toThrow();
    try {
      jalankanCleanup({ NODE_ENV: 'production' });
    } catch (err) {
      const keluaran = String(err.stderr || '') + String(err.stdout || '');
      expect(keluaran).toMatch(/DITOLAK/);
    }
  });

  it('mencetak jumlah baris per tabel sebelum menghapus dan menghapus hanya kolam target', async () => {
    const keluaran = jalankanCleanup();

    // Ringkasan per tabel harus tercetak.
    for (const tabel of ['transaksi', 'detail_pesanan', 'pesanan', 'bookings', 'sesi_kolam', 'kolam']) {
      expect(keluaran).toMatch(new RegExp(`${tabel}\\s+\\d+`));
    }

    // Kolam target beserta turunannya hilang.
    expect(await Kolam.findByPk(kolamB.id)).toBeNull();
    expect(await SesiKolam.count({ where: { kolamId: kolamB.id } })).toBe(0);
    expect(await Booking.count({ where: { kolamId: kolamB.id } })).toBe(0);
    expect(await Pesanan.count({ where: { kolamId: kolamB.id } })).toBe(0);
    expect(await DetailPesanan.count({ where: { pesananId: pesananB.id } })).toBe(0);
    expect(await Transaksi.count({ where: { pesananId: pesananB.id } })).toBe(0);

    // Kolam lain tidak tersentuh.
    expect(await Kolam.count()).toBe(2);
    expect(await Kolam.findByPk(kolamA.id)).not.toBeNull();
    expect(await Kolam.findByPk(kolamC.id)).not.toBeNull();
    expect(await SesiKolam.count({ where: { kolamId: kolamA.id } })).toBe(1);
    expect(await Booking.count({ where: { kolamId: kolamA.id } })).toBe(1);

    expect(keluaran).toMatch(/Sisa kolam \(2\): KF001 Galatama Lele, KF003 Ikan Mas Kiloan/);
  });

  it('dijalankan lagi tidak menghapus apa pun (idempoten)', async () => {
    const keluaran = jalankanCleanup();
    expect(keluaran).toMatch(/tidak ada; tidak ada yang dihapus/i);
    expect(await Kolam.count()).toBe(2);
  });
});
