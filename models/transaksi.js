const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Transaksi (Fase 2): pembayaran untuk SATU pesanan ATAU SATU booking.
// Aturan yang ditegakkan di database (lihat migrations/20261228_fase2b_transaksi.sql):
//   - chk_transaksi_target: tepat salah satu pesanan_id / booking_id terisi
//   - ux_transaksi_pesanan / ux_transaksi_booking: cegah pembayaran ganda
//   - total_bayar dihitung server, dibayar_pada diisi saat status LUNAS
const Transaksi = sequelize.define('Transaksi', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  // Diisi otomatis oleh API setelah insert: TRX001, TRX002, dst.
  kode: { type: DataTypes.STRING(10), unique: true },
  pesananId: { type: DataTypes.INTEGER },
  bookingId: { type: DataTypes.INTEGER },
  metodeBayar: {
    type: DataTypes.ENUM('TUNAI', 'TRANSFER'),
    // RBAC v3: NULL = "bayar nanti" (BELUM_LUNAS). LUNAS wajib punya metode (CHECK di DB).
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('BELUM_LUNAS', 'LUNAS'),
    allowNull: false,
    defaultValue: 'BELUM_LUNAS',
  },
  totalBayar: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  // Berat timbangan (kg) — wajib > 0 untuk transaksi booking kolam KILOAN, NULL untuk SESI/pesanan.
  // totalBayar KILOAN = beratKg x kolam.harga (per kg), dihitung server.
  beratKg: { type: DataTypes.DECIMAL(10, 2) },
  // Path relatif file bukti di penyimpanan lokal (opsional, hanya TRANSFER).
  buktiBayar: { type: DataTypes.STRING(255) },
  // Diisi saat status menjadi LUNAS; dasar perhitungan laporan pendapatan.
  dibayarPada: { type: DataTypes.DATE },
  // Diisi server: id KASIR yang mencatat transaksi ini (RBAC versi 3).
  dicatatOleh: { type: DataTypes.INTEGER, allowNull: false },
}, {
  tableName: 'transaksi',
  underscored: true,
  timestamps: true,
});

module.exports = Transaksi;
