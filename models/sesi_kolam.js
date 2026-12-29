const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Jadwal sesi mancing yang ditentukan ADMIN untuk satu kolam.
// Sesi berlaku setiap hari (bukan per tanggal); booking menunjuk sesi ini.
const SesiKolam = sequelize.define('SesiKolam', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kolamId: { type: DataTypes.INTEGER, allowNull: false },
  nama: { type: DataTypes.STRING(50), allowNull: false },
  jamMulai: { type: DataTypes.TIME, allowNull: false },
  jamSelesai: { type: DataTypes.TIME, allowNull: false },
  isAktif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  // Kuota peserta sesi; NULL berarti memakai kolam.kapasitas.
  kuota: { type: DataTypes.INTEGER },
}, {
  tableName: 'sesi_kolam',
  underscored: true,
  timestamps: true,
});

module.exports = SesiKolam;
