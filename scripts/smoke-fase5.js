// Uji menyeluruh Fase 5 (smoke test HTTP nyata) — dijalankan terhadap server yang hidup.
//
// Pakai:
//   DB_NAME=kk_fishing_test PORT=3005 node server.js     (terminal lain)
//   node scripts/smoke-fase5.js                          (BASE_URL default http://localhost:3005/api)
//
// Kredensial diambil dari .env (ADMIN_EMAIL/ADMIN_PASSWORD, KASIR_EMAIL/KASIR_PASSWORD).
// Skrip ini TIDAK memakai data dummy: semua request benar-benar dikirim ke API dan DB.
require('dotenv').config();

const BASE = process.env.BASE_URL || 'http://localhost:3005/api';

const hasil = [];
let adminToken = null;
let kasirToken = null;
let customerToken = null;
let staffId = null;
let kolamId = null;
let sesiId = null;
let kiloanId = null;
let bookingSesiId = null;
let bookingKiloanId = null;
let pesananId = null;

const tanggalBesok = () => {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
};

function catat(nama, lulus, detail) {
  hasil.push({ nama, lulus, detail });
  const tanda = lulus ? 'PASS' : 'FAIL';
  console.log(`${tanda}  ${nama}${detail ? ` — ${detail}` : ''}`);
}

async function kirim(method, path, { token, body, form, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const teks = await res.text();
  let json = null;
  try { json = teks ? JSON.parse(teks) : null; } catch (e) { json = null; }
  return { status: res.status, json, teks, headers: res.headers };
}

// cek(nama, method, path, opsi, harapStatus, validasiTambahan?)
async function cek(nama, method, path, opsi = {}, harap = 200, validasi) {
  try {
    const r = await kirim(method, path, opsi);
    const statusOk = Array.isArray(harap) ? harap.includes(r.status) : r.status === harap;
    const pesan = r.json && r.json.message ? r.json.message : '';
    const tambahan = validasi ? validasi(r) : null;
    const lulus = statusOk && (!validasi || !!tambahan);
    catat(nama, lulus, `HTTP ${r.status}${pesan ? ` "${pesan}"` : ''}${r.status !== (Array.isArray(harap) ? r.status : harap) && !statusOk ? '' : ''}${tambahan === false ? ' [validasi isi gagal]' : ''}`);
    return r;
  } catch (err) {
    catat(nama, false, `ERROR ${err.message}`);
    return { status: 0, json: null };
  }
}

(async () => {
  console.log(`BASE: ${BASE}\n`);

  // ---------- HEALTH ----------
  await cek('Health publik', 'GET', '/health', {}, 200, (r) => r.json && r.json.success === true);
  await cek('Endpoint tanpa token ditolak 401', 'GET', '/bookings', {}, 401);

  // ---------- AUTH ----------
  const emailBaru = `smoke${Date.now()}@kkfishing.com`;
  await cek('Register customer baru', 'POST', '/auth/register', {
    body: { name: 'Smoke Customer', email: emailBaru, password: 'rahasia123' },
  }, 201, (r) => r.json && r.json.data && r.json.data.user.role === 'CUSTOMER' && !JSON.stringify(r.json).includes('password_hash'));
  await cek('Register email duplikat ditolak 409', 'POST', '/auth/register', {
    body: { name: 'Smoke Customer', email: emailBaru, password: 'rahasia123' },
  }, 409);
  await cek('Register email tidak valid 400', 'POST', '/auth/register', {
    body: { name: 'X', email: 'bukan-email', password: 'rahasia123' },
  }, 400);
  await cek('Register password pendek 400', 'POST', '/auth/register', {
    body: { name: 'X', email: `pendek${Date.now()}@kkfishing.com`, password: '123' },
  }, 400);

  const loginAdmin = await cek('Login ADMIN', 'POST', '/auth/login', {
    body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  }, 200, (r) => r.json.data.user.role === 'ADMIN');
  adminToken = loginAdmin.json && loginAdmin.json.data && loginAdmin.json.data.accessToken;

  const loginKasir = await cek('Login KASIR', 'POST', '/auth/login', {
    body: { email: process.env.KASIR_EMAIL, password: process.env.KASIR_PASSWORD },
  }, 200, (r) => r.json.data.user.role === 'KASIR');
  kasirToken = loginKasir.json && loginKasir.json.data && loginKasir.json.data.accessToken;

  const loginCust = await cek('Login CUSTOMER', 'POST', '/auth/login', {
    body: { email: emailBaru, password: 'rahasia123' },
  }, 200, (r) => r.json.data.user.role === 'CUSTOMER');
  customerToken = loginCust.json && loginCust.json.data && loginCust.json.data.accessToken;
  const refreshCustomer = loginCust.json && loginCust.json.data && loginCust.json.data.refreshToken;

  await cek('Login password salah 401', 'POST', '/auth/login', {
    body: { email: process.env.ADMIN_EMAIL, password: 'salah12345' },
  }, 401);
  // Refresh memutar token: simpan token hasil rotasi untuk diuji logout nanti.
  const rotasi = await cek('Refresh token valid (rotasi)', 'POST', '/auth/refresh', { body: { refreshToken: refreshCustomer } }, 200);
  const refreshAktif = (rotasi.json && rotasi.json.data && rotasi.json.data.refreshToken) || refreshCustomer;
  await cek('Refresh token sampah 401', 'POST', '/auth/refresh', { body: { refreshToken: 'token-palsu' } }, 401);

  // ---------- PROFIL ----------
  await cek('Profil sendiri (GET)', 'GET', '/profile', { token: customerToken }, 200,
    (r) => r.json.data.email === emailBaru);
  await cek('Ubah nama sendiri', 'PUT', '/profile', { token: customerToken, body: { name: 'Smoke Customer 2' } }, 200,
    (r) => r.json.data.name === 'Smoke Customer 2');
  const ubahEmail = await cek('Ubah email via profil tidak mengubah email', 'PUT', '/profile', {
    token: customerToken, body: { email: 'diganti@kkfishing.com' },
  }, [200, 400]);
  if (ubahEmail.json && ubahEmail.json.data) {
    catat('Email tetap setelah percobaan ubah email', ubahEmail.json.data.email === emailBaru, `email=${ubahEmail.json.data.email}`);
  }
  await cek('Profil tanpa token 401', 'GET', '/profile', {}, 401);

  // ---------- KOLAM (CRUDS ke-1) ----------
  const daftarKolam = await cek('Daftar kolam publik', 'GET', '/kolam', {}, 200,
    (r) => Array.isArray(r.json.data) && r.json.data.length >= 2);
  const kolamSesi = (daftarKolam.json.data || []).find((k) => k.sistem === 'SESI');
  const kolamKiloan = (daftarKolam.json.data || []).find((k) => k.sistem === 'KILOAN');
  kolamId = kolamSesi && kolamSesi.id;
  kiloanId = kolamKiloan && kolamKiloan.id;
  catat('Seed memuat 1 kolam SESI + 1 kolam KILOAN',
    !!kolamSesi && !!kolamKiloan && Number(kolamSesi.harga) === 100000 && Number(kolamKiloan.harga) === 35000,
    `SESI=${kolamSesi && kolamSesi.harga} KILOAN=${kolamKiloan && kolamKiloan.harga}`);

  const kolamBaru = await cek('Admin tambah kolam', 'POST', '/kolam', {
    token: adminToken,
    body: { kode: `SMK${Date.now() % 100000}`, nama: 'Kolam Uji Fase 5', jenisIkan: 'Nila', kapasitas: 10, harga: 45000, durasiJam: 2, sistem: 'SESI' },
  }, 201);
  const kolamUjiId = kolamBaru.json && kolamBaru.json.data && kolamBaru.json.data.id;
  await cek('Admin ubah kolam', 'PUT', `/kolam/${kolamUjiId}`, { token: adminToken, body: { harga: 55000 } }, 200,
    (r) => Number(r.json.data.harga) === 55000);
  await cek('Cari kolam (search)', 'GET', '/kolam?search=Uji', {}, 200,
    (r) => r.json.data.some((k) => k.nama.includes('Uji')));
  await cek('Customer tidak boleh tambah kolam 403', 'POST', '/kolam', {
    token: customerToken, body: { nama: 'X', kapasitas: 5, harga: 1000 },
  }, 403);
  await cek('Kasir tidak boleh tambah kolam 403', 'POST', '/kolam', {
    token: kasirToken, body: { nama: 'X', kapasitas: 5, harga: 1000 },
  }, 403);
  await cek('Validasi kolam: kapasitas negatif 400', 'POST', '/kolam', {
    token: adminToken, body: { nama: 'Salah', kapasitas: -1, harga: 5000 },
  }, 400);
  // SRS REQ-KOL-6: harga hanya dilarang negatif (0 masih sah saat admin menyiapkan kolam).
  await cek('Validasi kolam: harga negatif ditolak 400', 'POST', '/kolam', {
    token: adminToken, body: { nama: 'Salah', kapasitas: 5, harga: -1000 },
  }, 400);
  await cek('Validasi kolam: KILOAN tanpa jam operasional 400', 'POST', '/kolam', {
    token: adminToken, body: { nama: 'Kiloan Salah', kapasitas: 5, harga: 30000, sistem: 'KILOAN' },
  }, 400);

  // ---------- SESI KOLAM ----------
  const buatSesi = await cek('Admin tambah sesi 14:00-17:00', 'POST', `/kolam/${kolamUjiId}/sesi`, {
    token: adminToken, body: { nama: 'Sesi Uji', jamMulai: '14:00', jamSelesai: '17:00', kuota: 5 },
  }, 201);
  sesiId = buatSesi.json && buatSesi.json.data && buatSesi.json.data.id;
  await cek('Sesi tumpang tindih ditolak 400', 'POST', `/kolam/${kolamUjiId}/sesi`, {
    token: adminToken, body: { nama: 'Bentrok', jamMulai: '16:00', jamSelesai: '18:00' },
  }, 400);
  await cek('Sesi jam terbalik ditolak 400', 'POST', `/kolam/${kolamUjiId}/sesi`, {
    token: adminToken, body: { nama: 'Terbalik', jamMulai: '20:00', jamSelesai: '18:00' },
  }, 400);
  await cek('Daftar sesi publik', 'GET', `/kolam/${kolamUjiId}/sesi`, {}, 200,
    (r) => Array.isArray(r.json.data) && r.json.data.length >= 1);
  await cek('Customer tidak boleh buat sesi 403', 'POST', `/kolam/${kolamUjiId}/sesi`, {
    token: customerToken, body: { nama: 'X', jamMulai: '08:00', jamSelesai: '09:00' },
  }, 403);
  await cek('Ketersediaan SESI publik', 'GET', `/kolam/${kolamUjiId}/ketersediaan?tanggal=${tanggalBesok()}`, {}, 200,
    (r) => Array.isArray(r.json.data.sesi) && typeof r.json.data.sesi[0].sisaKuota === 'number');
  await cek('Ketersediaan KILOAN publik', 'GET', `/kolam/${kiloanId}/ketersediaan?tanggal=${tanggalBesok()}`, {}, 200,
    (r) => r.json.data.jamBuka === '08:00:00' && r.json.data.jamTutup === '23:00:00');

  // ---------- BOOKING (CRUDS ke-2) ----------
  const bookingSesi = await cek('Customer booking SESI', 'POST', '/bookings', {
    token: customerToken, body: { kolamId: kolamUjiId, tanggal: tanggalBesok(), sesiId },
  }, 201, (r) => Number(r.json.data.totalHarga) === 55000);
  bookingSesiId = bookingSesi.json && bookingSesi.json.data && bookingSesi.json.data.id;
  await cek('Booking ganda di sesi sama ditolak 400', 'POST', '/bookings', {
    token: customerToken, body: { kolamId: kolamUjiId, tanggal: tanggalBesok(), sesiId },
  }, 400);
  await cek('Booking tanggal lampau ditolak 400', 'POST', '/bookings', {
    token: customerToken, body: { kolamId: kolamUjiId, tanggal: '2020-01-01', sesiId },
  }, 400);
  await cek('Booking SESI tanpa sesiId ditolak 400', 'POST', '/bookings', {
    token: customerToken, body: { kolamId: kolamUjiId, tanggal: tanggalBesok() },
  }, 400);
  const bookingKiloan = await cek('Customer booking KILOAN (tanpa jam)', 'POST', '/bookings', {
    token: customerToken, body: { kolamId: kiloanId, tanggal: tanggalBesok() },
  }, 201, (r) => Number(r.json.data.totalHarga) === 0 && r.json.data.jamSelesai === null);
  bookingKiloanId = bookingKiloan.json && bookingKiloan.json.data && bookingKiloan.json.data.id;
  await cek('Booking KILOAN jam di luar operasional 400', 'POST', '/bookings', {
    token: customerToken, body: { kolamId: kiloanId, tanggal: tanggalBesok(), jamMulai: '05:00' },
  }, 400);
  await cek('Customer lihat booking sendiri', 'GET', '/bookings', { token: customerToken }, 200,
    (r) => Array.isArray(r.json.data) && r.json.data.length >= 2);
  await cek('Admin lihat semua booking', 'GET', '/bookings', { token: adminToken }, 200);
  await cek('Admin cari booking berdasarkan kode', 'GET', '/bookings?search=KF', { token: adminToken }, 200,
    (r) => Array.isArray(r.json.data));
  await cek('Admin filter booking berdasarkan status', 'GET', '/bookings?status=PENDING', { token: adminToken }, 200,
    (r) => r.json.data.every((b) => b.status === 'PENDING'));
  await cek('Filter status booking tidak valid 400', 'GET', '/bookings?status=LUNAS', { token: adminToken }, 400);
  await cek('Filter tanggal booking tidak valid 400', 'GET', '/bookings?tanggal=31-12-2026', { token: adminToken }, 400);
  await cek('Customer cari booking miliknya', 'GET', '/bookings?search=KF', { token: customerToken }, 200,
    (r) => r.json.data.every((b) => b.userId === loginCust.json.data.user.id));
  await cek('Admin ubah status booking 403 (RBAC v3: hanya Kasir)', 'PATCH', `/bookings/${bookingSesiId}/status`, {
    token: adminToken, body: { status: 'DISETUJUI' },
  }, 403);
  await cek('Kasir setujui booking SESI', 'PATCH', `/bookings/${bookingSesiId}/status`, {
    token: kasirToken, body: { status: 'DISETUJUI' },
  }, 200, (r) => r.json.data.status === 'DISETUJUI');
  await cek('Lompat status booking ditolak 400', 'PATCH', `/bookings/${bookingSesiId}/status`, {
    token: kasirToken, body: { status: 'SELESAI' },
  }, 400);
  const mulaiSesi = await cek('Kasir Mulai SESI + TUNAI -> transaksi LUNAS otomatis', 'PATCH', `/bookings/${bookingSesiId}/status`, {
    token: kasirToken, body: { status: 'BERLANGSUNG', metodeBayar: 'TUNAI' },
  }, 200, (r) => r.json.transaksi
    && r.json.transaksi.status === 'LUNAS'
    && r.json.transaksi.metodeBayar === 'TUNAI'
    && Number(r.json.transaksi.totalBayar) === 55000);
  const trxSesiId = mulaiSesi.json && mulaiSesi.json.data.transaksi && mulaiSesi.json.data.transaksi.id;
  await cek('Metode bayar tidak dikenal ditolak 400', 'PATCH', `/bookings/${bookingSesiId}/status`, {
    token: kasirToken, body: { status: 'SELESAI', metodeBayar: 'QRIS' },
  }, 400);

  // ---------- KATEGORI (CRUDS ke-3) ----------
  const kategori = await cek('Admin tambah kategori', 'POST', '/kategori', {
    token: adminToken, body: { nama: `Kategori Uji ${Date.now() % 10000}` },
  }, 201);
  const kategoriId = kategori.json && kategori.json.data && kategori.json.data.id;
  await cek('Daftar kategori publik + search', 'GET', '/kategori?search=Kategori', {}, 200,
    (r) => Array.isArray(r.json.data));
  await cek('Admin ubah kategori', 'PUT', `/kategori/${kategoriId}`, {
    token: adminToken, body: { nama: 'Kategori Uji Diubah' },
  }, 200);
  await cek('Customer tambah kategori 403', 'POST', '/kategori', {
    token: customerToken, body: { nama: 'Nope' },
  }, 403);

  // ---------- PRODUK (CRUDS ke-4) ----------
  const produk = await cek('Admin tambah produk', 'POST', '/produk', {
    token: adminToken,
    body: { kategoriId, nama: `Produk Uji ${Date.now() % 10000}`, harga: 12000, stok: 20, status: 'TERSEDIA' },
  }, 201);
  const produkId = produk.json && produk.json.data && produk.json.data.id;
  await cek('Daftar produk publik', 'GET', '/produk', {}, 200, (r) => Array.isArray(r.json.data));
  await cek('Produk: harga negatif ditolak 400', 'POST', '/produk', {
    token: adminToken, body: { kategoriId, nama: 'Salah', harga: -1, stok: 1 },
  }, 400);

  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const formFoto = new FormData();
  formFoto.append('foto', new Blob([Buffer.from(pngBase64, 'base64')], { type: 'image/png' }), 'produk.png');
  const uploadFoto = await cek('Admin unggah foto produk (PNG)', 'POST', `/produk/${produkId}/foto`, {
    token: adminToken, form: formFoto,
  }, [200, 201], (r) => !!(r.json.data && r.json.data.fotoUrl));
  const fotoUrl = uploadFoto.json && uploadFoto.json.data && uploadFoto.json.data.fotoUrl;

  const formSalah = new FormData();
  formSalah.append('foto', new Blob([Buffer.from('bukan gambar')], { type: 'text/plain' }), 'catatan.txt');
  await cek('Upload tipe selain JPEG/PNG ditolak 400', 'POST', `/produk/${produkId}/foto`, {
    token: adminToken, form: formSalah,
  }, 400);
  await cek('Customer unggah foto produk 403', 'POST', `/produk/${produkId}/foto`, {
    token: customerToken, form: (() => {
      const f = new FormData();
      f.append('foto', new Blob([Buffer.from(pngBase64, 'base64')], { type: 'image/png' }), 'p.png');
      return f;
    })(),
  }, 403);

  // ---------- KERANJANG (milik customer, wajib pakai token) ----------
  await cek('Keranjang tanpa token 401', 'GET', '/keranjang', {}, 401);
  await cek('Keranjang admin 403 (fitur customer)', 'GET', '/keranjang', { token: adminToken }, 403);
  await cek('Customer tambah item keranjang', 'POST', '/keranjang', {
    token: customerToken, body: { produkKantinId: produkId, jumlah: 2 },
  }, [200, 201], (r) => !!(r.json.data && r.json.data.userId));
  const isiKeranjang = await cek('Keranjang customer hanya miliknya', 'GET', '/keranjang', { token: customerToken }, 200,
    (r) => Array.isArray(r.json.data) && r.json.data.length >= 1);
  const itemIds = (isiKeranjang.json.data || []).map((i) => i.id);

  // ---------- PESANAN ----------
  await cek('Pesanan tanpa nomorLapak ditolak 400', 'POST', '/pesanan/from-cart', {
    token: customerToken, body: { bookingId: bookingSesiId, itemIds },
  }, 400);
  await cek('Pesanan nomorLapak di luar kapasitas ditolak 400', 'POST', '/pesanan/from-cart', {
    token: customerToken, body: { bookingId: bookingSesiId, nomorLapak: 999, itemIds },
  }, 400);
  const pesanan = await cek('Customer buat pesanan dari keranjang (nomorLapak 1)', 'POST', '/pesanan/from-cart', {
    token: customerToken, body: { bookingId: bookingSesiId, nomorLapak: 1, itemIds },
  }, 201, (r) => !!r.json.data && Number(r.json.data.totalHarga) > 0 && r.json.data.nomorLapak === 1
      && r.json.data.kolamId === kolamUjiId);
  pesananId = pesanan.json && pesanan.json.data && pesanan.json.data.id;
  await cek('Kasir lihat pesanan masuk', 'GET', '/pesanan', { token: kasirToken }, 200);
  // SRS 4.3: customer boleh GET /api/pesanan, tetapi hasilnya HANYA miliknya.
  await cek('Customer lihat pesanan: hanya miliknya', 'GET', '/pesanan', { token: customerToken }, 200,
    (r) => Array.isArray(r.json.data) && r.json.data.every((p) => p.userId === loginCust.json.data.user.id));
  await cek('Pesanan tanpa item keranjang ditolak 400', 'POST', '/pesanan/from-cart', {
    token: customerToken, body: { bookingId: bookingKiloanId, nomorLapak: 1, itemIds: [] },
  }, [400, 403]);

  // ---------- BOOKING KILOAN: selesai ditimbang (RBAC v3: Kasir) ----------
  await cek('Kasir setujui booking KILOAN', 'PATCH', `/bookings/${bookingKiloanId}/status`, {
    token: kasirToken, body: { status: 'DISETUJUI' },
  }, 200);
  await cek('Kasir Mulai booking KILOAN (belum bayar)', 'PATCH', `/bookings/${bookingKiloanId}/status`, {
    token: kasirToken, body: { status: 'BERLANGSUNG' },
  }, 200);
  await cek('Selesai KILOAN tanpa beratKg ditolak 400', 'PATCH', `/bookings/${bookingKiloanId}/status`, {
    token: kasirToken, body: { status: 'SELESAI' },
  }, 400);
  await cek('Selesai KILOAN berat 0 ditolak 400', 'PATCH', `/bookings/${bookingKiloanId}/status`, {
    token: kasirToken, body: { status: 'SELESAI', beratKg: 0 },
  }, 400);
  await cek('Selesai KILOAN berat bukan angka ditolak 400', 'PATCH', `/bookings/${bookingKiloanId}/status`, {
    token: kasirToken, body: { status: 'SELESAI', beratKg: 'dua' },
  }, 400);
  const selesaiKiloan = await cek('Selesai KILOAN 2 kg bayar nanti -> transaksi BELUM_LUNAS Rp70.000', 'PATCH', `/bookings/${bookingKiloanId}/status`, {
    token: kasirToken, body: { status: 'SELESAI', beratKg: 2 },
  }, 200, (r) => r.json.transaksi
    && Number(r.json.transaksi.totalBayar) === 70000
    && r.json.transaksi.status === 'BELUM_LUNAS'
    && r.json.transaksi.metodeBayar === null
    && Number(r.json.transaksi.beratKg) === 2);
  const trxKiloanId = selesaiKiloan.json && selesaiKiloan.json.data.transaksi && selesaiKiloan.json.data.transaksi.id;

  // ---------- TRANSAKSI (RBAC v3: KASIR) ----------
  await cek('Admin GET transaksi 403 (RBAC v3)', 'GET', '/transaksi', { token: adminToken }, 403);
  await cek('Customer GET transaksi 403', 'GET', '/transaksi', { token: customerToken }, 403);
  await cek('Kasir lihat daftar transaksi', 'GET', '/transaksi', { token: kasirToken }, 200,
    (r) => Array.isArray(r.json.data));
  await cek('Transaksi booking SESI tidak dobel', 'POST', '/transaksi', {
    token: kasirToken, body: { bookingId: bookingSesiId, metodeBayar: 'TUNAI' },
  }, 400);
  await cek('Transaksi KILOAN tanpa berat ditolak 400', 'POST', '/transaksi', {
    token: kasirToken, body: { bookingId: bookingKiloanId, metodeBayar: 'TUNAI' },
  }, 400);
  await cek('Transaksi SESI dengan berat ditolak 400', 'POST', '/transaksi', {
    token: kasirToken, body: { bookingId: bookingSesiId, metodeBayar: 'TUNAI', beratKg: 2 },
  }, 400);
  if (trxKiloanId) {
    await cek('Tandai LUNAS tanpa metode ditolak 400', 'PATCH', `/transaksi/${trxKiloanId}/status`, {
      token: kasirToken, body: { status: 'LUNAS' },
    }, 400);
    await cek('Kasir tandai LUNAS dengan TRANSFER', 'PATCH', `/transaksi/${trxKiloanId}/status`, {
      token: kasirToken, body: { status: 'LUNAS', metodeBayar: 'TRANSFER' },
    }, 200, (r) => !!r.json.data.dibayarPada && r.json.data.metodeBayar === 'TRANSFER');
    await cek('Status mundur LUNAS->BELUM_LUNAS ditolak 400', 'PATCH', `/transaksi/${trxKiloanId}/status`, {
      token: kasirToken, body: { status: 'BELUM_LUNAS' },
    }, 400);
    const formBukti = new FormData();
    formBukti.append('bukti', new Blob([Buffer.from(pngBase64, 'base64')], { type: 'image/png' }), 'bukti.png');
    await cek('Upload bukti TRANSFER diterima 201', 'POST', `/transaksi/${trxKiloanId}/bukti`, {
      token: kasirToken, form: formBukti,
    }, 201);
  }
  if (trxSesiId) {
    const formTunai = new FormData();
    formTunai.append('bukti', new Blob([Buffer.from(pngBase64, 'base64')], { type: 'image/png' }), 'bukti.png');
    await cek('Bukti untuk transaksi TUNAI ditolak 400', 'POST', `/transaksi/${trxSesiId}/bukti`, {
      token: kasirToken, form: formTunai,
    }, 400);
  }

  // ---------- DASHBOARD & LAPORAN ----------
  await cek('Dashboard admin', 'GET', '/dashboard', { token: adminToken }, 200,
    (r) => typeof r.json.data.jumlahKolam === 'number');
  await cek('Dashboard kasir 403', 'GET', '/dashboard', { token: kasirToken }, 403);
  await cek('Dashboard customer 403', 'GET', '/dashboard', { token: customerToken }, 403);
  await cek('Laporan ringkasan admin', 'GET', '/laporan/ringkasan', { token: adminToken }, 200);
  await cek('Laporan pendapatan admin + deret harian', 'GET', '/laporan/pendapatan?dari=2026-12-01&sampai=2026-12-31', { token: adminToken }, 200,
    (r) => r.json.data
      && Array.isArray(r.json.data.perPeriode)
      && Array.isArray(r.json.data.deretHarian)
      && r.json.data.deretHarian.length === 31
      && typeof r.json.data.totalPendapatan === 'number');
  await cek('Deret harian default 7 hari', 'GET', '/laporan/pendapatan', { token: adminToken }, 200,
    (r) => r.json.data.deretHarian.length === 7);
  await cek('Rentang pendapatan 91 hari ditolak 400', 'GET', '/laporan/pendapatan?dari=2026-01-01&sampai=2026-12-31', { token: adminToken }, 400);
  await cek('Laporan kasir 403', 'GET', '/laporan/ringkasan', { token: kasirToken }, 403);
  await cek('Laporan pendapatan kasir 403', 'GET', '/laporan/pendapatan', { token: kasirToken }, 403);

  // ---------- AKUN STAF (CRUDS ke-5) & CUSTOMER ----------
  const staff = await cek('Admin tambah akun staf KASIR', 'POST', '/users', {
    token: adminToken,
    body: { name: 'Smoke Kasir', email: `smokestaff${Date.now()}@kkfishing.com`, password: 'rahasia123', role: 'KASIR' },
  }, 201, (r) => !JSON.stringify(r.json).includes('password_hash'));
  staffId = staff.json && staff.json.data && staff.json.data.id;
  await cek('Daftar akun staf + search (admin)', 'GET', '/users?search=Smoke', { token: adminToken }, 200);
  await cek('Kasir tidak bisa kelola akun staf 403', 'GET', '/users', { token: kasirToken }, 403);
  await cek('Customer tidak bisa kelola akun staf 403', 'GET', '/users', { token: customerToken }, 403);
  const adminId = loginAdmin.json && loginAdmin.json.data && loginAdmin.json.data.user && loginAdmin.json.data.user.id;
  await cek('Admin tidak bisa menonaktifkan dirinya sendiri 400', 'PATCH', `/users/${adminId}/nonaktifkan`, {
    token: adminToken,
  }, 400);
  await cek('Admin menonaktifkan staf baru', 'PATCH', `/users/${staffId}/nonaktifkan`, { token: adminToken }, 200);
  await cek('Staf nonaktif tidak bisa login 403', 'POST', '/auth/login', {
    body: { email: staff.json.data.email, password: 'rahasia123' },
  }, 403);
  await cek('Daftar customer (admin, baca saja)', 'GET', '/customers?search=Smoke', { token: adminToken }, 200);
  await cek('Kasir lihat customer 403', 'GET', '/customers', { token: kasirToken }, 403);

  // ---------- FILE STATIS ----------
  if (fotoUrl) {
    const res = await fetch(`http://localhost:${new URL(BASE).port}${fotoUrl}`);
    catat('File foto produk dapat diakses lewat URL publik', res.status === 200 && (res.headers.get('content-type') || '').includes('image'),
      `HTTP ${res.status} ${res.headers.get('content-type')}`);
  }

  // ---------- LOGOUT ----------
  await cek('Logout customer (cabut refresh token)', 'POST', '/auth/logout', { token: customerToken, body: { refreshToken: refreshAktif } }, 200,
    (r) => r.json.data && r.json.data.dicabut >= 1);
  await cek('Refresh token setelah logout 401', 'POST', '/auth/refresh', { body: { refreshToken: refreshAktif } }, 401);
  await cek('Route tidak dikenal dibalas 404 (bukan 403)', 'GET', '/tidak-ada-route', { token: customerToken }, 404);

  // ---------- ATURAN HAPUS KOLAM (REQ-KOL-4) ----------
  await cek('Hapus kolam ditolak 409 selama booking aktif', 'DELETE', `/kolam/${kolamUjiId}`, { token: adminToken }, 409);

  // ---------- PEMBERSIHAN DATA UJI ----------
  await cek('Admin hapus produk uji', 'DELETE', `/produk/${produkId}`, { token: adminToken }, [200, 204]);
  // Kasir menyelesaikan booking (hanya KASIR yang mengubah status) supaya kolam bisa dihapus.
  await cek('Kasir selesaikan booking SESI (transaksi tidak dobel)', 'PATCH', `/bookings/${bookingSesiId}/status`, {
    token: kasirToken, body: { status: 'SELESAI' },
  }, 200, (r) => r.json.transaksi && Number(r.json.transaksi.totalBayar) === 55000);
  await cek('Admin hapus kolam uji', 'DELETE', `/kolam/${kolamUjiId}`, { token: adminToken }, [200, 204]);

  // ---------- RINGKASAN ----------
  const total = hasil.length;
  const lulus = hasil.filter((h) => h.lulus).length;
  const gagal = hasil.filter((h) => !h.lulus);
  console.log(`\n===== RINGKASAN SMOKE TEST =====`);
  console.log(`Total pemeriksaan: ${total}`);
  console.log(`PASS: ${lulus}`);
  console.log(`FAIL: ${gagal.length}`);
  if (gagal.length) {
    console.log('\nDaftar FAIL:');
    gagal.forEach((g, i) => console.log(`  ${i + 1}. ${g.nama} — ${g.detail}`));
  }
  process.exit(gagal.length ? 1 : 0);
})().catch((err) => {
  console.error('SMOKE TEST GAGAL TOTAL:', err);
  process.exit(2);
});
