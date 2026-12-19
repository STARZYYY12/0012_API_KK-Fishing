// Runner migration: menjalankan semua file *.sql di folder ini secara urutan (nama file = tanggal).
// Pakai: node migrations/run-migrations.js
// DB dibaca dari .env (DB_HOST/PORT/USER/PASSWORD/NAME).
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

const DIR = __dirname;
const files = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort();

(async () => {
  const c = new Client({
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT || "5432"),
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "kk_fishing",
  });
  await c.connect();
  for (const f of files) {
    const sql = fs.readFileSync(path.join(DIR, f), "utf8");
    console.log("Menjalankan", f);
    await c.query(sql);
    console.log("  OK");
  }
  await c.end();
  console.log("Selesai: semua migration diterapkan.");
})().catch((e) => {
  console.error("GAGAL:", e.message);
  process.exit(1);
});
