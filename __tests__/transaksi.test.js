// Tes Fase 2 (transaksi) memakai database KHUSUS: kk_fishing_test (bukan dev).
process.env.DB_NAME = 'kk_fishing_test';
// Waktu server dibekukan supaya aturan "tanggal/sesi lampau" deterministik (WIB).
process.env.WAKTU_UJI = '2026-12-28T08:00:00+07:00';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const { applyMigrationsSemua } = require('./helpers/migrateTestDb');
const { pastikanDbTest } = require('./helpers/guards');

const User = require('../models/user');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const Booking = require('../models/booking');
const Pesanan = require('../models/pesanan');
const Transaksi = require('../models/transaksi');

const PW = 'Pass12345!';
const HARI = '2026-12-28';
const HARI_INI = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); // tanggal Asia/Jakarta

let admin, customer, kasir;
let kolam, kolamTanpaTarif, booking, bookingDua, pesanan;
let sesiPagi, sesiSiang, sesiSore;
let tok;

const auth = (t) => ({ Authorization: 'Bearer ' + t });

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true }); // skema bersih dari model
  await applyMigrationsSemua(sequelize); // CHECK constraint + unique index (sama seperti dev)

  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ kode: 'ADM01', name: 'Admin Test', email: 'admin.trx@test.local', password_hash: hash, role: 'ADMIN' });
  customer = await User.create({ kode: 'CUS01', name: 'Cust Test', email: 'cust.trx@test.local', password_hash: hash, role: 'CUSTOMER' });
  kasir = await User.create({ kode: 'KAS01', name: 'Kasir Test', email: 'kasir.trx@test.local', password_hash: hash, role: 'KASIR' });

  kolam = await Kolam.create({ kode: 'KTRX1', nama: 'Kolam Tarif', jenisIkan: 'Nila', kapasitas: 50, harga: 50000 });
  kolamTanpaTarif = await Kolam.create({ kode: 'KTRX2', nama: 'Kolam Tanpa Tarif', jenisIkan: 'Lele', kapasitas: 20, harga: 0 });

  // Sejak spesifikasi jadwal sesi: booking kolam SESI wajib memakai sesi.
  sesiPagi = await SesiKolam.create({ kolamId: kolam.id, nama: 'Sesi Pagi', jamMulai: '10:00', jamSelesai: '12:00' });
  sesiSiang = await SesiKolam.create({ kolamId: kolam.id, nama: 'Sesi Siang', jamMulai: '13:00', jamSelesai: '15:00' });
  sesiSore = await SesiKolam.create({ kolamId: kolam.id, nama: 'Sesi Sore', jamMulai: '16:00', jamSelesai: '17:30' });

  tok = {
    admin: await login('admin.trx@test.local'),
    customer: await login('cust.trx@test.local'),
    kasir: await login('kasir.trx@test.local'),
  };

  // Booking dibuat lewat API supaya total_harga dihitung server (jam dari sesi).
  const bk = await request(app).post('/api/bookings').set(auth(tok.customer))
    .send({ kolamId: kolam.id, tanggal: HARI, sesiId: sesiPagi.id });
  expect(bk.status).toBe(201);
  booking = await Booking.findByPk(bk.body.data.id);

  const bk2 = await request(app).post('/api/bookings').set(auth(tok.customer))
    .send({ kolamId: kolam.id, tanggal: HARI, sesiId: sesiSiang.id });
  expect(bk2.status).toBe(201);
  bookingDua = await Booking.findByPk(bk2.body.data.id);

  pesanan = await Pesanan.create({
    kode: 'PSN01', bookingId: booking.id, kolamId: kolam.id, userId: customer.id, nomorLapak: 1, totalHarga: 30000,
  });
});

afterAll(async () => {
  await sequelize.close();
  delete process.env.WAKTU_UJI; // jangan bocor ke file tes lain (runInBand berbagi proses)
});

describe('Booking: total_harga dihitung server', () => {
  it('total = tarif kolam PER SESI (50000), bukan dikali durasi', () => {
    expect(Number(booking.totalHarga)).toBe(50000);
  });

  it('tanpa sesiId -> 400 (kolam SESI wajib memilih sesi)', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolam.id, tanggal: HARI, jamMulai: '15:00', jamSelesai: '14:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sesiId wajib/i);
  });

  it('kolam belum punya tarif -> 400', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolamTanpaTarif.id, tanggal: HARI, jamMulai: '10:00', jamSelesai: '11:00' });
    expect(res.status).toBe(400);
  });

  it('total dari body diabaikan (server yang menghitung)', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tok.customer))
      .send({ kolamId: kolam.id, tanggal: HARI, sesiId: sesiSore.id, totalHarga: 1, total_harga: 1 });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.totalHarga)).toBe(50000);
  });
});

describe('Transaksi: hak akses (hanya KASIR, RBAC v3)', () => {
  it('customer POST transaksi -> 403', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.customer)).send({ pesananId: pesanan.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(403);
  });

  it('admin POST transaksi -> 403', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.admin)).send({ pesananId: pesanan.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(403);
  });

  it('customer GET transaksi -> 403', async () => {
    const res = await request(app).get('/api/transaksi').set(auth(tok.customer));
    expect(res.status).toBe(403);
  });

  it('admin GET transaksi -> 403', async () => {
    const res = await request(app).get('/api/transaksi').set(auth(tok.admin));
    expect(res.status).toBe(403);
  });

  it('tanpa token -> 401', async () => {
    const res = await request(app).get('/api/transaksi');
    expect(res.status).toBe(401);
  });
});

describe('Transaksi: validasi input', () => {
  it('tanpa pesananId/bookingId -> 400', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ metodeBayar: 'TUNAI' });
    expect(res.status).toBe(400);
  });

  it('pesananId dan bookingId sekaligus -> 400', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ pesananId: pesanan.id, bookingId: booking.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(400);
  });

  it('klien mengirim totalBayar -> 400 (total dihitung server)', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ pesananId: pesanan.id, metodeBayar: 'TUNAI', totalBayar: 1 });
    expect(res.status).toBe(400);
  });

  it('metode bayar selain TUNAI/TRANSFER (CASH) -> 400', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ pesananId: pesanan.id, metodeBayar: 'CASH' });
    expect(res.status).toBe(400);
  });

  it('pesanan tidak ada -> 404', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ pesananId: 999999, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(404);
  });
});

describe('Transaksi: catat pembayaran pesanan', () => {
  let trx;

  it('kasir catat transaksi pesanan -> 201, total dari pesanan, status BELUM_LUNAS', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ pesananId: pesanan.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.totalBayar)).toBe(30000);
    expect(res.body.data.status).toBe('BELUM_LUNAS');
    expect(res.body.data.dibayarPada).toBeNull();
    expect(res.body.data.bookingId).toBeNull();
    expect(res.body.data.kode).toMatch(/^TRX\d{3,}$/);
    trx = res.body.data;
  });

  it('pesanan yang sama tidak boleh ditransaksikan dua kali -> 400', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ pesananId: pesanan.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/sudah punya transaksi/i);
  });

  it('kasir tandai LUNAS -> dibayar_pada terisi', async () => {
    const res = await request(app).patch(`/api/transaksi/${trx.id}/status`).set(auth(tok.kasir)).send({ status: 'LUNAS', metodeBayar: 'TUNAI' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('LUNAS');
    expect(res.body.data.dibayarPada).not.toBeNull();
    const tersimpan = await Transaksi.findByPk(trx.id);
    expect(Number(tersimpan.totalBayar)).toBe(30000); // total tidak berubah
  });

  it('status tidak boleh mundur: LUNAS -> BELUM_LUNAS ditolak 400', async () => {
    const res = await request(app).patch(`/api/transaksi/${trx.id}/status`).set(auth(tok.kasir)).send({ status: 'BELUM_LUNAS' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/tidak bisa dikembalikan/i);
    const tersimpan = await Transaksi.findByPk(trx.id);
    expect(tersimpan.status).toBe('LUNAS');
    expect(tersimpan.dibayarPada).not.toBeNull();
  });

  it('customer/admin tandai LUNAS -> 403', async () => {
    const c = await request(app).patch(`/api/transaksi/${trx.id}/status`).set(auth(tok.customer)).send({ status: 'LUNAS', metodeBayar: 'TUNAI' });
    const a = await request(app).patch(`/api/transaksi/${trx.id}/status`).set(auth(tok.admin)).send({ status: 'LUNAS', metodeBayar: 'TUNAI' });
    expect(c.status).toBe(403);
    expect(a.status).toBe(403);
  });

  it('status selain LUNAS/BELUM_LUNAS -> 400', async () => {
    const res = await request(app).patch(`/api/transaksi/${trx.id}/status`).set(auth(tok.kasir)).send({ status: 'BATAL' });
    expect(res.status).toBe(400);
  });
});

describe('Transaksi: catat pembayaran booking kolam', () => {
  it('kasir catat transaksi booking -> 201, total = booking.total_harga', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ bookingId: booking.id, metodeBayar: 'TRANSFER' });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.totalBayar)).toBe(50000);
    expect(res.body.data.pesananId).toBeNull();
    expect(res.body.data.bookingId).toBe(booking.id);
  });

  it('booking yang sama tidak boleh ditransaksikan dua kali -> 400', async () => {
    const res = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ bookingId: booking.id, metodeBayar: 'TUNAI' });
    expect(res.status).toBe(400);
  });
});

describe('Transaksi: filter daftar', () => {
  it('admin GET transaksi -> 200 dengan data', async () => {
    const res = await request(app).get('/api/transaksi').set(auth(tok.kasir));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
  });

  it('filter status=LUNAS hanya mengembalikan yang lunas', async () => {
    const res = await request(app).get('/api/transaksi?status=LUNAS').set(auth(tok.kasir));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.every((t) => t.status === 'LUNAS')).toBe(true);
  });

  it('filter metodeBayar=TRANSFER hanya TRANSFER', async () => {
    const res = await request(app).get('/api/transaksi?metodeBayar=TRANSFER').set(auth(tok.kasir));
    expect(res.status).toBe(200);
    expect(res.body.data.every((t) => t.metodeBayar === 'TRANSFER')).toBe(true);
  });

  it('filter tanggal hari ini mengembalikan data; rentang lampau kosong', async () => {
    const ada = await request(app).get(`/api/transaksi?dari=${HARI_INI}&sampai=${HARI_INI}`).set(auth(tok.kasir));
    expect(ada.status).toBe(200);
    expect(ada.body.data.length).toBeGreaterThanOrEqual(1);
    const kosong = await request(app).get('/api/transaksi?dari=2000-01-01&sampai=2000-01-02').set(auth(tok.kasir));
    expect(kosong.status).toBe(200);
    expect(kosong.body.data.length).toBe(0);
  });

  it('format tanggal filter salah -> 400', async () => {
    const res = await request(app).get('/api/transaksi?dari=28-12-2026').set(auth(tok.kasir));
    expect(res.status).toBe(400);
  });
});

describe('Transaksi: bukti bayar (opsional, hanya TRANSFER)', () => {
  let trxTransfer;
  let trxTunai;

  beforeAll(async () => {
    const a = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ bookingId: bookingDua.id, metodeBayar: 'TRANSFER' });
    expect(a.status).toBe(201);
    trxTransfer = a.body.data;

    // Booking ketiga untuk transaksi TUNAI (uji penolakan bukti).
    const bookingTiga = await Booking.create({
      userId: customer.id, kolamId: kolam.id, tanggal: HARI, jamMulai: '18:00', jamSelesai: '19:00', totalHarga: 50000, status: 'DISETUJUI',
    });
    const b = await request(app).post('/api/transaksi').set(auth(tok.kasir)).send({ bookingId: bookingTiga.id, metodeBayar: 'TUNAI' });
    expect(b.status).toBe(201);
    trxTunai = b.body.data;
  });

  it('upload bukti ke transaksi TUNAI ditolak -> 400', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const res = await request(app).post(`/api/transaksi/${trxTunai.id}/bukti`)
      .set(auth(tok.kasir))
      .attach('bukti', png, { filename: 'bukti.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/TRANSFER/i);
  });

  it('upload bukti PNG ke transaksi TRANSFER -> 201, path tersimpan', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const res = await request(app).post(`/api/transaksi/${trxTransfer.id}/bukti`)
      .set(auth(tok.kasir))
      .attach('bukti', png, { filename: 'bukti.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.data.buktiBayar).toMatch(/^uploads\/transaksi\/bukti-.+\.png$/);
  });

  it('admin bisa unduh bukti -> 200', async () => {
    const res = await request(app).get(`/api/transaksi/${trxTransfer.id}/bukti`).set(auth(tok.kasir));
    expect(res.status).toBe(200);
  });

  it('file PDF ditolak -> 400', async () => {
    const res = await request(app).post(`/api/transaksi/${trxTransfer.id}/bukti`)
      .set(auth(tok.kasir))
      .attach('bukti', Buffer.from('%PDF-1.4'), { filename: 'bukti.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(400);
  });

  it('file lebih dari 2 MB ditolak -> 400', async () => {
    const besar = Buffer.alloc(2 * 1024 * 1024 + 1024, 1);
    const res = await request(app).post(`/api/transaksi/${trxTransfer.id}/bukti`)
      .set(auth(tok.kasir))
      .attach('bukti', besar, { filename: 'besar.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
  });

  it('customer upload bukti -> 403', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const res = await request(app).post(`/api/transaksi/${trxTransfer.id}/bukti`)
      .set(auth(tok.customer))
      .attach('bukti', png, { filename: 'bukti.png', contentType: 'image/png' });
    expect(res.status).toBe(403);
  });
});

describe('Aturan database (migration)', () => {
  it('CHECK chk_transaksi_target menolak pesanan_id & booking_id dua-duanya NULL', async () => {
    await expect(
      sequelize.query("INSERT INTO transaksi (metode_bayar, status, total_bayar, dicatat_oleh, created_at, updated_at) VALUES ('TUNAI','BELUM_LUNAS',1000,:admin, now(), now())", {
        replacements: { admin: admin.id },
      })
    ).rejects.toThrow(/chk_transaksi_target/);
  });

  it('CHECK chk_transaksi_target menolak dua-duanya terisi', async () => {
    await expect(
      sequelize.query("INSERT INTO transaksi (pesanan_id, booking_id, metode_bayar, status, total_bayar, dicatat_oleh, created_at, updated_at) VALUES (:pid,:bid,'TUNAI','BELUM_LUNAS',1000,:admin, now(), now())", {
        replacements: { pid: pesanan.id, bid: booking.id, admin: admin.id },
      })
    ).rejects.toThrow(/chk_transaksi_target/);
  });

  it('unique index menolak transaksi kedua untuk pesanan yang sama', async () => {
    const err = await sequelize
      .query("INSERT INTO transaksi (pesanan_id, metode_bayar, status, total_bayar, dicatat_oleh, created_at, updated_at) VALUES (:pid,'TUNAI','BELUM_LUNAS',1000,:admin, now(), now())", {
        replacements: { pid: pesanan.id, admin: admin.id },
      })
      .then(() => null)
      .catch((e) => e);
    expect(err).not.toBeNull();
    expect(err.name).toBe('SequelizeUniqueConstraintError');
    expect(JSON.stringify(err.parent && err.parent.constraint)).toMatch(/ux_transaksi_pesanan/);
  });
});
