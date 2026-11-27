const express = require("express");
const cors = require("cors");

const app = express();

// Middleware global
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check: untuk memastikan server berjalan
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "KK Fishing API berjalan",
    timestamp: new Date().toISOString(),
  });
});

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
  console.error(err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Terjadi kesalahan pada server",
  });
});

module.exports = app;