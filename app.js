const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const kolamRoutes = require("./routes/kolam");
const profileRoutes = require("./routes/profile");
const bookingRoutes = require("./routes/booking");
const kategoriRoutes = require("./routes/kategori");
const produkRoutes = require("./routes/produk");
const keranjangRoutes = require("./routes/keranjang");
const pesananRoutes = require("./routes/pesanan");
const transaksiRoutes = require("./routes/transaksi");
const userRoutes = require("./routes/users");
const laporanRoutes = require("./routes/laporan");
const customersRoutes = require("./routes/customers");
const path = require("path");

const app = express();

// Middleware global
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "KK Fishing API berjalan",
    timestamp: new Date().toISOString(),
  });
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/kolam", kolamRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/kategori", kategoriRoutes);
app.use("/api/produk", produkRoutes);
app.use("/api/keranjang", keranjangRoutes);
app.use("/api/pesanan", pesananRoutes);
app.use("/api/transaksi", transaksiRoutes);
app.use("/api/users", userRoutes);
app.use("/api/customers", customersRoutes);
app.use("/api", laporanRoutes); // /api/dashboard, /api/laporan/*

// File upload lokal (foto produk, bukti bayar) dilayani sebagai URL statis
// supaya Android bisa menampilkan gambar langsung. Nama file diacak.
app.use("/uploads", express.static(path.join(__dirname, "uploads"), { index: false, maxAge: "1h" }));

// Handler untuk route yang tidak ditemukan
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} tidak ditemukan`,
  });
});

// Handler error global
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  // SEC-5: detail internal hanya ke log server, klien selalu menerima pesan generik.
  console.error('[global]', err);
  const pesan = status >= 500 ? "Terjadi kesalahan pada server" : (err.message || "Permintaan tidak valid");
  res.status(status).json({ success: false, message: pesan });
});

module.exports = app;
