const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Pesanan = sequelize.define('Pesanan', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kode: { type: DataTypes.STRING(10), unique: true },
  bookingId: { type: DataTypes.INTEGER, allowNull: false },
  kolamId: { type: DataTypes.INTEGER, allowNull: false },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  // Lapak tempat pengantaran (1..kapasitas kolam booking). Wajib diisi saat membuat pesanan.
  nomorLapak: { type: DataTypes.INTEGER, allowNull: false },
  status: {
    type: DataTypes.ENUM('PENDING', 'DITERIMA', 'DIPROSES', 'SIAP_DIANTAR', 'SELESAI', 'DIBATALKAN'),
    defaultValue: 'PENDING',
  },
  totalHarga: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
}, {
  tableName: 'pesanan',
  underscored: true,
  timestamps: true,
});

module.exports = Pesanan;
