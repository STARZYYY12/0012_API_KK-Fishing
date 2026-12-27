const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

// Penyimpanan lokal untuk bukti bayar (uploads/ di-gitignore, tidak masuk repo).
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'transaksi');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EKSTENSI = { 'image/jpeg': '.jpg', 'image/png': '.png' };

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const unik = crypto.randomBytes(6).toString('hex');
    cb(null, `bukti-${Date.now()}-${unik}${EKSTENSI[file.mimetype] || ''}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 }, // maksimal 2 MB
  fileFilter: (req, file, cb) => {
    if (!EKSTENSI[file.mimetype]) return cb(new Error('TIPE_TIDAK_DIIZINKAN'));
    return cb(null, true);
  },
}).single('bukti');

// Bungkus multer supaya error-nya balik sebagai 400 JSON, bukan 500.
function uploadBukti(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'Ukuran bukti maksimal 2 MB' });
    }
    if (err.message === 'TIPE_TIDAK_DIIZINKAN') {
      return res.status(400).json({ success: false, message: 'Bukti bayar harus JPEG atau PNG' });
    }
    return res.status(400).json({ success: false, message: err.message });
  });
}

// Hapus file yang sudah terlanjur ditulis (mis. request ditolak setelah upload).
function hapusFileBukti(filePath) {
  if (!filePath) return;
  const absolute = path.isAbsolute(filePath) ? filePath : path.join(__dirname, '..', filePath);
  fs.unlink(absolute, () => {});
}

module.exports = { uploadBukti, hapusFileBukti, UPLOAD_DIR };
