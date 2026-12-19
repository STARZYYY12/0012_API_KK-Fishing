const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const HasilPancing = sequelize.define('HasilPancing', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kode: { type: DataTypes.STRING(10), unique: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  kolamId: { type: DataTypes.INTEGER, allowNull: false },
  jumlahIkan: { type: DataTypes.INTEGER, allowNull: false },
  bobotTotal: { type: DataTypes.DECIMAL(10, 2) },
  tanggal: { type: DataTypes.DATEONLY, allowNull: false },
  catatan: { type: DataTypes.STRING(255) },
}, {
  tableName: 'hasil_pancing',
  underscored: true,
  timestamps: true,
});

module.exports = HasilPancing;
