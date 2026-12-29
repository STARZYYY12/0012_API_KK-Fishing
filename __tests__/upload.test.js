// Tes Fase 4: penyimpanan file lokal (foto produk + bukti bayar) — DB kk_fishing_test.
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const { pastikanDbTest } = require('./helpers/guards');
const { applyMigrationsSemua } = require('./helpers/migrateTestDb');

const User = require('../models/user');
const Kolam = require('../models/kolam');
const Booking = require('../models/booking');
const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');
const Transaksi = require('../models/transaksi');

const PW = 'Pass12345!';
const auth = (t) => ({ Authorization: 'Bearer ' + t });
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const AKAR = path.join(__dirname, '..');

let admin, kolam, kategori, produk, booking;
let tok;
const berkasDibuat = [];

function catatBerkas(urlRelatif) {
  berkasDibuat.push(path.join(AKAR, urlRelatif.replace(/^\//, '')));
}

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
  admin = await User.create({ kode: 'ADM01', name: 'Admin Upload', email: 'admin.up@test.local', password_hash: hash, role: 'ADMIN' });
  await User.create({ kode: 'KSR01', name: 'Kasir Upload', email: 'kasir.up@test.local', password_hash: hash, role: 'KASIR' });
  const customer = await User.create({ kode: 'CUS01', name: 'Customer Upload', email: 'cust.up@test.local', password_hash: hash, role: 'CUSTOMER' });

  kolam = await Kolam.create({ kode: 'KL01', nama: 'Kolam Upload', harga: 50000 });
  kategori = await Kategori.create({ kode: 'KT01', nama: 'Makanan' });
  produk = await ProdukKantin.create({ kode: 'PD01', nama: 'Nasi Upload', kategoriId: kategori.id, harga: 10000, stok: 5 });
  booking = await Booking.create({
    userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-20', jamMulai: '08:00', jamSelesai: '10:00',
    totalHarga: 100000, status: 'DISETUJUI',
  });

  tok = {
    admin: await login('admin.up@test.local'),
    kasir: await login('kasir.up@test.local'),
    customer: await login('cust.up@test.local'),
  };
});

afterAll(async () => {
  // Bersihkan file uji supaya folder uploads/ tidak menumpuk.
  for (const f of berkasDibuat) fs.rm(f, { force: true }, () => {});
  await sequelize.close();
});

describe('Foto produk: hak akses', () => {
  it('kasir upload -> 403', async () => {
    const res = await request(app).post(`/api/produk/${produk.id}/foto`).set(auth(tok.kasir))
      .attach('foto', PNG, { filename: 'foto.png', contentType: 'image/png' });
    expect(res.status).toBe(403);
  });

  it('customer upload -> 403', async () => {
    const res = await request(app).post(`/api/produk/${produk.id}/foto`).set(auth(tok.customer))
      .attach('foto', PNG, { filename: 'foto.png', contentType: 'image/png' });
    expect(res.status).toBe(403);
  });

  it('tanpa token -> 401', async () => {
    const res = await request(app).post(`/api/produk/${produk.id}/foto`)
      .attach('foto', PNG, { filename: 'foto.png', contentType: 'image/png' });
    expect(res.status).toBe(401);
  });
});

describe('Foto produk: validasi file', () => {
  it('PDF ditolak -> 400', async () => {
    const res = await request(app).post(`/api/produk/${produk.id}/foto`).set(auth(tok.admin))
      .attach('foto', Buffer.from('%PDF-1.4'), { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/JPEG atau PNG/i);
  });

  it('lebih dari 2 MB ditolak -> 400', async () => {
    const besar = Buffer.alloc(2 * 1024 * 1024 + 2048, 1);
    const res = await request(app).post(`/api/produk/${produk.id}/foto`).set(auth(tok.admin))
      .attach('foto', besar, { filename: 'besar.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/2 MB/i);
  });

  it('tanpa file -> 400', async () => {
    const res = await request(app).post(`/api/produk/${produk.id}/foto`).set(auth(tok.admin));
    expect(res.status).toBe(400);
  });

  it('produk tidak ada -> 404', async () => {
    const res = await request(app).post('/api/produk/999999/foto').set(auth(tok.admin))
      .attach('foto', PNG, { filename: 'foto.png', contentType: 'image/png' });
    expect(res.status).toBe(404);
  });
});

describe('Foto produk: simpan & layani sebagai URL', () => {
  let urlPertama;

  it('admin upload PNG -> 201, path /uploads/produk/... tercatat', async () => {
    const res = await request(app).post(`/api/produk/${produk.id}/foto`).set(auth(tok.admin))
      .attach('foto', PNG, { filename: 'nasi.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.data.fotoUrl).toMatch(/^\/uploads\/produk\/produk-\d+-[a-f0-9]+\.png$/);

    urlPertama = res.body.data.fotoUrl;
    catatBerkas(urlPertama);

    // tercatat di database
    const diDb = await ProdukKantin.findByPk(produk.id);
    expect(diDb.fotoUrl).toBe(urlPertama);
    // file benar-benar ada di disk
    expect(fs.existsSync(path.join(AKAR, urlPertama.replace(/^\//, '')))).toBe(true);
  });

  it('URL statis bisa diakses tanpa token (untuk Android)', async () => {
    const res = await request(app).get(urlPertama);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/png/);
  });

  it('upload foto baru menghapus file lama', async () => {
    const res = await request(app).post(`/api/produk/${produk.id}/foto`).set(auth(tok.admin))
      .attach('foto', PNG, { filename: 'nasi2.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    catatBerkas(res.body.data.fotoUrl);

    expect(res.body.data.fotoUrl).not.toBe(urlPertama);
    expect(fs.existsSync(path.join(AKAR, urlPertama.replace(/^\//, '')))).toBe(false);
    expect(fs.existsSync(path.join(AKAR, res.body.data.fotoUrl.replace(/^\//, '')))).toBe(true);
  });
});

describe('Bukti bayar: file dilayani lewat URL', () => {
  let trx;

  it('transaksi TRANSFER + upload bukti -> path /uploads/transaksi/... dan bisa diakses', async () => {
    const buat = await request(app).post('/api/transaksi').set(auth(tok.kasir))
      .send({ bookingId: booking.id, metodeBayar: 'TRANSFER' });
    expect(buat.status).toBe(201);
    trx = buat.body.data;

    const up = await request(app).post(`/api/transaksi/${trx.id}/bukti`).set(auth(tok.kasir))
      .attach('bukti', PNG, { filename: 'bukti.png', contentType: 'image/png' });
    expect(up.status).toBe(201);
    expect(up.body.data.buktiBayar).toMatch(/^uploads\/transaksi\/bukti-\d+-[a-f0-9]+\.png$/);
    catatBerkas(up.body.data.buktiBayar);

    const statis = await request(app).get(`/${up.body.data.buktiBayar}`);
    expect(statis.status).toBe(200);

    const kasirLihat = await request(app).get(`/api/transaksi/${trx.id}/bukti`).set(auth(tok.kasir));
    expect(kasirLihat.status).toBe(200);

    const adminLihat = await request(app).get(`/api/transaksi/${trx.id}/bukti`).set(auth(tok.admin));
    expect(adminLihat.status).toBe(403);
  });
});
