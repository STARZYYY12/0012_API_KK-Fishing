// Tes otorisasi & stok memakai database KHUSUS: kk_fishing_test (bukan dev).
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
const Pesanan = require('../models/pesanan');
const { pastikanDbTest } = require('./helpers/guards');

const PW = 'Pass12345!';
const DAY = '2026-12-20';

let admin, customer, kasir;
let kolam, kategori, produk, produkKecil;
let tok;

const auth = (t) => ({ Authorization: 'Bearer ' + t });
async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}
async function stok(produkId) {
  const p = await ProdukKantin.findByPk(produkId);
  return p.stok;
}
async function mkBooking(userId, status) {
  return Booking.create({ userId, kolamId: kolam.id, tanggal: DAY, jamMulai: '10:00:00', jamSelesai: '12:00:00', status });
}
async function mkKeranjang(userId, produkId, jumlah) {
  return KeranjangBelanja.create({ userId, produkKantinId: produkId, jumlah });
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true }); // skema bersih dari model (termasuk enum DIBATALKAN)
  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ kode: 'ADM0001', name: 'Admin Test', email: 'admin@test.local', password_hash: hash, role: 'ADMIN' });
  customer = await User.create({ kode: 'CUS0001', name: 'Cust Test', email: 'cust@test.local', password_hash: hash, role: 'CUSTOMER' });
  kasir = await User.create({ kode: 'KAS0001', name: 'Kasir Test', email: 'kasir@test.local', password_hash: hash, role: 'KASIR' });
  kolam = await Kolam.create({ kode: 'K01', nama: 'Kolam Test', jenisIkan: 'Nila', kapasitas: 100 });
  kategori = await Kategori.create({ kode: 'KAT01', nama: 'Makanan' });
  produk = await ProdukKantin.create({ kode: 'PRD01', nama: 'Nasi', kategoriId: kategori.id, harga: 10000, stok: 100 });
  produkKecil = await ProdukKantin.create({ kode: 'PRD02', nama: 'Mie', kategoriId: kategori.id, harga: 5000, stok: 1 });
  tok = {
    admin: await login('admin@test.local'),
    customer: await login('cust@test.local'),
    kasir: await login('kasir@test.local'),
  };
});

afterAll(async () => {
  await sequelize.close();
});

describe('Booking cancel: KASIR & CUSTOMER (RBAC v3)', () => {
  it('customer cancel PENDING miliknya -> 200 DIBATALKAN', async () => {
    const b = await mkBooking(customer.id, 'PENDING');
    const res = await request(app).patch(`/api/bookings/${b.id}/cancel`).set(auth(tok.customer));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DIBATALKAN');
  });
  it('customer cancel DISETUJUI -> 400', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const res = await request(app).patch(`/api/bookings/${b.id}/cancel`).set(auth(tok.customer));
    expect(res.status).toBe(400);
  });
  it('kasir cancel DISETUJUI -> 200 DIBATALKAN', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const res = await request(app).patch(`/api/bookings/${b.id}/cancel`).set(auth(tok.kasir));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DIBATALKAN');
  });
  it('kasir cancel BERLANGSUNG -> 400', async () => {
    const b = await mkBooking(customer.id, 'BERLANGSUNG');
    const res = await request(app).patch(`/api/bookings/${b.id}/cancel`).set(auth(tok.kasir));
    expect(res.status).toBe(400);
  });
  it('admin cancel booking -> 403 (hanya memantau)', async () => {
    const b = await mkBooking(customer.id, 'PENDING');
    const res = await request(app).patch(`/api/bookings/${b.id}/cancel`).set(auth(tok.admin));
    expect(res.status).toBe(403);
  });
});

describe('Pesanan: stok atomik + batal', () => {
  it('pesan DISETUJUI -> 201 (stok -2); kasir cancel PENDING -> 200 (stok kembali)', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produk.id, 2);
    const before = await stok(produk.id);
    const create = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(create.status).toBe(201);
    expect(await stok(produk.id)).toBe(before - 2);
    const cancel = await request(app).patch(`/api/pesanan/${create.body.data.id}/cancel`).set(auth(tok.kasir));
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.status).toBe('DIBATALKAN');
    expect(await stok(produk.id)).toBe(before);
  });
  it('kasir cancel pesanan DIPROSES -> 400 (stok tidak berubah)', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produk.id, 1);
    const create = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(create.status).toBe(201);
    await request(app).patch(`/api/pesanan/${create.body.data.id}/status`).set(auth(tok.kasir)).send({ status: 'DIPROSES' });
    const before = await stok(produk.id);
    const cancel = await request(app).patch(`/api/pesanan/${create.body.data.id}/cancel`).set(auth(tok.kasir));
    expect(cancel.status).toBe(400);
    expect(await stok(produk.id)).toBe(before);
  });
  it('customer cancel pesanan -> 403', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produk.id, 1);
    const create = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(create.status).toBe(201);
    const res = await request(app).patch(`/api/pesanan/${create.body.data.id}/cancel`).set(auth(tok.customer));
    expect(res.status).toBe(403);
  });
  it('pesan booking PENDING -> 400', async () => {
    const b = await mkBooking(customer.id, 'PENDING');
    const k = await mkKeranjang(customer.id, produk.id, 1);
    const res = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(res.status).toBe(400);
  });
  it('pesan booking DISETUJUI -> 201', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produk.id, 1);
    const res = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(res.status).toBe(201);
  });
  it('stok tidak cukup -> 400 dan stok tidak berubah', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produkKecil.id, 5); // stok hanya 1
    const before = await stok(produkKecil.id);
    const res = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(res.status).toBe(400);
    expect(await stok(produkKecil.id)).toBe(before);
  });
});

describe('Tulis kolam: admin only', () => {
  it('kasir create kolam -> 403', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.kasir)).send({ kode: 'KX1', nama: 'X' });
    expect(res.status).toBe(403);
  });
  it('admin create kolam -> 201', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin)).send({ kode: 'KA1', nama: 'Admin Kolam' });
    expect(res.status).toBe(201);
    await Kolam.destroy({ where: { kode: 'KA1' } });
  });
});

describe('Ubah status booking: hanya KASIR (RBAC v3)', () => {
  it('admin ubah status booking -> 403 (status tidak berubah)', async () => {
    const b = await mkBooking(customer.id, 'PENDING');
    const res = await request(app).patch(`/api/bookings/${b.id}/status`).set(auth(tok.admin)).send({ status: 'DISETUJUI' });
    expect(res.status).toBe(403);
    const cek = await Booking.findByPk(b.id);
    expect(cek.status).toBe('PENDING');
  });
  it('kasir setujui booking PENDING -> 200 DISETUJUI', async () => {
    const b = await mkBooking(customer.id, 'PENDING');
    const res = await request(app).patch(`/api/bookings/${b.id}/status`).set(auth(tok.kasir)).send({ status: 'DISETUJUI' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DISETUJUI');
  });
  it('customer ubah status booking -> 403', async () => {
    const b = await mkBooking(customer.id, 'PENDING');
    const res = await request(app).patch(`/api/bookings/${b.id}/status`).set(auth(tok.customer)).send({ status: 'DISETUJUI' });
    expect(res.status).toBe(403);
  });
});

describe('Batalkan pesanan: hanya KASIR', () => {
  it('admin batalkan pesanan -> 403, status & stok tidak berubah', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produk.id, 2);
    const create = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(create.status).toBe(201);
    const sebelum = await stok(produk.id);
    const res = await request(app).patch(`/api/pesanan/${create.body.data.id}/cancel`).set(auth(tok.admin));
    expect(res.status).toBe(403);
    expect(await stok(produk.id)).toBe(sebelum);
    const cek = await Pesanan.findByPk(create.body.data.id);
    expect(cek.status).toBe('PENDING');
  });
  it('customer batalkan pesanan -> 403', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produk.id, 1);
    const create = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(create.status).toBe(201);
    const res = await request(app).patch(`/api/pesanan/${create.body.data.id}/cancel`).set(auth(tok.customer));
    expect(res.status).toBe(403);
  });
  it('kasir batalkan pesanan PENDING -> 200', async () => {
    const b = await mkBooking(customer.id, 'DISETUJUI');
    const k = await mkKeranjang(customer.id, produk.id, 1);
    const create = await request(app).post('/api/pesanan/from-cart').set(auth(tok.customer)).send({ bookingId: b.id, kolamId: kolam.id, nomorLapak: 1, itemIds: [k.id] });
    expect(create.status).toBe(201);
    const res = await request(app).patch(`/api/pesanan/${create.body.data.id}/cancel`).set(auth(tok.kasir));
    expect(res.status).toBe(200);
  });
});

describe('Hasil pancing dihapus', () => {
  it('GET /api/hasil-pancing -> 404', async () => {
    const res = await request(app).get('/api/hasil-pancing').set(auth(tok.admin));
    expect(res.status).toBe(404);
  });
});
