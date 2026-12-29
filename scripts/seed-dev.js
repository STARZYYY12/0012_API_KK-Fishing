// Seed data development KK Fishing: akun ADMIN & KASIR + kolam/kategori/produk dasar.
// Pakai: npm run seed
// Idempotent: data yang sudah ada (berdasarkan email/kode) tidak diduplikasi.
// Ditolak jalan bila NODE_ENV=production.
require('dotenv').config();
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const User = require('../models/user');
const Kolam = require('../models/kolam');
const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');

const AKUN = [
  { kode: 'ADM001', name: 'Admin KK Fishing', email: 'admin@kkfishing.com', password: 'Admingacor', role: 'ADMIN' },
  { kode: 'KSR001', name: 'Kasir KK Fishing', email: 'kasir@kkfishing.com', password: 'Kasirgacor', role: 'KASIR' },
];

const KOLAM = [
  { kode: 'KF001', nama: 'Kolam Nila A', jenisIkan: 'Nila', kapasitas: 30, harga: 50000, status: 'TERSEDIA' },
  { kode: 'KF002', nama: 'Kolam Lele B', jenisIkan: 'Lele', kapasitas: 25, harga: 40000, status: 'TERSEDIA' },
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

  // 1) Akun ADMIN & KASIR
  for (const akun of AKUN) {
    // Dicari lewat email baru ATAU kode akun, supaya email lama (mis. @kkfishing.local)
    // ikut diganti tanpa membuat akun duplikat.
    const ada = await User.findOne({ where: { [Op.or]: [{ email: akun.email }, { kode: akun.kode }] } });
    if (ada) {
      const emailLama = ada.email;
      // Password demo ikut diset ulang supaya login selalu bisa dipakai
      // (kalau lupa password, cukup jalankan `npm run seed` lagi).
      await ada.update({
        email: akun.email,
        kode: ada.kode || akun.kode,
        role: akun.role,
        is_active: true,
        password_hash: await bcrypt.hash(akun.password, 10),
      });
      if (emailLama !== akun.email) {
        console.log(`- akun ${akun.role} diganti email: ${emailLama} -> ${akun.email} (password diset ulang)`);
      } else {
        console.log(`- akun ${akun.role} sudah ada: ${akun.email} (role/status/password disinkronkan)`);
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

  // 2) Kolam + tarif per jam (wajib > 0 supaya booking bisa dibuat)
  for (const k of KOLAM) {
    const ada = await Kolam.findOne({ where: { kode: k.kode } });
    if (ada) {
      await ada.update({ harga: k.harga, status: k.status });
      console.log(`- kolam ${k.kode} sudah ada (tarif Rp ${k.harga}/jam disinkronkan)`);
    } else {
      await Kolam.create(k);
      console.log(`- kolam ${k.kode} dibuat (${k.nama}, Rp ${k.harga}/jam)`);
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
  AKUN.forEach((a) => console.log(`  ${a.role.padEnd(8)} ${a.email} / ${a.password}`));

  await sequelize.close();
})().catch(async (err) => {
  console.error('SEED GAGAL:', err.message);
  process.exit(1);
});
