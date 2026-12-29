// Tes Fase 4: daftar customer (read-only untuk admin) — DB kk_fishing_test.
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

let tok;
let customerSatu;

async function login(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PW });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

beforeAll(async () => {
  pastikanDbTest(sequelize);
  await sequelize.sync({ force: true });

  const hash = await bcrypt.hash(PW, 10);
  await User.create({ kode: 'ADM01', name: 'Admin Cust', email: 'admin.cust@test.local', password_hash: hash, role: 'ADMIN' });
  await User.create({ kode: 'KSR01', name: 'Kasir Cust', email: 'kasir.cust@test.local', password_hash: hash, role: 'KASIR' });
  customerSatu = await User.create({ kode: 'CUS01', name: 'Budi Pemancing', email: 'budi@test.local', password_hash: hash, role: 'CUSTOMER' });
  await User.create({ kode: 'CUS02', name: 'Siti Pemancing', email: 'siti@test.local', password_hash: hash, role: 'CUSTOMER' });

  tok = {
    admin: await login('admin.cust@test.local'),
    kasir: await login('kasir.cust@test.local'),
    customer: await login('budi@test.local'),
  };
});

afterAll(async () => {
  await sequelize.close();
});

describe('Customer: matriks role', () => {
  it('admin GET /api/customers -> 200', async () => {
    const res = await request(app).get('/api/customers').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('kasir GET -> 403', async () => {
    const res = await request(app).get('/api/customers').set(auth(tok.kasir));
    expect(res.status).toBe(403);
  });

  it('customer GET -> 403', async () => {
    const res = await request(app).get('/api/customers').set(auth(tok.customer));
    expect(res.status).toBe(403);
  });

  it('tanpa token -> 401', async () => {
    const res = await request(app).get('/api/customers');
    expect(res.status).toBe(401);
  });
});

describe('Customer: isi data', () => {
  it('hanya berisi role CUSTOMER dan tanpa password', async () => {
    const res = await request(app).get('/api/customers').set(auth(tok.admin));
    expect(res.body.data.length).toBe(2);
    expect(res.body.data.every((u) => u.role === 'CUSTOMER')).toBe(true);
    expect(res.body.data[0].password_hash).toBeUndefined();
    expect(res.body.data[0].password).toBeUndefined();
  });

  it('cari nama -> ketemu', async () => {
    const res = await request(app).get('/api/customers?cari=Budi').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].email).toBe('budi@test.local');
  });

  it('cari email (sebagian) -> ketemu', async () => {
    const res = await request(app).get('/api/customers?cari=siti@').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data[0].name).toBe('Siti Pemancing');
  });

  it('cari yang tidak ada -> array kosong', async () => {
    const res = await request(app).get('/api/customers?cari=tidakada').set(auth(tok.admin));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('detail customer -> 200; id non-customer -> 404', async () => {
    const ok = await request(app).get(`/api/customers/${customerSatu.id}`).set(auth(tok.admin));
    expect(ok.status).toBe(200);
    expect(ok.body.data.email).toBe('budi@test.local');

    const bukanCustomer = await request(app).get('/api/customers/1').set(auth(tok.admin));
    expect(bukanCustomer.status).toBe(404); // id 1 = admin, bukan customer
  });
});

describe('Customer: read-only', () => {
  it('POST /api/customers -> 404 (endpoint tidak ada)', async () => {
    const res = await request(app).post('/api/customers').set(auth(tok.admin))
      .send({ name: 'Baru', email: 'baru@test.local', password: 'Pass12345!', role: 'CUSTOMER' });
    expect(res.status).toBe(404);
  });

  it('PUT & DELETE /api/customers/:id -> 404, data customer tidak berubah', async () => {
    const put = await request(app).put(`/api/customers/${customerSatu.id}`).set(auth(tok.admin)).send({ name: 'Diubah' });
    const del = await request(app).delete(`/api/customers/${customerSatu.id}`).set(auth(tok.admin));
    expect(put.status).toBe(404);
    expect(del.status).toBe(404);

    const diDb = await User.findByPk(customerSatu.id);
    expect(diDb).not.toBeNull();
    expect(diDb.name).toBe('Budi Pemancing');
  });
});
