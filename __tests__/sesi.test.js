// Tes jadwal sesi mancing yang ditentukan ADMIN + perilaku booking per sistem kolam.
//   sistem SESI   -> jam ditentukan admin lewat tabel sesi_kolam (mis. 14:00-17:00, 20:00-23:00)
//   sistem KILOAN -> kolam buka terus, total sewa 0 (bayar per kg saat timbang di kasir)
process.env.DB_NAME = 'kk_fishing_test';
// Waktu dibekukan (WIB) supaya aturan "sesi sudah dimulai / tanggal lampau" deterministik.
process.env.WAKTU_UJI = '2026-12-29T10:00:00+07:00';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const Booking = require('../models/booking');
const { pastikanDbTest } = require('./helpers/guards');

const PW = 'rahasia123';
const auth = (t) => ({ Authorization: 'Bearer ' + t });
const TGL = '2026-12-30';

let tok = {};
let kolamSesi;
let kolamKiloan;
let kolamLama;
let sesi1;
let sesi2;

const buatUser = async (role, email, kode) => {
  await User.create({
    kode,
    name: `User ${role}`,
    email,
    password_hash: await bcrypt.hash(PW, 10),
    role,
    is_active: true,
  });
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  return res.body.data.accessToken;
};

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });

  tok.admin = await buatUser('ADMIN', 'admin.sesi@kkfishing.com', 'ADM800');
  tok.kasir = await buatUser('KASIR', 'kasir.sesi@kkfishing.com', 'KSR800');
  tok.customer = await buatUser('CUSTOMER', 'cust.sesi@kkfishing.com', 'CST800');

  // Kolam galatama lele: tarif Rp60.000/jam, sistem sesi.
  kolamSesi = await Kolam.create({
    kode: 'KG01', nama: 'Kolam Galatama Lele', jenisIkan: 'Lele',
    kapasitas: 20, harga: 60000, durasiJam: 3, sistem: 'SESI',
  });
  // Kolam ikan mas: buka terus, bayar per kg, jam operasional 08:00-23:00.
  kolamKiloan = await Kolam.create({
    kode: 'KM01', nama: 'Kolam Ikan Mas', jenisIkan: 'Mas',
    kapasitas: 30, harga: 35000, sistem: 'KILOAN',
    jamBuka: '08:00', jamTutup: '23:00',
  });
  // Kolam lama tanpa jadwal sesi (perilaku Fase 2 tetap jalan).
  kolamLama = await Kolam.create({
    kode: 'KL01', nama: 'Kolam Lama Tanpa Sesi', jenisIkan: 'Nila',
    kapasitas: 10, harga: 50000, sistem: 'SESI',
  });
});

afterAll(async () => {
  await sequelize.close();
  delete process.env.WAKTU_UJI; // jangan bocor ke file tes lain (runInBand berbagi proses)
});

describe('Jadwal sesi (admin)', () => {
  it('GET /api/kolam/:id/sesi publik, awalnya kosong', async () => {
    const res = await request(app).get(`/api/kolam/${kolamSesi.id}/sesi`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('admin membuat Sesi 1 14:00-17:00', async () => {
    const res = await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`)
      .set(auth(tok.admin))
      .send({ nama: 'Sesi 1', jamMulai: '14:00', jamSelesai: '17:00' });
    expect(res.status).toBe(201);
    expect(res.body.data.nama).toBe('Sesi 1');
    expect(res.body.data.isAktif).toBe(true);
    sesi1 = res.body.data;
  });

  it('admin membuat Sesi 2 20:00-23:00', async () => {
    const res = await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`)
      .set(auth(tok.admin))
      .send({ nama: 'Sesi 2', jamMulai: '20:00', jamSelesai: '23:00' });
    expect(res.status).toBe(201);
    sesi2 = res.body.data;
  });

  it('sesi yang bertabrakan ditolak 400', async () => {
    const res = await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`)
      .set(auth(tok.admin))
      .send({ nama: 'Sesi Bentrok', jamMulai: '16:00', jamSelesai: '18:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/bertabrakan/i);
  });

  it('jamSelesai <= jamMulai ditolak 400', async () => {
    const res = await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`)
      .set(auth(tok.admin))
      .send({ nama: 'Sesi Terbalik', jamMulai: '17:00', jamSelesai: '14:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/lebih besar/i);
  });

  it('nama sesi kosong ditolak 400', async () => {
    const res = await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`)
      .set(auth(tok.admin))
      .send({ nama: '  ', jamMulai: '08:00', jamSelesai: '09:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/nama/i);
  });

  it('kolam tidak ditemukan -> 404', async () => {
    const res = await request(app).post('/api/kolam/999999/sesi')
      .set(auth(tok.admin))
      .send({ nama: 'Sesi Hantu', jamMulai: '08:00', jamSelesai: '09:00' });
    expect(res.status).toBe(404);
  });

  it('kasir & customer tidak boleh membuat sesi (403), tanpa token 401', async () => {
    const body = { nama: 'Sesi Kasir', jamMulai: '06:00', jamSelesai: '07:00' };
    expect((await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`).set(auth(tok.kasir)).send(body)).status).toBe(403);
    expect((await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`).set(auth(tok.customer)).send(body)).status).toBe(403);
    expect((await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`).send(body)).status).toBe(401);
  });

  it('GET publik menampilkan 2 sesi urut jam', async () => {
    const res = await request(app).get(`/api/kolam/${kolamSesi.id}/sesi`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].jamMulai).toMatch(/^14:00/);
    expect(res.body.data[1].jamMulai).toMatch(/^20:00/);
  });

  it('admin mengubah jam Sesi 1 menjadi 13:00-16:30', async () => {
    const res = await request(app).put(`/api/kolam/${kolamSesi.id}/sesi/${sesi1.id}`)
      .set(auth(tok.admin))
      .send({ jamMulai: '13:00', jamSelesai: '16:30' });
    expect(res.status).toBe(200);
    expect(res.body.data.jamMulai).toMatch(/^13:00/);
    expect(res.body.data.jamSelesai).toMatch(/^16:30/);
  });

  it('ubah jam yang bertabrakan ditolak 400', async () => {
    const res = await request(app).put(`/api/kolam/${kolamSesi.id}/sesi/${sesi1.id}`)
      .set(auth(tok.admin))
      .send({ jamMulai: '18:00', jamSelesai: '21:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/bertabrakan/i);
  });

  it('admin menonaktifkan Sesi 2', async () => {
    const res = await request(app).put(`/api/kolam/${kolamSesi.id}/sesi/${sesi2.id}`)
      .set(auth(tok.admin))
      .send({ isAktif: false });
    expect(res.status).toBe(200);
    expect(res.body.data.isAktif).toBe(false);
  });

  it('sesi dihapus bisa dibuat lagi dengan nama lain', async () => {
    const buat = await request(app).post(`/api/kolam/${kolamSesi.id}/sesi`)
      .set(auth(tok.admin))
      .send({ nama: 'Sesi Malam', jamMulai: '20:00', jamSelesai: '23:00' });
    expect(buat.status).toBe(201);
    const hapus = await request(app).delete(`/api/kolam/${kolamSesi.id}/sesi/${buat.body.data.id}`)
      .set(auth(tok.admin));
    expect(hapus.status).toBe(200);
  });
});

describe('Booking memakai sesi (kolam sistem SESI)', () => {
  it('tanpa sesiId ditolak 400 karena kolam punya jadwal', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamSesi.id, tanggal: TGL, jamMulai: '09:00', jamSelesai: '10:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sesiId wajib/i);
  });

  it('booking Sesi 1: jam dari admin, total = tarif PER SESI (tidak dikali durasi)', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamSesi.id, tanggal: TGL, sesiId: sesi1.id });
    expect(res.status).toBe(201);
    expect(res.body.data.sesiId).toBe(sesi1.id);
    expect(res.body.data.jamMulai).toMatch(/^13:00/);
    expect(res.body.data.jamSelesai).toMatch(/^16:30/);
    // Harga SESI = tarif per sesi per peserta (60000), bukan per jam
    expect(Number(res.body.data.totalHarga)).toBe(60000);
  });

  it('jam kiriman klien diabaikan bila sesi dipilih', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamSesi.id, tanggal: '2026-12-31', sesiId: sesi1.id, jamMulai: '01:00', jamSelesai: '02:00' });
    expect(res.status).toBe(201);
    expect(res.body.data.jamMulai).toMatch(/^13:00/);
    expect(Number(res.body.data.totalHarga)).toBe(60000);
  });

  it('booking ganda di sesi + tanggal yang sama ditolak 400', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamSesi.id, tanggal: TGL, sesiId: sesi1.id });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sudah punya booking/i);
  });

  it('sesi nonaktif tidak bisa dipakai booking', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamSesi.id, tanggal: TGL, sesiId: sesi2.id });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/tidak aktif/i);
  });

  it('sesi milik kolam lain ditolak 400', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamLama.id, tanggal: TGL, sesiId: sesi1.id });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Sesi tidak ditemukan/i);
  });

  it('kolam SESI tanpa jadwal sesi tetap ditolak 400 (sesiId wajib)', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamLama.id, tanggal: TGL, jamMulai: '09:00', jamSelesai: '11:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sesiId wajib/i);
  });
});

describe('Booking kolam KILOAN (jam operasional 08:00-23:00)', () => {
  it('tanpa jam kedatangan diterima, jamSelesai tidak dipakai, total sewa 0', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamKiloan.id, tanggal: '2027-01-02' });
    expect(res.status).toBe(201);
    expect(res.body.data.jamMulai).toBeNull();
    expect(res.body.data.jamSelesai).toBeNull();
    expect(Number(res.body.data.totalHarga)).toBe(0);
    expect(res.body.data.sesiId).toBeNull();
  });

  it('jam kedatangan di dalam jam buka-tutup diterima', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamKiloan.id, tanggal: '2027-01-03', jamMulai: '09:00' });
    expect(res.status).toBe(201);
    expect(res.body.data.jamMulai).toMatch(/^09:00/);
  });

  it('jam kedatangan sebelum jam buka ditolak 400', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamKiloan.id, tanggal: '2027-01-03', jamMulai: '06:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/antara 08:00 dan 23:00/i);
  });

  it('jam kedatangan setelah jam tutup ditolak 400', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamKiloan.id, tanggal: '2027-01-03', jamMulai: '23:30' });
    expect(res.status).toBe(400);
  });

  it('transaksi booking kiloan dihitung dari berat x harga per kg', async () => {
    const booking = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamKiloan.id, tanggal: '2027-01-04', jamMulai: '15:00' });
    expect(booking.status).toBe(201);

    const res = await request(app).post('/api/transaksi').set(auth(tok.admin))
      .send({ bookingId: booking.body.data.id, metodeBayar: 'TUNAI', beratKg: 2 });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.beratKg)).toBe(2);
    expect(Number(res.body.data.totalBayar)).toBe(2 * Number(kolamKiloan.harga));
  });

  it('transaksi untuk kolam SESI tanpa total tetap ditolak 400', async () => {
    const booking = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamSesi.id, tanggal: '2027-01-05', sesiId: sesi1.id });
    expect(booking.status).toBe(201);
    // total normal (60000 x 3.5 jam) -> transaksi boleh; total 0 dipaksa lewat DB untuk uji aturan
    await Booking.update({ totalHarga: 0 }, { where: { id: booking.body.data.id } });
    const res = await request(app).post('/api/transaksi').set(auth(tok.admin))
      .send({ bookingId: booking.body.data.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/belum punya total/i);
  });
});

describe('Sistem kolam', () => {
  it('GET /api/kolam memuat field sistem dan durasiJam', async () => {
    const res = await request(app).get('/api/kolam');
    const kiloan = res.body.data.find((k) => k.kode === 'KM01');
    expect(kiloan.sistem).toBe('KILOAN');
    expect(kiloan.durasiJam).toBe(1);
  });

  it('admin bisa mengubah sistem kolam', async () => {
    const res = await request(app).put(`/api/kolam/${kolamKiloan.id}`).set(auth(tok.admin))
      .send({ sistem: 'SESI' });
    expect(res.status).toBe(200);
    expect(res.body.data.sistem).toBe('SESI');
    // Kembalikan ke KILOAN beserta jam operasional (CHECK mewajibkan jam untuk KILOAN).
    const balik = await request(app).put(`/api/kolam/${kolamKiloan.id}`).set(auth(tok.admin))
      .send({ sistem: 'KILOAN', jamBuka: '08:00', jamTutup: '23:00' });
    expect(balik.status).toBe(200);
    expect(balik.body.data.sistem).toBe('KILOAN');
  });

  it('sistem tidak dikenal ditolak 400', async () => {
    const res = await request(app).put(`/api/kolam/${kolamKiloan.id}`).set(auth(tok.admin))
      .send({ sistem: 'HARIAN' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sistem/i);
  });

  it('sesi ikut terhapus bila kolam dihapus (cascade di DB nyata; di tes dicek manual)', async () => {
    const kolam = await Kolam.create({ kode: 'KZ99', nama: 'Kolam Sementara', harga: 10000 });
    const sesi = await SesiKolam.create({
      kolamId: kolam.id, nama: 'Sesi Sementara', jamMulai: '08:00', jamSelesai: '09:00',
    });
    await SesiKolam.destroy({ where: { kolamId: kolam.id } });
    await kolam.destroy();
    expect(await SesiKolam.findByPk(sesi.id)).toBeNull();
  });
});
