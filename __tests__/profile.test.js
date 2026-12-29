// Tes Fase 4: profil (semua role) — database khusus kk_fishing_test.
process.env.DB_NAME = 'kk_fishing_test';
require('dotenv').config();

const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../app');
const sequelize = require('../config/database');
const { pastikanDbTest } = require('./helpers/guards');
const User = require('../models/user');

const PW = 'Pass12345!';
const auth = (t) => ({ Authorization: 'Bearer ' + t });

let admin, kasir, customer;
let tok;

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });

  const hash = await bcrypt.hash(PW, 10);
  admin = await User.create({ kode: 'ADM01', name: 'Admin Profil', email: 'admin.prof@test.local', password_hash: hash, role: 'ADMIN' });
  kasir = await User.create({ kode: 'KSR01', name: 'Kasir Profil', email: 'kasir.prof@test.local', password_hash: hash, role: 'KASIR' });
  customer = await User.create({ kode: 'CUS01', name: 'Customer Profil', email: 'cust.prof@test.local', password_hash: hash, role: 'CUSTOMER' });

  tok = {
    admin: await login('admin.prof@test.local'),
    kasir: await login('kasir.prof@test.local'),
    customer: await login('cust.prof@test.local'),
  };
});

afterAll(async () => {
  await sequelize.close();
});

describe('Profil: GET (semua role)', () => {
  it.each([
    ['admin', 'ADMIN'],
    ['kasir', 'KASIR'],
    ['customer', 'CUSTOMER'],
  ])('%s dapat melihat profilnya sendiri', async (peran, role) => {
    const res = await request(app).get('/api/profile').set(auth(tok[peran]));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBeDefined();
    expect(res.body.data.name).toContain('Profil');
    expect(res.body.data.role).toBe(role);
  });

  it('respons tidak memuat password/password_hash', async () => {
    const res = await request(app).get('/api/profile').set(auth(tok.customer));
    expect(res.body.data.password).toBeUndefined();
    expect(res.body.data.password_hash).toBeUndefined();
  });

  it('tanpa token -> 401', async () => {
    const res = await request(app).get('/api/profile');
    expect(res.status).toBe(401);
  });
});

describe('Profil: PUT (hanya name milik sendiri)', () => {
  it('customer ubah name -> 200 dan tersimpan', async () => {
    const res = await request(app).put('/api/profile').set(auth(tok.customer)).send({ name: 'Nama Baru Customer' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Nama Baru Customer');

    const diDb = await User.findByPk(customer.id);
    expect(diDb.name).toBe('Nama Baru Customer');
    // email & role tidak berubah
    expect(diDb.email).toBe('cust.prof@test.local');
    expect(diDb.role).toBe('CUSTOMER');
  });

  it('name di-trim', async () => {
    const res = await request(app).put('/api/profile').set(auth(tok.kasir)).send({ name: '   Kasir Trim   ' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Kasir Trim');
  });

  it('coba ubah email -> 400, email tidak berubah', async () => {
    const res = await request(app).put('/api/profile').set(auth(tok.kasir)).send({ name: 'Kasir Trim', email: 'baru@test.local' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/email/i);
    const diDb = await User.findByPk(kasir.id);
    expect(diDb.email).toBe('kasir.prof@test.local');
  });

  it('coba ubah role -> 400, role tidak berubah', async () => {
    const res = await request(app).put('/api/profile').set(auth(tok.customer)).send({ name: 'Nama Baru Customer', role: 'ADMIN' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/role/i);
    const diDb = await User.findByPk(customer.id);
    expect(diDb.role).toBe('CUSTOMER');
  });

  it('kirim email yang sama dengan miliknya sendiri -> tetap 200', async () => {
    const res = await request(app)
      .put('/api/profile')
      .set(auth(tok.customer))
      .send({ name: 'Customer Email Sama', email: 'cust.prof@test.local' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Customer Email Sama');
  });

  it('name kosong / terlalu pendek -> 400', async () => {
    const a = await request(app).put('/api/profile').set(auth(tok.customer)).send({ name: '   ' });
    const b = await request(app).put('/api/profile').set(auth(tok.customer)).send({ name: 'ab' });
    expect(a.status).toBe(400);
    expect(b.status).toBe(400);
  });

  it('tanpa name -> 400', async () => {
    const res = await request(app).put('/api/profile').set(auth(tok.customer)).send({});
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/name/i);
  });

  it('tanpa token -> 401', async () => {
    const res = await request(app).put('/api/profile').send({ name: 'Tanpa Token' });
    expect(res.status).toBe(401);
  });

  it('ubah profil sendiri tidak mengubah akun lain', async () => {
    await request(app).put('/api/profile').set(auth(tok.kasir)).send({ name: 'Kasir Sekali Lagi' });
    const adminDb = await User.findByPk(admin.id);
    const customerDb = await User.findByPk(customer.id);
    expect(adminDb.name).toBe('Admin Profil');
    expect(customerDb.name).toBe('Customer Email Sama');
  });
});
