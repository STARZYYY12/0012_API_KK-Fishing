// RBAC versi 3 (perubahan hak akses): KASIR menerima pembayaran, ADMIN hanya
// dashboard + data master, CUSTOMER tidak berubah.
// Menguji matriks role, transaksi otomatis dari perubahan status, deret pendapatan
// harian, dan rename kolom transaksi.admin_id -> transaksi.dicatat_oleh.
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kolam = require('../models/kolam');
const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');
const Booking = require('../models/booking');
const Pesanan = require('../models/pesanan');
const Transaksi = require('../models/transaksi');
const DetailPesanan = require('../models/detail_pesanan');
const { pastikanDbTest } = require('./helpers/guards');
const { applyMigrationsSemua } = require('./helpers/migrateTestDb');

const PW = 'Pass12345!';
const auth = (t) => ({ Authorization: 'Bearer ' + t });

let admin;
let kasir;
let customer;
let customer2;
let kolamSesi;
let kolamKiloan;
let produk;
let tok;

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });
  await applyMigrationsSemua(sequelize);

  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ name: 'Admin V3', email: 'admin.v3@kkfishing.com', password_hash: hash, role: 'ADMIN' });
  kasir = await User.create({ name: 'Kasir V3', email: 'kasir.v3@kkfishing.com', password_hash: hash, role: 'KASIR' });
  customer = await User.create({ name: 'Budi V3', email: 'budi.v3@kkfishing.com', password_hash: hash, role: 'CUSTOMER' });
  customer2 = await User.create({ name: 'Sari V3', email: 'sari.v3@kkfishing.com', password_hash: hash, role: 'CUSTOMER' });

  kolamSesi = await Kolam.create({ kode: 'V3S', nama: 'Galatama V3', jenisIkan: 'Lele', sistem: 'SESI', harga: 100000, kapasitas: 20, status: 'TERSEDIA' });
  kolamKiloan = await Kolam.create({ kode: 'V3K', nama: 'Ikan Mas V3', jenisIkan: 'Mas', sistem: 'KILOAN', harga: 35000, kapasitas: 20, status: 'TERSEDIA', jamBuka: '08:00:00', jamTutup: '23:00:00' });
  const kategori = await Kategori.create({ nama: 'Makanan V3' });
  produk = await ProdukKantin.create({ kategoriId: kategori.id, nama: 'Nasi V3', harga: 15000, stok: 50 });

  tok = {
    admin: await login('admin.v3@kkfishing.com'),
    kasir: await login('kasir.v3@kkfishing.com'),
    customer: await login('budi.v3@kkfishing.com'),
    customer2: await login('sari.v3@kkfishing.com'),
  };
});

afterAll(async () => {
  await sequelize.close();
});

const ubah = (id, status, token, body = {}) =>
  request(app).patch(`/api/bookings/${id}/status`).set(auth(token)).send({ status, ...body });

async function bookingSesi(status = 'PENDING', totalHarga = 100000) {
  return Booking.create({ userId: customer.id, kolamId: kolamSesi.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', totalHarga, status });
}

async function bookingKiloan(status = 'BERLANGSUNG') {
  return Booking.create({ userId: customer.id, kolamId: kolamKiloan.id, tanggal: '2026-12-31', jamMulai: '09:00:00', jamSelesai: null, totalHarga: 0, status });
}

describe('Matriks role versi 3: ubah status booking', () => {
  it('KASIR setujui booking -> 200', async () => {
    const b = await bookingSesi('PENDING');
    const res = await ubah(b.id, 'DISETUJUI', tok.kasir);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DISETUJUI');
  });

  it('ADMIN ubah status booking -> 403', async () => {
    const b = await bookingSesi('PENDING');
    expect((await ubah(b.id, 'DISETUJUI', tok.admin)).status).toBe(403);
  });

  it('CUSTOMER ubah status booking -> 403', async () => {
    const b = await bookingSesi('PENDING');
    expect((await ubah(b.id, 'DISETUJUI', tok.customer)).status).toBe(403);
  });
});

describe('Transaksi otomatis: booking SESI dibayar di muka saat Mulai', () => {
  it('Mulai dengan TUNAI -> transaksi LUNAS, total = snapshot booking, dicatat_oleh kasir', async () => {
    const b = await bookingSesi('DISETUJUI');
    const res = await ubah(b.id, 'BERLANGSUNG', tok.kasir, { metodeBayar: 'TUNAI' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('BERLANGSUNG');

    const trx = await Transaksi.findOne({ where: { bookingId: b.id } });
    expect(trx).not.toBeNull();
    expect(Number(trx.totalBayar)).toBe(100000);
    expect(trx.status).toBe('LUNAS');
    expect(trx.metodeBayar).toBe('TUNAI');
    expect(trx.dicatatOleh).toBe(kasir.id);
    expect(trx.dibayarPada).not.toBeNull();
    expect(trx.kode).toBe('TRX' + String(trx.id).padStart(3, '0'));
  });

  it('Mulai tanpa metode (bayar nanti) -> BELUM_LUNAS, metode NULL', async () => {
    const b = await bookingSesi('DISETUJUI');
    expect((await ubah(b.id, 'BERLANGSUNG', tok.kasir)).status).toBe(200);

    const trx = await Transaksi.findOne({ where: { bookingId: b.id } });
    expect(trx.status).toBe('BELUM_LUNAS');
    expect(trx.metodeBayar).toBeNull();
    expect(trx.dibayarPada).toBeNull();
  });

  it('Selesai SESI tidak membuat transaksi kedua (tanpa dobel)', async () => {
    const b = await bookingSesi('DISETUJUI');
    await ubah(b.id, 'BERLANGSUNG', tok.kasir, { metodeBayar: 'TRANSFER' });
    const res = await ubah(b.id, 'SELESAI', tok.kasir);
    expect(res.status).toBe(200);
    expect(await Transaksi.count({ where: { bookingId: b.id } })).toBe(1);
  });

  it('metodeBayar tidak dikenal -> 400 dan status tidak berubah', async () => {
    const b = await bookingSesi('DISETUJUI');
    const res = await ubah(b.id, 'BERLANGSUNG', tok.kasir, { metodeBayar: 'QRIS' });
    expect(res.status).toBe(400);
    await b.reload();
    expect(b.status).toBe('DISETUJUI');
    expect(await Transaksi.count({ where: { bookingId: b.id } })).toBe(0);
  });
});

describe('Transaksi otomatis: booking KILOAN saat Selesai', () => {
  it('Selesai tanpa beratKg -> 400', async () => {
    const b = await bookingKiloan('BERLANGSUNG');
    const res = await ubah(b.id, 'SELESAI', tok.kasir);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/beratKg/i);
    expect(await Transaksi.count({ where: { bookingId: b.id } })).toBe(0);
  });

  it('berat 0 / negatif / bukan angka -> 400', async () => {
    const b = await bookingKiloan('BERLANGSUNG');
    for (const beratKg of [0, -2, 'abc']) {
      const res = await ubah(b.id, 'SELESAI', tok.kasir, { beratKg });
      expect(res.status).toBe(400);
    }
    await b.reload();
    expect(b.status).toBe('BERLANGSUNG');
  });

  it('berat 2,5 kg -> transaksi 2,5 x 35.000 = 87.500, dicatat_oleh kasir', async () => {
    const b = await bookingKiloan('BERLANGSUNG');
    const res = await ubah(b.id, 'SELESAI', tok.kasir, { beratKg: 2.5, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(200);

    const trx = await Transaksi.findOne({ where: { bookingId: b.id } });
    expect(Number(trx.totalBayar)).toBe(87500);
    expect(Number(trx.beratKg)).toBe(2.5);
    expect(trx.status).toBe('LUNAS');
    expect(trx.dicatatOleh).toBe(kasir.id);
  });
});

describe('Transaksi otomatis: pesanan saat SELESAI', () => {
  it('KASIR menyelesaikan pesanan -> transaksi total = total pesanan', async () => {
    const b = await bookingSesi('DISETUJUI');
    const p = await Pesanan.create({ userId: customer.id, bookingId: b.id, kolamId: kolamSesi.id, nomorLapak: 3, totalHarga: 30000, status: 'DIPROSES' });

    const res = await request(app).patch(`/api/pesanan/${p.id}/status`).set(auth(tok.kasir)).send({ status: 'SELESAI', metodeBayar: 'TUNAI' });
    expect(res.status).toBe(200);

    const trx = await Transaksi.findOne({ where: { pesananId: p.id } });
    expect(Number(trx.totalBayar)).toBe(30000);
    expect(trx.status).toBe('LUNAS');
    expect(trx.dicatatOleh).toBe(kasir.id);
  });

  it('ADMIN ubah status pesanan -> 403, CUSTOMER -> 403', async () => {
    const b = await bookingSesi('DISETUJUI');
    const p = await Pesanan.create({ userId: customer.id, bookingId: b.id, kolamId: kolamSesi.id, nomorLapak: 4, totalHarga: 20000, status: 'PENDING' });
    expect((await request(app).patch(`/api/pesanan/${p.id}/status`).set(auth(tok.admin)).send({ status: 'DIPROSES' })).status).toBe(403);
    expect((await request(app).patch(`/api/pesanan/${p.id}/status`).set(auth(tok.customer)).send({ status: 'DIPROSES' })).status).toBe(403);
  });

  it('KASIR batalkan pesanan sebelum DIPROSES -> stok kembali', async () => {
    const b = await bookingSesi('DISETUJUI');
    const awal = (await ProdukKantin.findByPk(produk.id)).stok;
    const p = await Pesanan.create({ userId: customer.id, bookingId: b.id, kolamId: kolamSesi.id, nomorLapak: 5, totalHarga: 15000, status: 'PENDING' });
    await DetailPesanan.create({ pesananId: p.id, produkKantinId: produk.id, jumlah: 2, hargaSatuan: 15000, subtotal: 30000 });
    await ProdukKantin.update({ stok: awal - 2 }, { where: { id: produk.id } });

    const res = await request(app).patch(`/api/pesanan/${p.id}/cancel`).set(auth(tok.kasir));
    expect(res.status).toBe(200);
    expect((await ProdukKantin.findByPk(produk.id)).stok).toBe(awal);
  });
});

describe('Matriks role versi 3: endpoint', () => {
  it('transaksi: KASIR 200, ADMIN 403, CUSTOMER 403', async () => {
    expect((await request(app).get('/api/transaksi').set(auth(tok.kasir))).status).toBe(200);
    expect((await request(app).get('/api/transaksi').set(auth(tok.admin))).status).toBe(403);
    expect((await request(app).get('/api/transaksi').set(auth(tok.customer))).status).toBe(403);
  });

  it('laporan: ADMIN 200, KASIR 403, CUSTOMER 403', async () => {
    expect((await request(app).get('/api/laporan/ringkasan').set(auth(tok.admin))).status).toBe(200);
    expect((await request(app).get('/api/laporan/pendapatan').set(auth(tok.admin))).status).toBe(200);
    expect((await request(app).get('/api/laporan/ringkasan').set(auth(tok.kasir))).status).toBe(403);
    expect((await request(app).get('/api/laporan/pendapatan').set(auth(tok.customer))).status).toBe(403);
  });

  it('data master: ADMIN 200, KASIR 403, CUSTOMER 403', async () => {
    const body = { nama: 'Snack V3' };
    expect((await request(app).post('/api/kategori').set(auth(tok.admin)).send(body)).status).toBe(201);
    expect((await request(app).post('/api/kategori').set(auth(tok.kasir)).send(body)).status).toBe(403);
    expect((await request(app).post('/api/kategori').set(auth(tok.customer)).send(body)).status).toBe(403);
  });

  it('baca booking: ADMIN & KASIR lihat semua, CUSTOMER hanya miliknya', async () => {
    await bookingSesi('PENDING'); // milik customer
    await Booking.create({ userId: customer2.id, kolamId: kolamSesi.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', totalHarga: 100000, status: 'PENDING' });

    const admin = await request(app).get('/api/bookings').set(auth(tok.admin));
    const kasir = await request(app).get('/api/bookings').set(auth(tok.kasir));
    const cust = await request(app).get('/api/bookings').set(auth(tok.customer));
    expect(admin.status).toBe(200);
    expect(kasir.status).toBe(200);
    expect(admin.body.data.length).toBe(kasir.body.data.length);
    expect(cust.body.data.every((b) => b.userId === customer.id)).toBe(true);
    expect(cust.body.data.length).toBeLessThan(admin.body.data.length);
  });

  it('baca pesanan: ADMIN & KASIR 200, CUSTOMER hanya miliknya', async () => {
    expect((await request(app).get('/api/pesanan').set(auth(tok.admin))).status).toBe(200);
    expect((await request(app).get('/api/pesanan').set(auth(tok.kasir))).status).toBe(200);
    const cust = await request(app).get('/api/pesanan').set(auth(tok.customer));
    expect(cust.status).toBe(200);
    expect(cust.body.data.every((p) => p.userId === customer.id)).toBe(true);
  });
});

describe('Deret pendapatan harian (dashboard admin)', () => {
  it('hanya LUNAS, hari kosong bernilai 0, rentang dihormati', async () => {
    const kemarin = new Date(Date.now() - 86400000);
    const b = await bookingKiloan('BERLANGSUNG');
    const b2 = await bookingKiloan('BERLANGSUNG');
    await Transaksi.create({ bookingId: b.id, metodeBayar: 'TUNAI', status: 'LUNAS', totalBayar: 40000, beratKg: 1, dibayarPada: kemarin, dicatatOleh: kasir.id });
    await Transaksi.create({ bookingId: b2.id, metodeBayar: null, status: 'BELUM_LUNAS', totalBayar: 999999, beratKg: 4, dicatatOleh: kasir.id });

    const akhir = new Date(`${kemarin.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })}T00:00:00Z`);
    const mulai = new Date(akhir);
    mulai.setUTCDate(mulai.getUTCDate() - 3);
    const dari = mulai.toISOString().slice(0, 10);
    const sampai = akhir.toISOString().slice(0, 10);
    const res = await request(app).get(`/api/laporan/pendapatan?dari=${dari}&sampai=${sampai}`).set(auth(tok.admin));
    expect(res.status).toBe(200);

    const deret = res.body.data.deretHarian;
    expect(deret.length).toBe(4);
    // 3 hari lampau tanpa transaksi -> 0 (bukan hilang dari deret)
    expect(deret[0].total).toBe(0);
    expect(deret[1].total).toBe(0);
    expect(deret[2].total).toBe(0);
    // kemarin: hanya transaksi LUNAS yang dihitung (BELUM_LUNAS 999.999 diabaikan)
    expect(deret[3].tanggal).toBe(sampai);
    expect(deret[3].total).toBe(40000);
  });

  it('rentang 91 hari ditolak, 90 hari diterima', async () => {
    const akhir = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })}T00:00:00Z`);
    const mulai90 = new Date(akhir); mulai90.setUTCDate(mulai90.getUTCDate() - 89);
    const ok = await request(app).get(`/api/laporan/pendapatan?dari=${mulai90.toISOString().slice(0, 10)}&sampai=${akhir.toISOString().slice(0, 10)}`).set(auth(tok.admin));
    expect(ok.status).toBe(200);
    expect(ok.body.data.deretHarian.length).toBe(90);

    const mulai91 = new Date(akhir); mulai91.setUTCDate(mulai91.getUTCDate() - 90);
    const gagal = await request(app).get(`/api/laporan/pendapatan?dari=${mulai91.toISOString().slice(0, 10)}&sampai=${akhir.toISOString().slice(0, 10)}`).set(auth(tok.admin));
    expect(gagal.status).toBe(400);
  });
});

describe('Rename kolom transaksi.admin_id -> dicatat_oleh', () => {
  it('hanya ada kolom dicatat_oleh, admin_id sudah tidak ada', async () => {
    const [kolom] = await sequelize.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name='transaksi' AND column_name IN ('admin_id','dicatat_oleh')"
    );
    const nama = kolom.map((k) => k.column_name);
    expect(nama).toContain('dicatat_oleh');
    expect(nama).not.toContain('admin_id');
  });

  it('transaksi LUNAS tanpa metode ditolak CHECK database', async () => {
    const b = await bookingKiloan('BERLANGSUNG');
    await expect(
      Transaksi.create({ bookingId: b.id, metodeBayar: null, status: 'LUNAS', totalBayar: 1000, beratKg: 1, dicatatOleh: kasir.id })
    ).rejects.toThrow();
  });
});
