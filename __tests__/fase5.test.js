// Fase 5 — tes untuk cacat yang ditemukan saat uji menyeluruh:
// 1) logout mencabut refresh token (REQ-AUTH-7),
// 2) alur status booking dijaga (REQ-BKG-9),
// 3) keranjang butuh login & hanya data milik sendiri (REQ-RBAC-1/4, SEC-3),
// 4) route tidak dikenal dibalas 404, bukan 403 (SRS 4.4).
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
const KeranjangBelanja = require('../models/keranjang_belanja');
const RefreshToken = require('../models/refreshToken');
const { pastikanDbTest } = require('./helpers/guards');
const { applyMigrationsSemua } = require('./helpers/migrateTestDb');

const PW = 'Pass12345!';
let admin;
let customer;
let customer2;
let kasir;
let kolam;
let produk;
let tok;
let refresh;

const auth = (t) => ({ Authorization: 'Bearer ' + t });

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data;
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });
  await applyMigrationsSemua(sequelize);
  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ kode: 'ADM1000', name: 'Admin F5', email: 'admin.f5@test.local', password_hash: hash, role: 'ADMIN' });
  customer = await User.create({ kode: 'CUS1000', name: 'Cust F5', email: 'cust.f5@test.local', password_hash: hash, role: 'CUSTOMER' });
  customer2 = await User.create({ kode: 'CUS1001', name: 'Cust F5 B', email: 'cust2.f5@test.local', password_hash: hash, role: 'CUSTOMER' });
  kasir = await User.create({ kode: 'KAS1000', name: 'Kasir F5', email: 'kasir.f5@test.local', password_hash: hash, role: 'KASIR' });
  kolam = await Kolam.create({ kode: 'KF5', nama: 'Kolam Fase 5', jenisIkan: 'Lele', kapasitas: 20, harga: 100000, durasiJam: 3, sistem: 'SESI' });
  const kategori = await Kategori.create({ kode: 'KATF5', nama: 'Makanan F5' });
  produk = await ProdukKantin.create({ kode: 'PRDF5', nama: 'Nasi F5', kategoriId: kategori.id, harga: 12000, stok: 5 });

  const masukCustomer = await login('cust.f5@test.local');
  refresh = masukCustomer.refreshToken;
  tok = {
    admin: (await login('admin.f5@test.local')).accessToken,
    customer: masukCustomer.accessToken,
    customer2: (await login('cust2.f5@test.local')).accessToken,
    kasir: (await login('kasir.f5@test.local')).accessToken,
  };
});

afterAll(async () => {
  await sequelize.close();
});

describe('Logout mencabut refresh token (REQ-AUTH-7)', () => {
  let tokenSegar;
  let refreshSegar;

  it('refresh token bisa ditukar (rotasi) sebelum logout', async () => {
    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: refresh });
    expect(res.status).toBe(200);
    // Refresh memutar token: token lama dihapus, token baru dipakai untuk tes logout.
    tokenSegar = res.body.data.accessToken;
    refreshSegar = res.body.data.refreshToken;
    expect(refreshSegar).toBeTruthy();
  });

  it('logout tanpa token 401', async () => {
    const res = await request(app).post('/api/auth/logout').send({});
    expect(res.status).toBe(401);
  });

  it('logout mencabut refresh token -> refresh 401', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set(auth(tokenSegar))
      .send({ refreshToken: refreshSegar });
    expect(res.status).toBe(200);
    expect(res.body.data.dicabut).toBeGreaterThanOrEqual(1);

    const setelah = await request(app).post('/api/auth/refresh').send({ refreshToken: refreshSegar });
    expect(setelah.status).toBe(401);
    expect(await RefreshToken.count({ where: { token: refreshSegar } })).toBe(0);
  });

  it('logout dengan refresh token milik pengguna lain tidak mencabutnya', async () => {
    const milikOrangLain = (await login('kasir.f5@test.local')).refreshToken;
    const res = await request(app)
      .post('/api/auth/logout')
      .set(auth(tok.customer2))
      .send({ refreshToken: milikOrangLain });
    expect(res.status).toBe(200);
    // Token kasir tetap sah karena bukan milik customer2.
    expect(await RefreshToken.count({ where: { token: milikOrangLain } })).toBe(1);
    const cek = await request(app).post('/api/auth/refresh').send({ refreshToken: milikOrangLain });
    expect(cek.status).toBe(200);
  });
});

describe('Alur status booking (REQ-BKG-9)', () => {
  const ubah = (id, status) => request(app)
    .patch(`/api/bookings/${id}/status`)
    .set(auth(tok.kasir))
    .send({ status });

  it('PENDING -> DISETUJUI -> BERLANGSUNG -> SELESAI diterima', async () => {
    const b = await Booking.create({ userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', totalHarga: 100000, status: 'PENDING' });
    expect((await ubah(b.id, 'DISETUJUI')).status).toBe(200);
    expect((await ubah(b.id, 'BERLANGSUNG')).status).toBe(200);
    expect((await ubah(b.id, 'SELESAI')).status).toBe(200);
  });

  it('PENDING -> SELESAI (lompat) ditolak 400', async () => {
    const b = await Booking.create({ userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', status: 'PENDING' });
    const res = await ubah(b.id, 'SELESAI');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/tidak bisa diubah dari PENDING ke SELESAI/i);
    expect((await Booking.findByPk(b.id)).status).toBe('PENDING');
  });

  it('mundur BERLANGSUNG -> DISETUJUI ditolak 400', async () => {
    const b = await Booking.create({ userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', status: 'BERLANGSUNG' });
    expect((await ubah(b.id, 'DISETUJUI')).status).toBe(400);
  });

  it('status tak dikenal ditolak 400', async () => {
    const b = await Booking.create({ userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', status: 'PENDING' });
    const res = await ubah(b.id, 'LUNAS');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/status harus salah satu/i);
  });

  it('PENDING -> DIBATALKAN lewat status diterima', async () => {
    const b = await Booking.create({ userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', status: 'PENDING' });
    expect((await ubah(b.id, 'DIBATALKAN')).status).toBe(200);
  });

  it('booking yang sudah SELESAI tidak bisa diubah lagi', async () => {
    const b = await Booking.create({ userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-31', jamMulai: '14:00:00', jamSelesai: '17:00:00', status: 'SELESAI' });
    expect((await ubah(b.id, 'DISETUJUI')).status).toBe(400);
  });
});

describe('Keranjang: wajib login, hanya milik sendiri', () => {
  it('tanpa token 401', async () => {
    expect((await request(app).get('/api/keranjang')).status).toBe(401);
  });

  it('admin & kasir 403', async () => {
    expect((await request(app).get('/api/keranjang').set(auth(tok.admin))).status).toBe(403);
    expect((await request(app).get('/api/keranjang').set(auth(tok.kasir))).status).toBe(403);
  });

  it('customer menambah item: userId diambil dari token, bukan body', async () => {
    const res = await request(app)
      .post('/api/keranjang')
      .set(auth(tok.customer))
      .send({ userId: customer2.id, produkKantinId: produk.id, jumlah: 2 });
    expect(res.status).toBe(201);
    expect(res.body.data.userId).toBe(customer.id);
  });

  it('daftar keranjang hanya berisi item milik sendiri', async () => {
    await KeranjangBelanja.create({ userId: customer2.id, produkKantinId: produk.id, jumlah: 1 });
    const res = await request(app).get('/api/keranjang').set(auth(tok.customer));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.every((i) => i.userId === customer.id)).toBe(true);
  });

  it('mengubah / menghapus item milik orang lain 404', async () => {
    const milikOrangLain = await KeranjangBelanja.create({ userId: customer2.id, produkKantinId: produk.id, jumlah: 1 });
    expect((await request(app).patch(`/api/keranjang/${milikOrangLain.id}`).set(auth(tok.customer)).send({ jumlah: 2 })).status).toBe(404);
    expect((await request(app).delete(`/api/keranjang/${milikOrangLain.id}`).set(auth(tok.customer))).status).toBe(404);
    expect(await KeranjangBelanja.count({ where: { id: milikOrangLain.id } })).toBe(1);
  });

  it('jumlah melebihi stok ditolak 400', async () => {
    const res = await request(app)
      .post('/api/keranjang')
      .set(auth(tok.customer))
      .send({ produkKantinId: produk.id, jumlah: 999 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Stok/i);
  });

  it('jumlah bukan bilangan bulat positif ditolak 400', async () => {
    const res = await request(app)
      .post('/api/keranjang')
      .set(auth(tok.customer))
      .send({ produkKantinId: produk.id, jumlah: 0 });
    expect(res.status).toBe(400);
  });
});

describe('Route tidak dikenal dibalas 404 (SRS 4.4)', () => {
  it('admin & customer mendapat 404, bukan 403', async () => {
    expect((await request(app).get('/api/tidak-ada').set(auth(tok.admin))).status).toBe(404);
    expect((await request(app).get('/api/tidak-ada').set(auth(tok.customer))).status).toBe(404);
    expect((await request(app).post('/api/auth/logout')).status).toBe(401);
  });
});
