// Seed data DEVELOPMENT/TES saja (tidak jalan otomatis, hanya lewat `npm run seed`).
// Isi: akun ADMIN & KASIR (kredensial dari .env), kolam Galatama Lele (sistem SESI,
// 2 sesi harian) dan kolam Ikan Mas Kiloan (KILOAN, jam operasional 08:00-23:00).
// Nilai kapasitas & harga adalah CONTOH; admin dapat mengubahnya lewat aplikasi.
// Idempotent: dijalankan dua kali tidak membuat duplikasi. Ditolak bila NODE_ENV=production.
require('dotenv').config();
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');

// Kredensial TIDAK ditulis di kode: wajib dari .env (ADMIN_EMAIL/ADMIN_PASSWORD, dst).
const AKUN = [
  {
    kode: 'ADM001',
    name: 'Admin KK Fishing',
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    role: 'ADMIN',
  },
  {
    kode: 'KSR001',
    name: 'Kasir KK Fishing',
    email: process.env.KASIR_EMAIL,
    password: process.env.KASIR_PASSWORD,
    role: 'KASIR',
  },
];

const KOLAM = [
  // DATA USAHA FINAL — hanya dua kolam ini yang canonical.
  // Galatama Lele: SESI, tarif PER SESI PER PESERTA (bukan per jam), 3 jam per sesi.
  { kode: 'KF001', nama: 'Galatama Lele', jenisIkan: 'Lele', kapasitas: 20, harga: 100000, durasiJam: 3, sistem: 'SESI', status: 'TERSEDIA' },
  // Ikan Mas Kiloan: buka 08:00-23:00, tarif PER KG.
  { kode: 'KF003', nama: 'Ikan Mas Kiloan', jenisIkan: 'Mas', kapasitas: 30, harga: 35000, durasiJam: 1, sistem: 'KILOAN', jamBuka: '08:00', jamTutup: '23:00', status: 'TERSEDIA' },
];

// Jadwal sesi mancing yang ditentukan admin (berlaku setiap hari). Kuota CONTOH.
const SESI = [
  { kolam: 'KF001', nama: 'Sesi 1', jamMulai: '14:00', jamSelesai: '17:00', kuota: 20 },
  { kolam: 'KF001', nama: 'Sesi 2', jamMulai: '20:00', jamSelesai: '23:00', kuota: 20 },
];

const KATEGORI = [
  { kode: 'KP001', nama: 'Makanan' },
  { kode: 'KP002', nama: 'Minuman' },
];

const PRODUK = [
  { kode: 'PRD001', nama: 'Nasi Goreng', kategori: 'KP001', harga: 15000, stok: 30 },
  { kode: 'PRD002', nama: 'Mie Goreng', kategori: 'KP001', harga: 13000, stok: 30 },
  { kode: 'PRD003', nama: 'Pisang Goreng', kategori: 'KP001', harga: 8000, stok: 40 },
  { kode: 'PRD004', nama: 'Es Teh Manis', kategori: 'KP002', harga: 5000, stok: 50 },
  { kode: 'PRD005', nama: 'Kopi Hitam', kategori: 'KP002', harga: 6000, stok: 40 },
];

(async () => {
  if (process.env.NODE_ENV === 'production') {
    console.error('DITOLAK: seed tidak boleh dijalankan di NODE_ENV=production.');
    process.exit(1);
  }

  console.log('Database:', process.env.DB_NAME);

  // 1) Akun ADMIN & KASIR — kredensial WAJIB dari .env, tidak ada password di kode.
  for (const akun of AKUN) {
    if (!akun.email || !akun.password) {
      console.warn(
        `- akun ${akun.role} DILEWATI: isi ${akun.role === 'ADMIN' ? 'ADMIN_EMAIL/ADMIN_PASSWORD' : 'KASIR_EMAIL/KASIR_PASSWORD'} di .env`
      );
      continue;
    }
    // Dicari lewat email baru ATAU kode akun, supaya email lama (mis. @kkfishing.local)
    // ikut diganti tanpa membuat akun duplikat.
    const ada = await User.findOne({ where: { [Op.or]: [{ email: akun.email }, { kode: akun.kode }] } });
    if (ada) {
      const emailLama = ada.email;
      // Password ikut disinkronkan dari .env (kalau lupa password, jalankan seed lagi).
      await ada.update({
        email: akun.email,
        kode: ada.kode || akun.kode,
        role: akun.role,
        is_active: true,
        password_hash: await bcrypt.hash(akun.password, 10),
      });
      if (emailLama !== akun.email) {
        console.log(`- akun ${akun.role} diganti email: ${emailLama} -> ${akun.email} (password dari .env)`);
      } else {
        console.log(`- akun ${akun.role} sudah ada: ${akun.email} (role/status/password dari .env)`);
      }
    } else {
      await User.create({
        kode: akun.kode,
        name: akun.name,
        email: akun.email,
        password_hash: await bcrypt.hash(akun.password, 10),
        role: akun.role,
        is_active: true,
      });
      console.log(`- akun ${akun.role} dibuat: ${akun.email}`);
    }
  }

  // 2) Kolam (Galatama Lele SESI + Ikan Mas Kiloan). Harga/kapasitas = CONTOH.
  for (const k of KOLAM) {
    const ada = await Kolam.findOne({ where: { kode: k.kode } });
    if (ada) {
      await ada.update({
        nama: k.nama,
        jenisIkan: k.jenisIkan,
        kapasitas: k.kapasitas,
        harga: k.harga,
        durasiJam: k.durasiJam,
        sistem: k.sistem,
        jamBuka: k.sistem === 'KILOAN' ? k.jamBuka : null,
        jamTutup: k.sistem === 'KILOAN' ? k.jamTutup : null,
        status: k.status,
      });
      console.log(`- kolam ${k.kode} sudah ada (${k.sistem}, Rp ${k.harga}, ${k.durasiJam} jam/sesi)`);
    } else {
      await Kolam.create(k);
      console.log(`- kolam ${k.kode} dibuat (${k.nama}, ${k.sistem}, Rp ${k.harga})`);
    }
  }

  // 2b) Jadwal sesi mancing (khusus kolam sistem SESI)
  for (const s of SESI) {
    const kolam = await Kolam.findOne({ where: { kode: s.kolam } });
    if (!kolam) {
      console.log(`- sesi ${s.kolam} ${s.nama} dilewati (kolam tidak ada)`);
      continue;
    }
    const ada = await SesiKolam.findOne({ where: { kolamId: kolam.id, nama: s.nama } });
    if (ada) {
      await ada.update({ jamMulai: s.jamMulai, jamSelesai: s.jamSelesai, isAktif: true, kuota: s.kuota });
      console.log(`- sesi ${s.kolam} ${s.nama} sudah ada (${s.jamMulai}-${s.jamSelesai}, kuota ${s.kuota})`);
    } else {
      await SesiKolam.create({
        kolamId: kolam.id, nama: s.nama, jamMulai: s.jamMulai, jamSelesai: s.jamSelesai,
        isAktif: true, kuota: s.kuota,
      });
      console.log(`- sesi ${s.kolam} ${s.nama} dibuat (${s.jamMulai}-${s.jamSelesai}, kuota ${s.kuota})`);
    }
  }

  // 3) Kategori & produk kantin
  for (const c of KATEGORI) {
    const ada = await Kategori.findOne({ where: { kode: c.kode } });
    if (ada) {
      console.log(`- kategori ${c.kode} sudah ada`);
    } else {
      await Kategori.create(c);
      console.log(`- kategori ${c.kode} dibuat (${c.nama})`);
    }
  }

  for (const p of PRODUK) {
    const ada = await ProdukKantin.findOne({ where: { kode: p.kode } });
    const kategori = await Kategori.findOne({ where: { kode: p.kategori } });
    if (!kategori) {
      console.log(`- produk ${p.kode} dilewati (kategori ${p.kategori} tidak ada)`);
      continue;
    }
    if (ada) {
      await ada.update({ harga: p.harga, stok: p.stok, kategoriId: kategori.id });
      console.log(`- produk ${p.kode} sudah ada (harga/stok disinkronkan)`);
    } else {
      await ProdukKantin.create({
        kode: p.kode, nama: p.nama, kategoriId: kategori.id, harga: p.harga, stok: p.stok, is_aktif: true,
      });
      console.log(`- produk ${p.kode} dibuat (${p.nama}, Rp ${p.harga})`);
    }
  }

  // 4) Ringkasan akun akhir
  const semuaUser = await User.findAll({ order: [['id', 'ASC']] });
  console.log('\nAkun di database:');
  semuaUser.forEach((u) => console.log(`  ${u.role.padEnd(8)} ${u.email} (aktif=${u.is_active})`));

  console.log('\nLogin aplikasi (emulator, backend harus jalan di localhost:3000):');
  AKUN.forEach((a) => console.log(`  ${a.role.padEnd(8)} ${a.email || '-'} / (password dari .env)`));

  await sequelize.close();
})().catch(async (err) => {
  console.error('SEED GAGAL:', err.message);
  process.exit(1);
});
