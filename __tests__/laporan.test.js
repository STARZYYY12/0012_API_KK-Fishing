// Tes Fase 3: dashboard & laporan pendapatan (database khusus kk_fishing_test).
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const app = require('../app');
const sequelize = require('../config/database');
const { pastikanDbTest } = require('./helpers/guards');
const { applyMigrationsSemua } = require('./helpers/migrateTestDb');

const User = require('../models/user');
const Kolam = require('../models/kolam');
const Booking = require('../models/booking');
const Pesanan = require('../models/pesanan');
const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');
const Transaksi = require('../models/transaksi');

const PW = 'Pass12345!';
const auth = (t) => ({ Authorization: 'Bearer ' + t });

let admin, kasir, customer;
let kolam;
let tok;

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

// Transaksi langsung di DB supaya tanggal dibayar_pada bisa diatur untuk tes laporan.
async function buatTransaksi({ total, metode, status, dibayarPada, bookingId }) {
  return Transaksi.create({
    bookingId,
    metodeBayar: metode,
    status,
    totalBayar: total,
    dibayarPada,
    dicatatOleh: admin.id,
  });
}

const hariIni = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });
  await applyMigrationsSemua(sequelize); // CHECK constraint + unique index transaksi

  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ kode: 'ADM01', name: 'Admin Laporan', email: 'admin.lap@test.local', password_hash: hash, role: 'ADMIN' });
  kasir = await User.create({ kode: 'KSR01', name: 'Kasir Laporan', email: 'kasir.lap@test.local', password_hash: hash, role: 'KASIR' });
  customer = await User.create({ kode: 'CUS01', name: 'Customer', email: 'cust.lap@test.local', password_hash: hash, role: 'CUSTOMER' });
  // staf nonaktif tidak boleh ikut dihitung di dashboard
  await User.create({ kode: 'KSR02', name: 'Kasir Nonaktif', email: 'kasir.off@test.local', password_hash: hash, role: 'KASIR', is_active: false });

  kolam = await Kolam.create({ kode: 'KL01', nama: 'Kolam Laporan', jenisIkan: 'Nila', kapasitas: 20, harga: 50000 });
  const kategori = await Kategori.create({ kode: 'KT01', nama: 'Makanan' });
  await ProdukKantin.create({ kode: 'PD01', nama: 'Nasi', kategoriId: kategori.id, harga: 10000, stok: 10 });

  const bookingIds = [];
  for (let i = 0; i < 8; i++) {
    const b = await Booking.create({
      userId: customer.id,
      kolamId: kolam.id,
      tanggal: '2026-12-01',
      jamMulai: '08:00',
      jamSelesai: '10:00',
      totalHarga: 100000,
      status: i < 2 ? 'PENDING' : 'DISETUJUI', // 2 booking menunggu persetujuan
    });
    bookingIds.push(b.id);
  }

  // Data laporan Desember 2026
  await buatTransaksi({ total: 100000, metode: 'TUNAI', status: 'LUNAS', dibayarPada: new Date('2026-12-01T10:00:00+07:00'), bookingId: bookingIds[0] });
  await buatTransaksi({ total: 50000, metode: 'TRANSFER', status: 'LUNAS', dibayarPada: new Date('2026-12-01T15:00:00+07:00'), bookingId: bookingIds[1] });
  await buatTransaksi({ total: 75000, metode: 'TUNAI', status: 'LUNAS', dibayarPada: new Date('2026-12-15T09:00:00+07:00'), bookingId: bookingIds[2] });
  // di luar rentang Desember 2026
  await buatTransaksi({ total: 20000, metode: 'TRANSFER', status: 'LUNAS', dibayarPada: new Date('2027-01-05T09:00:00+07:00'), bookingId: bookingIds[3] });
  // belum lunas (tidak dihitung sebagai pendapatan)
  await buatTransaksi({ total: 30000, metode: 'TUNAI', status: 'BELUM_LUNAS', dibayarPada: null, bookingId: bookingIds[4] });
  // lunas hari ini (untuk dashboard)
  await buatTransaksi({ total: 40000, metode: 'TUNAI', status: 'LUNAS', dibayarPada: new Date(), bookingId: bookingIds[5] });

  await Pesanan.create({ bookingId: bookingIds[2], kolamId: kolam.id, userId: customer.id, nomorLapak: 2, totalHarga: 20000, status: 'PENDING' });
  await Pesanan.create({ bookingId: bookingIds[3], kolamId: kolam.id, userId: customer.id, nomorLapak: 3, totalHarga: 20000, status: 'SELESAI' });

  tok = {
    admin: await login('admin.lap@test.local'),
    kasir: await login('kasir.lap@test.local'),
    customer: await login('cust.lap@test.local'),
  };
});

afterAll(async () => {
  await sequelize.close();
});

describe('Fase 3: hak akses laporan & dashboard', () => {
  it('kasir GET /api/laporan/ringkasan -> 403', async () => {
    const res = await request(app).get('/api/laporan/ringkasan').set(auth(tok.kasir));
    expect(res.status).toBe(403);
  });

  it('customer GET /api/laporan/pendapatan -> 403', async () => {
    const res = await request(app).get('/api/laporan/pendapatan').set(auth(tok.customer));
    expect(res.status).toBe(403);
  });

  it('kasir GET /api/dashboard -> 403', async () => {
    const res = await request(app).get('/api/dashboard').set(auth(tok.kasir));
    expect(res.status).toBe(403);
  });

  it('tanpa token -> 401', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(401);
  });
});

describe('Fase 3: ringkasan pendapatan', () => {
  it('rentang Desember 2026: hanya transaksi LUNAS (termasuk hari ini), total 265000', async () => {
    const res = await request(app).get('/api/laporan/ringkasan?dari=2026-12-01&sampai=2026-12-31').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.pendapatan).toBe(265000);
    expect(res.body.data.jumlahTransaksiLunas).toBe(4);
    expect(res.body.data.transaksiBelumLunas).toEqual({ jumlah: 1, nominal: 30000 });
    expect(res.body.data.bookingMenungguPersetujuan).toBe(2);
    expect(res.body.data.pesananBerjalan).toBe(1);
  });

  it('rentang kosong -> pendapatan 0 (bukan error)', async () => {
    const res = await request(app).get('/api/laporan/ringkasan?dari=2020-01-01&sampai=2020-01-31').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.pendapatan).toBe(0);
    expect(res.body.data.jumlahTransaksiLunas).toBe(0);
  });

  it('tanggal dari > sampai -> 400', async () => {
    const res = await request(app).get('/api/laporan/ringkasan?dari=2026-12-31&sampai=2026-12-01').set(auth(tok.admin));
    expect(res.status).toBe(400);
  });

  it('format tanggal salah -> 400', async () => {
    const res = await request(app).get('/api/laporan/ringkasan?dari=31-12-2026&sampai=2026-12-31').set(auth(tok.admin));
    expect(res.status).toBe(400);
  });
});

describe('Fase 3: laporan pendapatan per periode', () => {
  it('grup hari: 3 periode (termasuk hari ini), total 265000', async () => {
    const res = await request(app)
      .get('/api/laporan/pendapatan?dari=2026-12-01&sampai=2026-12-31&grup=hari')
      .set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.totalPendapatan).toBe(265000);
    expect(res.body.data.jumlahTransaksi).toBe(4);
    expect(res.body.data.perPeriode).toEqual([
      { periode: '2026-12-01', total: 150000, jumlah: 2 },
      { periode: '2026-12-15', total: 75000, jumlah: 1 },
      { periode: hariIni, total: 40000, jumlah: 1 },
    ]);
    expect(res.body.data.transaksi).toHaveLength(4);
    // urut terbaru dulu
    expect(res.body.data.transaksi[0].totalBayar).toBe(40000);
  });

  it('grup bulan: 1 periode Desember 2026 (265000)', async () => {
    const res = await request(app)
      .get('/api/laporan/pendapatan?dari=2026-12-01&sampai=2026-12-31&grup=bulan')
      .set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.perPeriode).toEqual([{ periode: '2026-12-01', total: 265000, jumlah: 4 }]);
  });

  it('filter metodeBayar=TRANSFER -> hanya transfer (50000)', async () => {
    const res = await request(app)
      .get('/api/laporan/pendapatan?dari=2026-12-01&sampai=2026-12-31&metodeBayar=TRANSFER')
      .set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.totalPendapatan).toBe(50000);
    expect(res.body.data.transaksi.every((t) => t.metodeBayar === 'TRANSFER')).toBe(true);
  });

  it('rentang Januari 2027 -> 20000 saja', async () => {
    const res = await request(app)
      .get('/api/laporan/pendapatan?dari=2027-01-01&sampai=2027-01-31')
      .set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.totalPendapatan).toBe(20000);
  });

  it('grup tidak valid -> 400', async () => {
    const res = await request(app).get('/api/laporan/pendapatan?grup=minggu').set(auth(tok.admin));
    expect(res.status).toBe(400);
  });

  it('metodeBayar tidak valid -> 400', async () => {
    const res = await request(app).get('/api/laporan/pendapatan?metodeBayar=CASH').set(auth(tok.admin));
    expect(res.status).toBe(400);
  });

  it('default tanpa parameter memakai 7 hari terakhir (dashboard admin)', async () => {
    const res = await request(app).get('/api/laporan/pendapatan').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.sampai).toBe(hariIni);
    const akhir = new Date(`${hariIni}T00:00:00Z`);
    const awal = new Date(akhir);
    awal.setUTCDate(awal.getUTCDate() - 6);
    expect(res.body.data.dari).toBe(awal.toISOString().slice(0, 10));
    expect(res.body.data.deretHarian.length).toBe(7);
  });

  it('rentang lebih dari 90 hari ditolak 400', async () => {
    const res = await request(app).get('/api/laporan/pendapatan?dari=2026-01-01&sampai=2026-12-31').set(auth(tok.admin));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/maksimal 90 hari/i);
  });
});

describe('Fase 3: dashboard', () => {
  it('angka dashboard sesuai data di database', async () => {
    const res = await request(app).get('/api/dashboard').set(auth(tok.admin));
    expect(res.status).toBe(200);

    // Pembanding dihitung lewat model Sequelize (jalur berbeda dari controller yang pakai SQL mentah)
    const besok = new Date(`${hariIni}T00:00:00+07:00`);
    besok.setUTCDate(besok.getUTCDate() + 1);
    const lunasHariIni = await Transaksi.findAll({
      where: { status: 'LUNAS', dibayarPada: { [Op.gte]: new Date(`${hariIni}T00:00:00+07:00`), [Op.lt]: besok } },
    });
    const awalBulan = new Date(`${hariIni.slice(0, 7)}-01T00:00:00+07:00`);
    const lunasBulanIni = await Transaksi.findAll({
      where: { status: 'LUNAS', dibayarPada: { [Op.gte]: awalBulan, [Op.lt]: besok } },
    });
    const belumLunas = await Transaksi.findAll({ where: { status: 'BELUM_LUNAS' } });

    expect(res.body.data.tanggal).toBe(hariIni);
    expect(res.body.data.pendapatanHariIni).toBe(lunasHariIni.reduce((a, t) => a + Number(t.totalBayar), 0));
    expect(res.body.data.transaksiLunasHariIni).toBe(lunasHariIni.length);
    expect(res.body.data.pendapatanBulanIni).toBe(lunasBulanIni.reduce((a, t) => a + Number(t.totalBayar), 0));
    expect(res.body.data.transaksiBelumLunas).toBe(belumLunas.length);
    expect(res.body.data.nominalBelumLunas).toBe(30000);
    expect(res.body.data.bookingMenungguPersetujuan).toBe(2);
    expect(res.body.data.pesananBerjalan).toBe(1);
    expect(res.body.data.jumlahKolam).toBe(1);
    expect(res.body.data.jumlahProduk).toBe(1);
    expect(res.body.data.jumlahStafAktif).toBe(2); // kasir nonaktif tidak dihitung
  });
});
