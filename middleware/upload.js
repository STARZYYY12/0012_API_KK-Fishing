const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

// Penyimpanan lokal (folder uploads/ ada di .gitignore, tidak masuk repo).
const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const UPLOAD_DIR = path.join(UPLOAD_ROOT, 'transaksi');
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EKSTENSI = { 'image/jpeg': '.jpg', 'image/png': '.png' };

// Factory uploader: satu aturan untuk semua jenis gambar (bukti bayar, foto produk).
// - hanya JPEG/PNG
// - maksimal 2 MB
// - nama file diacak (prefix-timestamp-random) supaya tidak bisa ditebak/ditimpa
function buatUploader({ subfolder, prefix, field, label }) {
  const tujuan = path.join(UPLOAD_ROOT, subfolder);
  fs.mkdirSync(tujuan, { recursive: true });

  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, tujuan),
    filename: (req, file, cb) => {
      const unik = crypto.randomBytes(6).toString('hex');
      cb(null, `${prefix}-${Date.now()}-${unik}${EKSTENSI[file.mimetype] || ''}`);
    },
  });

  const handler = multer({
    storage,
    limits: { fileSize: 2 * 1024 * 1024, files: 1 }, // maks 2 MB
    fileFilter: (req, file, cb) => {
      if (!EKSTENSI[file.mimetype]) return cb(new Error('TIPE_TIDAK_DIIZINKAN'));
      return cb(null, true);
    },
  }).single(field);

  // Bungkus multer supaya error menjadi 400 JSON (bukan 500).
  return function middleware(req, res, next) {
    handler(req, res, (err) => {
      if (!err) return next();
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: `Ukuran ${label} maksimal 2 MB` });
      }
      if (err.message === 'TIPE_TIDAK_DIIZINKAN') {
        return res.status(400).json({ success: false, message: `${label} harus JPEG atau PNG` });
      }
      return res.status(400).json({ success: false, message: err.message });
    });
  };
}

// Bukti bayar transaksi (uploads/transaksi/) dan foto produk (uploads/produk/).
const uploadBukti = buatUploader({ subfolder: 'transaksi', prefix: 'bukti', field: 'bukti', label: 'Bukti bayar' });
const uploadFotoProduk = buatUploader({ subfolder: 'produk', prefix: 'produk', field: 'foto', label: 'Foto produk' });

// Hapus file yang sudah terlanjur ditulis (mis. request ditolak setelah upload / file diganti).
// Catatan: URL publik berbentuk '/uploads/...' — di Windows itu dianggap path absolut,
// jadi garis miring di depan harus dibuang dulu sebelum digabung ke folder proyek.
function hapusFileBukti(filePath) {
  if (!filePath) return;
  const bersih = String(filePath).replace(/^\/+/, '');
  const absolute = path.isAbsolute(bersih) ? bersih : path.join(__dirname, '..', bersih);
  fs.unlink(absolute, () => {});
}

// URL relatif yang bisa dipakai klien (Android) untuk menampilkan file.
const urlPublik = (subfolder, namaFile) => path.posix.join('/uploads', subfolder, namaFile);

module.exports = { uploadBukti, uploadFotoProduk, hapusFileBukti, urlPublik, UPLOAD_ROOT, UPLOAD_DIR };
