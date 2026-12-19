const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const DetailPesanan = sequelize.define('DetailPesanan', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  pesananId: { type: DataTypes.INTEGER, allowNull: false },
  produkKantinId: { type: DataTypes.INTEGER, allowNull: false },
  jumlah: { type: DataTypes.INTEGER, allowNull: false },
  hargaSatuan: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
}, {
  tableName: 'detail_pesanan',
  underscored: true,
  timestamps: true,
});

module.exports = DetailPesanan;
