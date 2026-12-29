const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Booking = sequelize.define('Booking', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kode: { type: DataTypes.STRING(10), unique: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  kolamId: { type: DataTypes.INTEGER, allowNull: false },
  tanggal: { type: DataTypes.DATEONLY, allowNull: false },
  // Sesi yang dipakai (kolam sistem SESI). NULL untuk kolam KILOAN / data lama.
  sesiId: { type: DataTypes.INTEGER },
  jamMulai: { type: DataTypes.TIME },
  jamSelesai: { type: DataTypes.TIME },
  // Snapshot total sewa: tarif kolam x durasi, dihitung server saat booking dibuat.
  totalHarga: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  status: {
    type: DataTypes.ENUM('PENDING', 'DISETUJUI', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN'),
    defaultValue: 'PENDING',
  },
}, {
  tableName: 'bookings',
  underscored: true,
  timestamps: true,
});

module.exports = Booking;
