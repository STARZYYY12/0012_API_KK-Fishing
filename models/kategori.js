const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Kategori = sequelize.define('Kategori', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  kode: { type: DataTypes.STRING(10), unique: true },
  nama: { type: DataTypes.STRING(100), allowNull: false },
}, {
  tableName: 'kategori',
  underscored: true,
  timestamps: true,
});

module.exports = Kategori;
