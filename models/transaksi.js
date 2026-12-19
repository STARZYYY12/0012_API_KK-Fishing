const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Transaksi = sequelize.define('Transaksi', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kode: { type: DataTypes.STRING(10), unique: true },
  pesananId: { type: DataTypes.INTEGER, allowNull: false },
  metodeBayar: { type: DataTypes.ENUM('CASH', 'QRIS', 'E_WALLET') },
  status: { type: DataTypes.ENUM('LUNAS', 'BELUM_LUNAS'), defaultValue: 'LUNAS' },
  totalBayar: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  tanggalBayar: { type: DataTypes.DATEONLY },
}, {
  tableName: 'transaksi',
  underscored: true,
  timestamps: true,
});

module.exports = Transaksi;
