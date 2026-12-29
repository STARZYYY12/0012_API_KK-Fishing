// Tes jam sesi & jam operasional (spesifikasi "jam sesi dan jam operasional").
// Waktu server dibekukan lewat WAKTU_UJI supaya deterministik, zona Asia/Jakarta.
process.env.DB_NAME = 'kk_fishing_test';
process.env.WAKTU_UJI = '2026-12-30T13:30:00+07:00';
require('dotenv').config();

const path = require('path');
const { execFileSync } = require('child_process');
const fs = require('fs');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const { pastikanDbTest } = require('./helpers/guards');

const PW = 'rahasia123';
const HARI_INI = '2026-12-30';
const BESOK = '2026-12-31';
const KEMARIN = '2026-12-29';
const auth = (t) => ({ Authorization: 'Bearer ' + t });
const wib = (jam) => {
  process.env.WAKTU_UJI = `2026-12-30T${jam}+07:00`;
};

let tok = {};
let galatama;
let kiloan;
let sesi1;
let sesi2;
let sesiKecil;

const buatUser = async (role, email, kode) => {
  await User.create({
    kode, name: `User ${role}`, email,
    password_hash: await bcrypt.hash(PW, 10), role, is_active: true,
  });
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  return res.body.data.accessToken;
};

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });

  tok.admin = await buatUser('ADMIN', 'admin.jam@kkfishing.com', 'ADM700');
  tok.customer = await buatUser('CUSTOMER', 'cust1.jam@kkfishing.com', 'CST700');
  tok.customer2 = await buatUser('CUSTOMER', 'cust2.jam@kkfishing.com', 'CST701');

  galatama = await Kolam.create({
    kode: 'KGL1', nama: 'Galatama Lele', jenisIkan: 'Lele',
    kapasitas: 20, harga: 50000, durasiJam: 3, sistem: 'SESI',
  });
  kiloan = await Kolam.create({
    kode: 'KMS1', nama: 'Ikan Mas Kiloan', jenisIkan: 'Mas',
    kapasitas: 30, harga: 35000, sistem: 'KILOAN',
    jamBuka: '08:00', jamTutup: '23:00',
  });

  sesi1 = await SesiKolam.create({ kolamId: galatama.id, nama: 'Sesi 1', jamMulai: '14:00', jamSelesai: '17:00' });
  sesi2 = await SesiKolam.create({ kolamId: galatama.id, nama: 'Sesi 2', jamMulai: '20:00', jamSelesai: '23:00' });
  sesiKecil = await SesiKolam.create({ kolamId: galatama.id, nama: 'Sesi Kecil', jamMulai: '08:00', jamSelesai: '09:00', kuota: 1 });
});

afterAll(async () => {
  await sequelize.close();
  delete process.env.WAKTU_UJI;
});

describe('CHECK constraint jam operasional (dipasang seperti migration)', () => {
  beforeAll(async () => {
    await sequelize.query('ALTER TABLE kolam DROP CONSTRAINT IF EXISTS chk_kolam_jam_operasional');
    await sequelize.query(`ALTER TABLE kolam ADD CONSTRAINT chk_kolam_jam_operasional CHECK (
      (sistem = 'KILOAN' AND jam_buka IS NOT NULL AND jam_tutup IS NOT NULL AND jam_buka < jam_tutup)
      OR (sistem = 'SESI' AND jam_buka IS NULL AND jam_tutup IS NULL))`);
  });

  it('kolam KILOAN tanpa jam buka/tutup ditolak database', async () => {
    await expect(Kolam.create({ kode: 'KX1', nama: 'Kiloan Tanpa Jam', harga: 1000, sistem: 'KILOAN' }))
      .rejects.toThrow();
  });

  it('kolam KILOAN dengan jam terbalik ditolak database', async () => {
    await expect(Kolam.create({
      kode: 'KX2', nama: 'Kiloan Terbalik', harga: 1000, sistem: 'KILOAN',
      jamBuka: '23:00', jamTutup: '08:00',
    })).rejects.toThrow();
  });

  it('kolam SESI dengan jam operasional ditolak database', async () => {
    await expect(Kolam.create({
      kode: 'KX3', nama: 'Sesi Pakai Jam', harga: 1000, sistem: 'SESI',
      jamBuka: '08:00', jamTutup: '17:00',
    })).rejects.toThrow();
  });

  it('kolam SESI tanpa jam operasional diterima', async () => {
    const k = await Kolam.create({ kode: 'KX4', nama: 'Sesi Benar', harga: 1000, sistem: 'SESI' });
    expect(k.jamBuka).toBeNull();
    expect(k.jamTutup).toBeNull();
  });
});

describe('Validasi API kolam (jam operasional)', () => {
  it('admin membuat kolam KILOAN tanpa jam -> 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KA1', nama: 'Kiloan Baru', harga: 35000, sistem: 'KILOAN' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/jamBuka dan jamTutup/i);
  });

  it('jamBuka >= jamTutup -> 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KA2', nama: 'Kiloan Terbalik', harga: 35000, sistem: 'KILOAN', jamBuka: '20:00', jamTutup: '08:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/lebih kecil/i);
  });

  it('kolam SESI dengan jam operasional -> 400', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KA3', nama: 'Sesi Pakai Jam', harga: 50000, sistem: 'SESI', jamBuka: '08:00', jamTutup: '17:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/tidak boleh punya jamBuka/i);
  });

  it('kolam KILOAN lengkap -> 201 dan jam tersimpan', async () => {
    const res = await request(app).post('/api/kolam').set(auth(tok.admin))
      .send({ kode: 'KA4', nama: 'Kiloan Lengkap', harga: 35000, sistem: 'KILOAN', jamBuka: '08:00', jamTutup: '23:00' });
    expect(res.status).toBe(201);
    expect(String(res.body.data.jamBuka)).toMatch(/^08:00/);
    expect(String(res.body.data.jamTutup)).toMatch(/^23:00/);
  });
});

describe('Booking SESI: aturan waktu (WIB)', () => {
  it('jam 13:30, sesi 14:00 hari ini masih bisa dipesan', async () => {
    wib('13:30:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: galatama.id, tanggal: HARI_INI, sesiId: sesi1.id });
    expect(res.status).toBe(201);
    expect(res.body.data.jamMulai).toMatch(/^14:00/);
    expect(res.body.data.jamSelesai).toMatch(/^17:00/);
    expect(Number(res.body.data.totalHarga)).toBe(50000); // tarif per sesi (bukan x 3 jam)
  });

  it('jam 14:30, sesi 14:00 hari ini ditolak karena sudah dimulai', async () => {
    wib('14:30:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer2))
      .send({ kolamId: galatama.id, tanggal: HARI_INI, sesiId: sesi1.id });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sudah dimulai atau lewat/i);
  });

  it('sesi 20:00 hari ini tetap bisa dipesan sore ini', async () => {
    wib('14:30:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer2))
      .send({ kolamId: galatama.id, tanggal: HARI_INI, sesiId: sesi2.id });
    expect(res.status).toBe(201);
  });

  it('tanggal kemarin ditolak', async () => {
    wib('13:30:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: galatama.id, tanggal: KEMARIN, sesiId: sesi1.id });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sudah lewat/i);
  });

  it('tanggal besok diterima', async () => {
    wib('13:30:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: galatama.id, tanggal: BESOK, sesiId: sesi1.id });
    expect(res.status).toBe(201);
  });

  it('kuota sesi penuh ditolak', async () => {
    wib('07:00:00'); // sesi 08:00 belum mulai
    const satu = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: galatama.id, tanggal: BESOK, sesiId: sesiKecil.id });
    expect(satu.status).toBe(201);
    const dua = await request(app).post('/api/bookings').set(auth(tok.customer2))
      .send({ kolamId: galatama.id, tanggal: BESOK, sesiId: sesiKecil.id });
    expect(dua.status).toBe(400);
    expect(dua.body.message).toMatch(/penuh/i);
  });
});

describe('Booking KILOAN: jam kedatangan & jam tutup', () => {
  it('tanpa jam kedatangan diterima (total 0)', async () => {
    wib('13:30:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kiloan.id, tanggal: BESOK });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.totalHarga)).toBe(0);
  });

  it('jam kedatangan 09:00 diterima, 06:00 dan 23:30 ditolak', async () => {
    wib('13:30:00');
    const ok = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kiloan.id, tanggal: BESOK, jamMulai: '09:00' });
    expect(ok.status).toBe(201);

    const pagi = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kiloan.id, tanggal: BESOK, jamMulai: '06:00' });
    expect(pagi.status).toBe(400);

    const malam = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kiloan.id, tanggal: BESOK, jamMulai: '23:30' });
    expect(malam.status).toBe(400);
  });

  it('hari ini setelah jam tutup (23:30) ditolak', async () => {
    wib('23:30:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kiloan.id, tanggal: HARI_INI });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sudah tutup/i);
  });

  it('hari ini sebelum tutup masih diterima', async () => {
    wib('22:00:00');
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kiloan.id, tanggal: HARI_INI });
    expect(res.status).toBe(201);
  });
});

describe('Endpoint ketersediaan', () => {
  it('kolam SESI: mengembalikan jam sesi, terisi, sisa kuota, dan status bisa dipesan', async () => {
    wib('14:30:00');
    const res = await request(app).get(`/api/kolam/${galatama.id}/ketersediaan?tanggal=${HARI_INI}`);
    expect(res.status).toBe(200);
    expect(res.body.data.tipe).toBe('SESI');
    const s1 = res.body.data.sesi.find((s) => s.id === sesi1.id);
    expect(s1.jamMulai).toMatch(/^14:00/);
    expect(s1.terisi).toBe(1);
    expect(s1.kuota).toBe(20);
    expect(s1.sisaKuota).toBe(19);
    expect(s1.bisaDipesan).toBe(false);
    expect(s1.alasan).toMatch(/sudah dimulai/i);
    const s2 = res.body.data.sesi.find((s) => s.id === sesi2.id);
    expect(s2.bisaDipesan).toBe(true);
  });

  it('kolam KILOAN: mengembalikan jam buka & tutup + sisa kuota', async () => {
    wib('13:30:00');
    const res = await request(app).get(`/api/kolam/${kiloan.id}/ketersediaan?tanggal=${BESOK}`);
    expect(res.status).toBe(200);
    expect(res.body.data.tipe).toBe('KILOAN');
    expect(String(res.body.data.jamBuka)).toMatch(/^08:00/);
    expect(String(res.body.data.jamTutup)).toMatch(/^23:00/);
    expect(res.body.data.kuota).toBe(30);
    expect(res.body.data.terisi).toBeGreaterThanOrEqual(0);
    expect(res.body.data.bisaDipesan).toBe(true);
  });

  it('tanggal tidak valid -> 400, kolam tidak ada -> 404', async () => {
    expect((await request(app).get(`/api/kolam/${kiloan.id}/ketersediaan?tanggal=2026-13-99`)).status).toBe(400);
    expect((await request(app).get('/api/kolam/999999/ketersediaan')).status).toBe(404);
  });
});

describe('Seed development', () => {
  const env = {
    ...process.env,
    DB_NAME: 'kk_fishing_test',
    NODE_ENV: 'development',
    ADMIN_EMAIL: 'seed.admin@kkfishing.com',
    ADMIN_PASSWORD: 'seedadmin123',
    KASIR_EMAIL: 'seed.kasir@kkfishing.com',
    KASIR_PASSWORD: 'seedkasir123',
  };

  const jalankanSeed = () => execFileSync('node', ['scripts/seed-dev.js'], {
    cwd: path.join(__dirname, '..'),
    env,
    encoding: 'utf8',
  });

  it('skrip seed tidak menyimpan password di dalam kode', () => {
    const sumber = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'seed-dev.js'), 'utf8');
    expect(sumber).not.toMatch(/Admingacor|Kasirgacor|seedadmin123|seedkasir123/);
    expect(sumber).toMatch(/process\.env\.ADMIN_PASSWORD/);
  });

  it('dijalankan dua kali tidak membuat duplikasi', async () => {
    jalankanSeed();
    const setelah1 = {
      kolam: await Kolam.count(),
      sesi: await SesiKolam.count(),
      admin: await User.count({ where: { role: 'ADMIN' } }),
      kasir: await User.count({ where: { role: 'KASIR' } }),
    };
    jalankanSeed();
    const setelah2 = {
      kolam: await Kolam.count(),
      sesi: await SesiKolam.count(),
      admin: await User.count({ where: { role: 'ADMIN' } }),
      kasir: await User.count({ where: { role: 'KASIR' } }),
    };
    expect(setelah2).toEqual(setelah1);
    expect(setelah1.sesi).toBeGreaterThanOrEqual(2);
  }, 60000);
});
