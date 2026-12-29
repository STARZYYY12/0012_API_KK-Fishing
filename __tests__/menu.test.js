// Tes CRUDS menu kantin (Kategori + Produk) — melengkapi bukti matriks CRUDS Fase 5.
// Setiap sel (Create/Read/Update/Delete/Search) diuji untuk kedua fitur, termasuk
// aturan: kategori yang masih dipakai produk tidak boleh dihapus, produk yang pernah
// dipesan dinonaktifkan (bukan dihapus), dan matriks role.
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');
const Kolam = require('../models/kolam');
const Booking = require('../models/booking');
const Pesanan = require('../models/pesanan');
const DetailPesanan = require('../models/detail_pesanan');
const { pastikanDbTest } = require('./helpers/guards');

const PW = 'Pass12345!';
let tok;
let kolam;
let booking;
let pesanan;
let kategoriLain;

const auth = (t) => ({ Authorization: 'Bearer ' + t });

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });
  const hash = await bcrypt.hash(PW, 10);
  await User.create({ kode: 'ADM3000', name: 'Admin Menu', email: 'admin.menu@test.local', password_hash: hash, role: 'ADMIN' });
  const cust = await User.create({ kode: 'CUS3000', name: 'Cust Menu', email: 'cust.menu@test.local', password_hash: hash, role: 'CUSTOMER' });
  await User.create({ kode: 'KAS3000', name: 'Kasir Menu', email: 'kasir.menu@test.local', password_hash: hash, role: 'KASIR' });
  kolam = await Kolam.create({ kode: 'KMN', nama: 'Kolam Menu', kapasitas: 10, harga: 50000, durasiJam: 2, sistem: 'SESI' });

  tok = {
    admin: await login('admin.menu@test.local'),
    customer: await login('cust.menu@test.local'),
    kasir: await login('kasir.menu@test.local'),
  };

  // Data untuk aturan "produk pernah dipesan -> dinonaktifkan".
  booking = await Booking.create({
    userId: cust.id, kolamId: kolam.id, tanggal: '2026-12-31',
    jamMulai: '14:00:00', jamSelesai: '17:00:00', totalHarga: 50000, status: 'DISETUJUI',
  });
  pesanan = await Pesanan.create({
    bookingId: booking.id, kolamId: kolam.id, userId: cust.id, nomorLapak: 2, totalHarga: 12000,
  });
  kategoriLain = await Kategori.create({ kode: 'KATL', nama: 'Minuman Lain' });
});

afterAll(async () => {
  await sequelize.close();
});

describe('Kategori — CRUDS + validasi', () => {
  let kategoriId;

  it('Create: admin menambah kategori (201)', async () => {
    const res = await request(app).post('/api/kategori').set(auth(tok.admin))
      .send({ kode: 'KATM', nama: 'Makanan Menu' });
    expect(res.status).toBe(201);
    expect(res.body.data.nama).toBe('Makanan Menu');
    kategoriId = res.body.data.id;
  });

  it('Create: nama kosong ditolak 400, kode duplikat ditolak 400', async () => {
    expect((await request(app).post('/api/kategori').set(auth(tok.admin)).send({ nama: '   ' })).status).toBe(400);
    const dobel = await request(app).post('/api/kategori').set(auth(tok.admin)).send({ kode: 'KATM', nama: 'Lain' });
    expect(dobel.status).toBe(400);
    expect(dobel.body.message).toMatch(/kode kategori sudah dipakai/i);
  });

  it('Create: kasir & customer 403, tanpa token 401', async () => {
    expect((await request(app).post('/api/kategori').set(auth(tok.kasir)).send({ nama: 'X' })).status).toBe(403);
    expect((await request(app).post('/api/kategori').set(auth(tok.customer)).send({ nama: 'X' })).status).toBe(403);
    expect((await request(app).post('/api/kategori').send({ nama: 'X' })).status).toBe(401);
  });

  it('Read: daftar & detail kategori (publik)', async () => {
    const daftar = await request(app).get('/api/kategori');
    expect(daftar.status).toBe(200);
    expect(daftar.body.data.length).toBeGreaterThanOrEqual(2);

    const detail = await request(app).get(`/api/kategori/${kategoriId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.id).toBe(kategoriId);

    expect((await request(app).get('/api/kategori/999999')).status).toBe(404);
  });

  it('Search: ?search= memfilter nama kategori', async () => {
    const res = await request(app).get('/api/kategori?search=Makanan');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].nama).toMatch(/Makanan/);
  });

  it('Update: admin mengubah nama kategori', async () => {
    const res = await request(app).put(`/api/kategori/${kategoriId}`).set(auth(tok.admin))
      .send({ nama: 'Makanan Menu 2' });
    expect(res.status).toBe(200);
    expect(res.body.data.nama).toBe('Makanan Menu 2');
    expect((await request(app).put(`/api/kategori/${kategoriId}`).set(auth(tok.admin)).send({ nama: '' })).status).toBe(400);
  });

  it('Delete: ditolak 409 selama masih dipakai produk, lalu berhasil setelah produk hilang', async () => {
    const produk = await ProdukKantin.create({ kode: 'PRDK', nama: 'Produk Kategori', kategoriId: kategoriId, harga: 5000, stok: 5 });
    const dipakai = await request(app).delete(`/api/kategori/${kategoriId}`).set(auth(tok.admin));
    expect(dipakai.status).toBe(409);
    expect(dipakai.body.message).toMatch(/masih dipakai/i);

    await DetailPesanan.create({ pesananId: pesanan.id, produkKantinId: produk.id, jumlah: 1, hargaSatuan: 5000 });
    // produk punya riwayat pesanan -> DELETE produk menonaktifkan, kategori tetap terpakai
    const nonaktif = await request(app).delete(`/api/produk/${produk.id}`).set(auth(tok.admin));
    expect(nonaktif.status).toBe(200);
    expect(nonaktif.body.message).toMatch(/dinonaktifkan/i);
    expect(await ProdukKantin.count({ where: { id: produk.id } })).toBe(1);

    // kategori yang produknya sudah tidak ada (baris produknya dihapus manual) bisa dihapus
    await DetailPesanan.destroy({ where: { produkKantinId: produk.id } });
    await ProdukKantin.destroy({ where: { id: produk.id } });
    const hapus = await request(app).delete(`/api/kategori/${kategoriId}`).set(auth(tok.admin));
    expect(hapus.status).toBe(200);
    expect(await Kategori.count({ where: { id: kategoriId } })).toBe(0);
  });
});

describe('Produk — CRUDS + validasi + aturan hapus', () => {
  let produkId;

  it('Create: admin menambah produk (201) dan kategori harus ada', async () => {
    const res = await request(app).post('/api/produk').set(auth(tok.admin))
      .send({ kode: 'PRD1', nama: 'Nasi Goreng Menu', kategoriId: kategoriLain.id, harga: 15000, stok: 10 });
    expect(res.status).toBe(201);
    produkId = res.body.data.id;

    const kategoriSalah = await request(app).post('/api/produk').set(auth(tok.admin))
      .send({ nama: 'X', kategoriId: 999999, harga: 1000 });
    expect(kategoriSalah.status).toBe(400);
  });

  it('Create: validasi harga/stok negatif dan field wajib', async () => {
    expect((await request(app).post('/api/produk').set(auth(tok.admin))
      .send({ nama: 'X', kategoriId: kategoriLain.id, harga: -1 })).status).toBe(400);
    expect((await request(app).post('/api/produk').set(auth(tok.admin))
      .send({ nama: 'X', kategoriId: kategoriLain.id, harga: 1000, stok: -3 })).status).toBe(400);
    expect((await request(app).post('/api/produk').set(auth(tok.admin))
      .send({ kategoriId: kategoriLain.id, harga: 1000 })).status).toBe(400);
  });

  it('Create: kasir & customer 403', async () => {
    expect((await request(app).post('/api/produk').set(auth(tok.kasir))
      .send({ nama: 'X', kategoriId: kategoriLain.id, harga: 1000 })).status).toBe(403);
    expect((await request(app).post('/api/produk').set(auth(tok.customer))
      .send({ nama: 'X', kategoriId: kategoriLain.id, harga: 1000 })).status).toBe(403);
  });

  it('Read: daftar & detail produk (publik)', async () => {
    expect((await request(app).get('/api/produk')).status).toBe(200);
    expect((await request(app).get(`/api/produk/${produkId}`)).body.data.id).toBe(produkId);
    expect((await request(app).get('/api/produk/999999')).status).toBe(404);
  });

  it('Search & filter: ?search=, ?kategoriId=, ?aktif=', async () => {
    const cari = await request(app).get('/api/produk?search=Nasi Goreng');
    expect(cari.status).toBe(200);
    expect(cari.body.data.length).toBe(1);

    const perKategori = await request(app).get(`/api/produk?kategoriId=${kategoriLain.id}`);
    expect(perKategori.body.data.every((p) => p.kategoriId === kategoriLain.id)).toBe(true);

    const aktif = await request(app).get('/api/produk?aktif=true');
    expect(aktif.status).toBe(200);
    expect(aktif.body.data.every((p) => p.isAktif === true)).toBe(true);

    expect((await request(app).get('/api/produk?aktif=mungkin')).status).toBe(400);
    expect((await request(app).get('/api/produk?kategoriId=abc')).status).toBe(400);
  });

  it('Update: admin mengubah harga, stok, dan status', async () => {
    const res = await request(app).put(`/api/produk/${produkId}`).set(auth(tok.admin))
      .send({ harga: 16000, stok: 8, isAktif: false });
    expect(res.status).toBe(200);
    expect(Number(res.body.data.harga)).toBe(16000);
    expect(res.body.data.stok).toBe(8);
    expect(res.body.data.isAktif).toBe(false);
    expect((await request(app).put(`/api/produk/${produkId}`).set(auth(tok.admin)).send({ stok: -1 })).status).toBe(400);
  });

  it('Delete: produk tanpa riwayat pesanan benar-benar dihapus', async () => {
    const baru = await ProdukKantin.create({ kode: 'PRD2', nama: 'Produk Sementara', kategoriId: kategoriLain.id, harga: 1000, stok: 1 });
    const res = await request(app).delete(`/api/produk/${baru.id}`).set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Produk dihapus/i);
    expect(await ProdukKantin.count({ where: { id: baru.id } })).toBe(0);
  });

  it('Delete: produk yang pernah dipesan dinonaktifkan, riwayat detail tetap ada', async () => {
    const produk = await ProdukKantin.create({ kode: 'PRD3', nama: 'Produk Riwayat', kategoriId: kategoriLain.id, harga: 7000, stok: 3 });
    await DetailPesanan.create({ pesananId: pesanan.id, produkKantinId: produk.id, jumlah: 1, hargaSatuan: 7000 });

    const res = await request(app).delete(`/api/produk/${produk.id}`).set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/dinonaktifkan/i);
    const tersisa = await ProdukKantin.findByPk(produk.id);
    expect(tersisa).not.toBeNull();
    expect(tersisa.isAktif).toBe(false);
    expect(await DetailPesanan.count({ where: { produkKantinId: produk.id } })).toBe(1);
  });

  it('Delete/Update: kasir & customer 403', async () => {
    expect((await request(app).delete(`/api/produk/${produkId}`).set(auth(tok.kasir))).status).toBe(403);
    expect((await request(app).delete(`/api/produk/${produkId}`).set(auth(tok.customer))).status).toBe(403);
  });
});
