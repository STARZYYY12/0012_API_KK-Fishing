const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const KeranjangBelanja = sequelize.define('KeranjangBelanja', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  produkKantinId: { type: DataTypes.INTEGER, allowNull: false },
  jumlah: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
}, {
  tableName: 'keranjang_belanja',
  underscored: true,
  timestamps: true,
});

module.exports = KeranjangBelanja;
