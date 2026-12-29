const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Kolam = sequelize.define('Kolam', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kode: { type: DataTypes.STRING(10), unique: true },
  nama: { type: DataTypes.STRING(100), allowNull: false },
  jenisIkan: { type: DataTypes.STRING(50) },
  kapasitas: { type: DataTypes.INTEGER, defaultValue: 0 },
  // Tarif sewa per jam (Fase 2): dipakai menghitung booking.total_harga.
  harga: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  // Durasi standar satu sesi sewa (jam). Dipakai Android untuk mengisi jam selesai.
  durasiJam: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  // SESI = jadwal sesi tetap yang ditentukan admin; KILOAN = buka terus, bayar per kg.
  sistem: { type: DataTypes.ENUM('SESI', 'KILOAN'), allowNull: false, defaultValue: 'SESI' },
  // Jam operasional (hanya kolam KILOAN; NULL untuk SESI — dijaga CHECK di database).
  jamBuka: { type: DataTypes.TIME },
  jamTutup: { type: DataTypes.TIME },
  status: { type: DataTypes.ENUM('TERSEDIA', 'PENGGUNAAN', 'TERPAKAI'), defaultValue: 'TERSEDIA' },
}, {
  tableName: 'kolam',
  underscored: true,
  timestamps: true,
});

module.exports = Kolam;
