// Tes CRUDS akun staf (Admin/Kasir) — database khusus kk_fishing_test.
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const { pastikanDbTest } = require('./helpers/guards');
const User = require('../models/user');

const PW = 'Pass12345!';
let admin, kasir, customer;
let tok;

const auth = (t) => ({ Authorization: 'Bearer ' + t });

async function login(email, password = PW) {
  return request(app).post('/api/auth/login').send({ email, password });
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });

  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ kode: 'ADM900', name: 'Admin Staf', email: 'admin.staf@test.local', password_hash: hash, role: 'ADMIN' });
  kasir = await User.create({ kode: 'KSR900', name: 'Kasir Staf', email: 'kasir.staf@test.local', password_hash: hash, role: 'KASIR' });
  customer = await User.create({ kode: 'CUS900', name: 'Customer', email: 'cust.staf@test.local', password_hash: hash, role: 'CUSTOMER' });

  const [a, k] = await Promise.all([login('admin.staf@test.local'), login('kasir.staf@test.local')]);
  tok = { admin: a.body.data.accessToken, kasir: k.body.data.accessToken };
});

afterAll(async () => {
  await sequelize.close();
});

describe('Akun staf: hak akses', () => {
  it('kasir GET /api/users -> 403', async () => {
    const res = await request(app).get('/api/users').set(auth(tok.kasir));
    expect(res.status).toBe(403);
  });

  it('kasir POST /api/users -> 403', async () => {
    const res = await request(app).post('/api/users').set(auth(tok.kasir))
      .send({ name: 'X', email: 'x@test.local', password: 'Pass12345!', role: 'KASIR' });
    expect(res.status).toBe(403);
  });

  it('tanpa token -> 401', async () => {
    const res = await request(app).get('/api/users');
    expect(res.status).toBe(401);
  });
});

describe('Akun staf: lihat & cari', () => {
  it('admin GET -> hanya ADMIN/KASIR, customer tidak ikut', async () => {
    const res = await request(app).get('/api/users').set(auth(tok.admin));
    expect(res.status).toBe(200);
    const role = res.body.data.map((u) => u.role);
    expect(role).toEqual(expect.arrayContaining(['ADMIN', 'KASIR']));
    expect(role).not.toContain('CUSTOMER');
    // password tidak pernah dikirim
    expect(res.body.data[0].password_hash).toBeUndefined();
  });

  it('filter role=KASIR -> hanya kasir', async () => {
    const res = await request(app).get('/api/users?role=KASIR').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.every((u) => u.role === 'KASIR')).toBe(true);
  });

  it('cari nama -> ketemu', async () => {
    const res = await request(app).get('/api/users?cari=Kasir').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.some((u) => u.name === 'Kasir Staf')).toBe(true);
  });

  it('role tidak valid -> 400', async () => {
    const res = await request(app).get('/api/users?role=CUSTOMER').set(auth(tok.admin));
    expect(res.status).toBe(400);
  });
});

describe('Akun staf: buat akun', () => {
  let dibuat;

  it('admin buat akun KASIR -> 201, kode KSR..., password ter-hash', async () => {
    const res = await request(app).post('/api/users').set(auth(tok.admin))
      .send({ name: 'Kasir Baru', email: 'kasir.baru@test.local', password: 'Rahasia123', role: 'KASIR' });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('KASIR');
    expect(res.body.data.kode).toMatch(/^KSR\d{3,}$/);

    const tersimpan = await User.findByPk(res.body.data.id);
    expect(tersimpan.password_hash).not.toBe('Rahasia123');
    expect(await bcrypt.compare('Rahasia123', tersimpan.password_hash)).toBe(true);
    dibuat = res.body.data;
  });

  it('login dengan email berspasi & huruf besar tetap berhasil (normalisasi)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: '  ADMIN.STAF@Test.Local  ', password: PW });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('admin.staf@test.local');
  });

  it('akun baru bisa login', async () => {
    const res = await login('kasir.baru@test.local', 'Rahasia123');
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('KASIR');
  });

  it('email duplikat -> 400', async () => {
    const res = await request(app).post('/api/users').set(auth(tok.admin))
      .send({ name: 'Dobel', email: 'kasir.baru@test.local', password: 'Rahasia123', role: 'KASIR' });
    expect(res.status).toBe(400);
  });

  it('role CUSTOMER ditolak -> 400', async () => {
    const res = await request(app).post('/api/users').set(auth(tok.admin))
      .send({ name: 'Cust', email: 'cust2@test.local', password: 'Rahasia123', role: 'CUSTOMER' });
    expect(res.status).toBe(400);
  });

  it('password < 8 karakter -> 400', async () => {
    const res = await request(app).post('/api/users').set(auth(tok.admin))
      .send({ name: 'Pendek', email: 'pendek@test.local', password: '123', role: 'KASIR' });
    expect(res.status).toBe(400);
  });

  it('ubah akun: nama & email -> 200', async () => {
    const res = await request(app).put(`/api/users/${dibuat.id}`).set(auth(tok.admin))
      .send({ name: 'Kasir Diubah', email: 'kasir.diubah@test.local', role: 'KASIR' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Kasir Diubah');
  });

  it('nonaktifkan akun -> is_active false, login ditolak 403', async () => {
    const off = await request(app).patch(`/api/users/${dibuat.id}/nonaktifkan`).set(auth(tok.admin));
    expect(off.status).toBe(200);
    expect(off.body.data.is_active).toBe(false);

    const gagal = await login('kasir.diubah@test.local', 'Rahasia123');
    expect(gagal.status).toBe(403);
  });

  it('aktifkan lagi -> is_active true, login berhasil', async () => {
    const on = await request(app).patch(`/api/users/${dibuat.id}/aktifkan`).set(auth(tok.admin));
    expect(on.status).toBe(200);
    expect(on.body.data.is_active).toBe(true);

    const ok = await login('kasir.diubah@test.local', 'Rahasia123');
    expect(ok.status).toBe(200);
  });

  it('admin tidak boleh menonaktifkan akun sendiri -> 400', async () => {
    const res = await request(app).patch(`/api/users/${admin.id}/nonaktifkan`).set(auth(tok.admin));
    expect(res.status).toBe(400);
  });

  it('admin tidak boleh mengubah role akun sendiri -> 400', async () => {
    const res = await request(app).put(`/api/users/${admin.id}`).set(auth(tok.admin))
      .send({ role: 'KASIR' });
    expect(res.status).toBe(400);
  });
});

describe('Akun nonaktif: login & refresh token ditolak', () => {
  let akunRefresh;

  beforeAll(async () => {
    const buat = await request(app).post('/api/users').set(auth(tok.admin)).send({
      name: 'Kasir Refresh', email: 'kasir.refresh@test.local', password: 'Rahasia123', role: 'KASIR',
    });
    expect(buat.status).toBe(201);
    akunRefresh = buat.body.data;
  });

  it('refresh token berfungsi saat akun aktif', async () => {
    const masuk = await request(app).post('/api/auth/login')
      .send({ email: 'kasir.refresh@test.local', password: 'Rahasia123' });
    expect(masuk.status).toBe(200);

    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: masuk.body.data.refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
  });

  it('setelah dinonaktifkan: refresh token ditolak 403 dan token dibuang', async () => {
    const masuk = await request(app).post('/api/auth/login')
      .send({ email: 'kasir.refresh@test.local', password: 'Rahasia123' });
    expect(masuk.status).toBe(200);
    const refreshToken = masuk.body.data.refreshToken;

    const off = await request(app).patch(`/api/users/${akunRefresh.id}/nonaktifkan`).set(auth(tok.admin));
    expect(off.status).toBe(200);

    const res = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/tidak aktif/i);

    // token sudah dihapus -> percobaan kedua 401
    const lagi = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(lagi.status).toBe(401);
  });

  it('login akun nonaktif -> 403', async () => {
    const res = await request(app).post('/api/auth/login')
      .send({ email: 'kasir.refresh@test.local', password: 'Rahasia123' });
    expect(res.status).toBe(403);
  });
});
