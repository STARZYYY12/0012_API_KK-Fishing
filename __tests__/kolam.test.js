// Tes detail kolam yang dikelola admin: jenis pemancingan, jumlah lapak (kapasitas),
// tarif per jam, dan durasi standar per sesi (durasiJam).
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kolam = require('../models/kolam');
const { pastikanDbTest } = require('./helpers/guards');

let tok = {};

const daftar = async (role, email, kode) => {
  await User.create({
    kode,
    name: `User ${role}`,
    email,
    password_hash: await bcrypt.hash('rahasia123', 10),
    role,
    is_active: true,
  });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'rahasia123' });
  return res.body.data.accessToken;
};

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });
  tok.admin = await daftar('ADMIN', 'admin.kolam@kkfishing.com', 'ADM900');
  tok.kasir = await daftar('KASIR', 'kasir.kolam@kkfishing.com', 'KSR900');
  tok.customer = await daftar('CUSTOMER', 'cust.kolam@kkfishing.com', 'CST900');
});

afterAll(async () => {
  await sequelize.close();
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('Detail kolam (admin)', () => {
  let kolamId;

  it('GET /api/kolam tanpa token tetap boleh (dipakai layar booking customer)', async () => {
    const res = await request(app).get('/api/kolam');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('admin membuat kolam lengkap: jenis pemancingan, lapak, tarif, durasi', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin)).send({
      kode: 'KF100',
      nama: 'Kolam Nila Preman',
      jenisIkan: 'Nila Merah',
      kapasitas: 18,
      harga: 60000,
      durasiJam: 2,
      status: 'TERSEDIA',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.jenisIkan).toBe('Nila Merah');
    expect(res.body.data.kapasitas).toBe(18);
    expect(Number(res.body.data.harga)).toBe(60000);
    expect(res.body.data.durasiJam).toBe(2);
    kolamId = res.body.data.id;
  });

  it('durasi default 1 jam bila tidak dikirim', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF101', nama: 'Kolam Tanpa Durasi' });
    expect(res.status).toBe(201);
    expect(res.body.data.durasiJam).toBe(1);
  });

  it('durasi 0 ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF102', nama: 'Kolam Durasi Nol', durasiJam: 0 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/durasi/i);
  });

  it('durasi 25 jam ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF103', nama: 'Kolam Durasi Kebesaran', durasiJam: 25 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/durasi/i);
  });

  it('durasi pecahan (1.5) ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF104', nama: 'Kolam Durasi Pecahan', durasiJam: 1.5 });
    expect(res.status).toBe(400);
  });

  it('jumlah lapak negatif ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF105', nama: 'Kolam Lapak Negatif', kapasitas: -3 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/lapak/i);
  });

  it('harga negatif ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF106', nama: 'Kolam Harga Negatif', harga: -1 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/harga/i);
  });

  it('nama kosong ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF107', nama: '   ' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/nama/i);
  });

  it('status tidak dikenal ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF108', nama: 'Kolam Status Aneh', status: 'LIBUR' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/status/i);
  });

  it('kode duplikat ditolak 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KF100', nama: 'Kolam Kode Sama' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/kode/i);
  });

  it('admin mengubah tarif, lapak, durasi, dan jenis pemancingan', async () => {
    const res = await request(app).put(`/api/kolam/${kolamId}`).set(auth(tok.admin)).send({
      harga: 75000,
      kapasitas: 30,
      durasiJam: 3,
      jenisIkan: 'Lele Sangkuriang',
      status: 'TERPAKAI',
    });
    expect(res.status).toBe(200);
    expect(Number(res.body.data.harga)).toBe(75000);
    expect(res.body.data.kapasitas).toBe(30);
    expect(res.body.data.durasiJam).toBe(3);
    expect(res.body.data.jenisIkan).toBe('Lele Sangkuriang');
    expect(res.body.data.status).toBe('TERPAKAI');
  });

  it('perubahan tersimpan di database (dibaca ulang lewat GET publik)', async () => {
    const res = await request(app).get(`/api/kolam/${kolamId}`);
    expect(res.status).toBe(200);
    const tersimpan = await Kolam.findByPk(kolamId);
    expect(tersimpan.durasiJam).toBe(3);
    expect(Number(tersimpan.harga)).toBe(75000);
    expect(res.body.data.nama).toBe('Kolam Nila Preman');
  });

  it('kasir tidak boleh mengubah detail kolam (403)', async () => {
    const res = await request(app).put(`/api/kolam/${kolamId}`).set(auth(tok.kasir))
      .send({ durasiJam: 5 });
    expect(res.status).toBe(403);
  });

  it('customer tidak boleh mengubah detail kolam (403)', async () => {
    const res = await request(app).put(`/api/kolam/${kolamId}`).set(auth(tok.customer))
      .send({ harga: 1 });
    expect(res.status).toBe(403);
  });

  it('tanpa token ditolak 401', async () => {
    const res = await request(app).put(`/api/kolam/${kolamId}`).send({ harga: 1 });
    expect(res.status).toBe(401);
  });

  it('kolam tidak ditemukan -> 404', async () => {
    const res = await request(app).put('/api/kolam/999999').set(auth(tok.admin))
      .send({ harga: 1000 });
    expect(res.status).toBe(404);
  });

  // REQ-KOL-4: hapus kolam ditolak selama masih ada booking aktif.
  it('hapus kolam ditolak 409 bila masih ada booking aktif', async () => {
    const Booking = require('../models/booking');
    const customer = await User.findOne({ where: { role: 'CUSTOMER' } });
    const kolam = await Kolam.create({ kode: 'KDEL', nama: 'Kolam Untuk Hapus', kapasitas: 5, harga: 30000, durasiJam: 1, sistem: 'SESI' });
    const booking = await Booking.create({
      userId: customer.id, kolamId: kolam.id, tanggal: '2026-12-31',
      jamMulai: '14:00:00', jamSelesai: '17:00:00', totalHarga: 30000, status: 'DISETUJUI',
    });

    const ditolak = await request(app).delete(`/api/kolam/${kolam.id}`).set(auth(tok.admin));
    expect(ditolak.status).toBe(409);
    expect(ditolak.body.message).toMatch(/booking aktif/i);
    expect(await Kolam.count({ where: { id: kolam.id } })).toBe(1);

    // Setelah booking selesai, kolam boleh dihapus.
    await booking.update({ status: 'SELESAI' });
    const hapus = await request(app).delete(`/api/kolam/${kolam.id}`).set(auth(tok.admin));
    expect(hapus.status).toBe(200);
    expect(await Kolam.count({ where: { id: kolam.id } })).toBe(0);
  });

  // REQ-KOL-5: pencarian nama/jenis ikan dan filter status.
  it('cari kolam berdasarkan nama/jenis ikan dan filter status', async () => {
    await Kolam.create({ kode: 'KSRC', nama: 'Kolam Patin Src', jenisIkan: 'Patin', kapasitas: 5, harga: 20000, durasiJam: 1, sistem: 'SESI', status: 'TERSEDIA' });
    await Kolam.create({ kode: 'KSRC2', nama: 'Kolam Tutup Src', jenisIkan: 'Nila', kapasitas: 5, harga: 20000, durasiJam: 1, sistem: 'SESI', status: 'TERPAKAI' });

    const perNama = await request(app).get('/api/kolam?search=Patin');
    expect(perNama.status).toBe(200);
    expect(perNama.body.data.length).toBe(1);
    expect(perNama.body.data[0].jenisIkan).toBe('Patin');

    const perJenis = await request(app).get('/api/kolam?search=nila');
    expect(perJenis.status).toBe(200);
    expect(perJenis.body.data.some((k) => k.nama.includes('Kolam Tutup Src'))).toBe(true);

    const perStatus = await request(app).get('/api/kolam?status=TERPAKAI');
    expect(perStatus.status).toBe(200);
    expect(perStatus.body.data.every((k) => k.status === 'TERPAKAI')).toBe(true);

    expect((await request(app).get('/api/kolam?status=NGARANG')).status).toBe(400);
  });
});
