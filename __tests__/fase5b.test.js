// Fase 5 (lanjutan) — tes untuk 5 butir review:
// 1) transaksi KILOAN berbasis berat (berat_kg + trigger DB + total server),
// 2) pencarian/filter booking (BKG-10) + isolasi data customer,
// 3) nomor_lapak pada pembuatan pesanan (wajib, 1..kapasitas, kolam dari booking),
// 4) SEC-5: 500 tidak memuat detail internal,
// 5) penjagaan akses transaksi.
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');
const Booking = require('../models/booking');
const Pesanan = require('../models/pesanan');
const KeranjangBelanja = require('../models/keranjang_belanja');
const Transaksi = require('../models/transaksi');
const { pastikanDbTest } = require('./helpers/guards');
const { applyMigrationsSemua } = require('./helpers/migrateTestDb');

const PW = 'Pass12345!';
const TGL = '2026-12-31';

let admin;
let kasir;
let customer;
let customer2;
let kolamSesi;
let kolamKiloan;
let sesi;
let kategori;
let produk;
let tok;

const auth = (t) => ({ Authorization: 'Bearer ' + t });

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

async function bookingSesi(userId, status = 'DISETUJUI', kode = null) {
  return Booking.create({
    kode, userId, kolamId: kolamSesi.id, sesiId: sesi.id, tanggal: TGL,
    jamMulai: '14:00:00', jamSelesai: '17:00:00', totalHarga: 100000, status,
  });
}

async function bookingKiloan(userId, status = 'DISETUJUI', kode = null) {
  return Booking.create({
    kode, userId, kolamId: kolamKiloan.id, tanggal: TGL, totalHarga: 0, status,
  });
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });
  // Terapkan migration SQL Fase 2 + Fase 5 (CHECK transaksi, trigger berat, nomor_lapak).
  await applyMigrationsSemua(sequelize);

  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ kode: 'ADM2000', name: 'Admin Lapak', email: 'admin.f5b@test.local', password_hash: hash, role: 'ADMIN' });
  kasir = await User.create({ kode: 'KAS2000', name: 'Kasir Lapak', email: 'kasir.f5b@test.local', password_hash: hash, role: 'KASIR' });
  customer = await User.create({ kode: 'CUS2000', name: 'Budi Pancing', email: 'budi.f5b@test.local', password_hash: hash, role: 'CUSTOMER' });
  customer2 = await User.create({ kode: 'CUS2001', name: 'Sari Mancing', email: 'sari.f5b@test.local', password_hash: hash, role: 'CUSTOMER' });

  kolamSesi = await Kolam.create({ kode: 'KFS5', nama: 'Galatama Lele F5', jenisIkan: 'Lele', kapasitas: 20, harga: 100000, durasiJam: 3, sistem: 'SESI' });
  kolamKiloan = await Kolam.create({ kode: 'KF5K', nama: 'Ikan Mas Kiloan F5', jenisIkan: 'Mas', kapasitas: 2, harga: 35000, durasiJam: 1, sistem: 'KILOAN', jamBuka: '08:00', jamTutup: '23:00' });
  sesi = await SesiKolam.create({ kolamId: kolamSesi.id, nama: 'Sesi 1', jamMulai: '14:00', jamSelesai: '17:00', kuota: 20 });

  kategori = await Kategori.create({ kode: 'KATF5B', nama: 'Makanan F5B' });
  produk = await ProdukKantin.create({ kode: 'PRDF5B', nama: 'Nasi F5B', kategoriId: kategori.id, harga: 12000, stok: 50 });

  tok = {
    admin: await login('admin.f5b@test.local'),
    kasir: await login('kasir.f5b@test.local'),
    customer: await login('budi.f5b@test.local'),
    customer2: await login('sari.f5b@test.local'),
  };
});

afterAll(async () => {
  await sequelize.close();
});

describe('Transaksi KILOAN: berat_kg dan total dari server', () => {
  let booking;

  beforeEach(async () => {
    booking = await bookingKiloan(customer.id);
  });

  const catat = (body, token = tok.kasir) => request(app)
    .post('/api/transaksi').set(auth(token)).send(body);

  it('total = berat x harga per kg (2,5 kg x Rp35.000 = Rp87.500)', async () => {
    const res = await catat({ bookingId: booking.id, metodeBayar: 'TUNAI', beratKg: 2.5 });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.beratKg)).toBe(2.5);
    expect(Number(res.body.data.totalBayar)).toBe(87500);
  });

  it('berat 1,75 kg x Rp35.000 = Rp61.250', async () => {
    const res = await catat({ bookingId: booking.id, metodeBayar: 'TRANSFER', beratKg: 1.75 });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.totalBayar)).toBe(61250);
  });

  it('tanpa berat ditolak 400', async () => {
    const res = await catat({ bookingId: booking.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/beratKg wajib/i);
  });

  it('berat 0, negatif, dan bukan angka ditolak 400', async () => {
    for (const berat of [0, -2, 'dua kilo', null]) {
      const res = await catat({ bookingId: booking.id, metodeBayar: 'TUNAI', beratKg: berat });
      expect(res.status).toBe(400);
    }
    // tidak ada transaksi yang tercipta
    expect(await Transaksi.count({ where: { bookingId: booking.id } })).toBe(0);
  });

  it('total kiriman klien ditolak 400', async () => {
    const res = await catat({ bookingId: booking.id, metodeBayar: 'TUNAI', beratKg: 2, totalBayar: 1000 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/dihitung server/i);
  });

  it('berat hanya lewat nama field beratKg/berat_kg, bukan kolom lain', async () => {
    const res = await catat({ bookingId: booking.id, metodeBayar: 'TUNAI', berat_kg: 3 });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.totalBayar)).toBe(105000);
  });

  it('Admin dan Customer 403 mencatat transaksi berat', async () => {
    expect((await catat({ bookingId: booking.id, metodeBayar: 'TUNAI', beratKg: 2 }, tok.admin)).status).toBe(403);
    expect((await catat({ bookingId: booking.id, metodeBayar: 'TUNAI', beratKg: 2 }, tok.customer)).status).toBe(403);
  });
});

describe('Trigger database untuk berat_kg (migration Fase 5)', () => {
  it('INSERT langsung booking KILOAN tanpa berat ditolak DB (23514)', async () => {
    const booking = await bookingKiloan(customer.id);
    await expect(Transaksi.create({
      bookingId: booking.id, metodeBayar: 'TUNAI', status: 'BELUM_LUNAS', totalBayar: 0, dicatatOleh: admin.id,
    })).rejects.toMatchObject({ parent: { code: '23514' } });
  });

  it('INSERT langsung booking SESI dengan berat ditolak DB (23514)', async () => {
    const booking = await bookingSesi(customer.id);
    await expect(Transaksi.create({
      bookingId: booking.id, metodeBayar: 'TUNAI', status: 'BELUM_LUNAS', totalBayar: 100000, beratKg: 2, dicatatOleh: admin.id,
    })).rejects.toMatchObject({ parent: { code: '23514' } });
  });

  it('INSERT langsung transaksi pesanan dengan berat ditolak DB (23514)', async () => {
    const booking = await bookingSesi(customer.id);
    const pesanan = await Pesanan.create({
      bookingId: booking.id, kolamId: kolamSesi.id, userId: customer.id, nomorLapak: 1, totalHarga: 20000,
    });
    await expect(Transaksi.create({
      pesananId: pesanan.id, metodeBayar: 'TUNAI', status: 'BELUM_LUNAS', totalBayar: 20000, beratKg: 1, dicatatOleh: admin.id,
    })).rejects.toMatchObject({ parent: { code: '23514' } });
  });

  it('berat nol ditolak CHECK chk_transaksi_berat_positif (23514)', async () => {
    const booking = await bookingKiloan(customer.id);
    await expect(Transaksi.create({
      bookingId: booking.id, metodeBayar: 'TUNAI', status: 'BELUM_LUNAS', totalBayar: 0, beratKg: 0, dicatatOleh: admin.id,
    })).rejects.toMatchObject({ parent: { code: '23514' } });
  });
});

describe('Transaksi booking SESI menolak berat', () => {
  it('beratKg pada booking SESI ditolak 400 dan berat tidak tersimpan', async () => {
    const booking = await bookingSesi(customer.id);
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir))
      .send({ bookingId: booking.id, metodeBayar: 'TUNAI', beratKg: 2 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/hanya untuk transaksi booking kolam kiloan/i);

    const ok = await request(app).post('/api/transaksi').set(auth(tok.kasir))
      .send({ bookingId: booking.id, metodeBayar: 'TUNAI' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.beratKg).toBeNull();
    expect(Number(ok.body.data.totalBayar)).toBe(100000);
  });
});

describe('Pencarian & filter booking (BKG-10)', () => {
  let bBudi;
  let bSari;

  beforeAll(async () => {
    bBudi = await bookingSesi(customer.id, 'DISETUJUI', 'KFBUDI1');
    bSari = await bookingKiloan(customer2.id, 'PENDING', 'KFSARI1');
  });

  const cari = (query, token) => request(app).get('/api/bookings' + query).set(auth(token));

  it('admin mencari berdasarkan kode booking', async () => {
    const res = await cari('?search=KFBUDI1', tok.admin);
    expect(res.status).toBe(200);
    expect(res.body.data.map((b) => b.kode)).toEqual(['KFBUDI1']);
    // Nama kolam & sesi ikut dikirim supaya beranda Android bisa menampilkan ringkasan.
    expect(res.body.data[0].kolamNama).toMatch(/Galatama Lele/);
    expect(res.body.data[0].sesiNama).toBe('Sesi 1');
  });

  it('admin mencari berdasarkan nama customer', async () => {
    const res = await cari('?search=Sari', tok.admin);
    expect(res.status).toBe(200);
    expect(res.body.data.map((b) => b.kode)).toContain('KFSARI1');
    expect(res.body.data.map((b) => b.kode)).not.toContain('KFBUDI1');
    expect(res.body.data[0].customerNama).toMatch(/Sari/);
  });

  it('admin mencari berdasarkan nama kolam', async () => {
    const res = await cari('?search=Ikan Mas Kiloan F5', tok.admin);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.every((b) => b.kolamNama.includes('Ikan Mas Kiloan'))).toBe(true);
  });

  it('filter status dan tanggal berlaku', async () => {
    const status = await cari('?status=PENDING', tok.admin);
    expect(status.status).toBe(200);
    expect(status.body.data.every((b) => b.status === 'PENDING')).toBe(true);

    const tanggal = await cari('?tanggal=2026-12-31', tok.admin);
    expect(tanggal.status).toBe(200);
    expect(tanggal.body.data.every((b) => b.tanggal === '2026-12-31')).toBe(true);

    expect((await cari('?status=LUNAS', tok.admin)).status).toBe(400);
    expect((await cari('?tanggal=31-12-2026', tok.admin)).status).toBe(400);
  });

  it('customer hanya mendapat booking miliknya walau mencari kode orang lain', async () => {
    const res = await cari('?search=KFSARI1', tok.customer);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);

    const semua = await cari('', tok.customer);
    expect(semua.body.data.every((b) => b.userId === customer.id)).toBe(true);
  });

  it('customer mencari nama customer lain tidak membocorkan data', async () => {
    const res = await cari('?search=Sari', tok.customer);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe('Pesanan: nomor_lapak wajib dan kolam diturunkan dari booking', () => {
  let booking;
  let itemKeranjang;

  beforeEach(async () => {
    booking = await bookingSesi(customer.id, 'DISETUJUI');
    const item = await KeranjangBelanja.create({ userId: customer.id, produkKantinId: produk.id, jumlah: 2 });
    itemKeranjang = item.id;
  });

  const pesan = (body, token = tok.customer) => request(app)
    .post('/api/pesanan/from-cart').set(auth(token)).send(body);

  it('berhasil dengan nomorLapak 1..kapasitas dan kolam dari booking', async () => {
    const res = await pesan({ bookingId: booking.id, nomorLapak: 5, itemIds: [itemKeranjang] });
    expect(res.status).toBe(201);
    expect(res.body.data.nomorLapak).toBe(5);
    expect(res.body.data.kolamId).toBe(kolamSesi.id);
  });

  it('nomorLapak wajib (400 bila kosong)', async () => {
    const res = await pesan({ bookingId: booking.id, itemIds: [itemKeranjang] });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/nomorLapak wajib/i);
  });

  it('nomorLapak 0, negatif, dan melebihi kapasitas ditolak 400', async () => {
    for (const lapak of [0, -1, 21, 2.5, 'abc']) {
      const res = await pesan({ bookingId: booking.id, nomorLapak: lapak, itemIds: [itemKeranjang] });
      expect(res.status).toBe(400);
    }
    expect(await Pesanan.count({ where: { bookingId: booking.id } })).toBe(0);
  });

  it('kolamId kiriman klien yang berbeda dari booking ditolak 400', async () => {
    const res = await pesan({ bookingId: booking.id, kolamId: kolamKiloan.id, nomorLapak: 2, itemIds: [itemKeranjang] });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/diturunkan dari booking/i);
  });

  it('item keranjang milik customer lain ditolak 400', async () => {
    const itemOrangLain = await KeranjangBelanja.create({ userId: customer2.id, produkKantinId: produk.id, jumlah: 1 });
    const res = await pesan({ bookingId: booking.id, nomorLapak: 1, itemIds: [itemOrangLain.id] });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/bukan milik Anda/i);
  });
});

describe('SEC-5: respons 500 tidak membocorkan detail internal', () => {
  it('error database -> 500 dengan pesan generik, bukan err.message', async () => {
    const asli = Kolam.findAll;
    const rahasia = 'koneksi DB terputus: password=sangat-rahasia';
    Kolam.findAll = () => Promise.reject(new Error(rahasia));
    try {
      const res = await request(app).get('/api/kolam');
      expect(res.status).toBe(500);
      expect(res.body.message).toBe('Terjadi kesalahan pada server');
      expect(JSON.stringify(res.body)).not.toContain('rahasia');
      expect(JSON.stringify(res.body)).not.toContain('password=');
    } finally {
      Kolam.findAll = asli;
    }
  });
});
