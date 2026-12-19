const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ProdukKantin = sequelize.define('ProdukKantin', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kode: { type: DataTypes.STRING(10), unique: true },
  nama: { type: DataTypes.STRING(150), allowNull: false },
  kategoriId: { type: DataTypes.INTEGER, allowNull: false },
  harga: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  stok: { type: DataTypes.INTEGER, defaultValue: 0 },
  fotoUrl: { type: DataTypes.STRING(255) },
  isAktif: { type: DataTypes.BOOLEAN, defaultValue: true },
}, {
  tableName: 'produk_kantin',
  underscored: true,
  timestamps: true,
});

module.exports = ProdukKantin;
