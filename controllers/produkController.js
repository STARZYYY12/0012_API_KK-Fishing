const ProdukKantin = require('../models/produk_kantin');
const { hapusFileBukti, urlPublik } = require('../middleware/upload');

const FIELD = ['kode', 'nama', 'kategoriId', 'harga', 'stok', 'isAktif'];
const ambilField = (body) =>
  FIELD.reduce((acc, f) => {
    if (body[f] !== undefined) acc[f] = body[f];
    return acc;
  }, {});

exports.getAll = async (req, res) => {
  try {
    const data = await ProdukKantin.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const payload = ambilField(req.body);
    if (!payload.nama || payload.kategoriId === undefined || payload.harga === undefined) {
      return res.status(400).json({ success: false, message: 'nama, kategoriId, dan harga wajib diisi' });
    }
    if (Number(payload.harga) < 0) {
      return res.status(400).json({ success: false, message: 'harga tidak boleh negatif' });
    }
    const data = await ProdukKantin.create(payload);
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    const payload = ambilField(req.body);
    if (payload.harga !== undefined && Number(payload.harga) < 0) {
      return res.status(400).json({ success: false, message: 'harga tidak boleh negatif' });
    }
    await data.update(payload);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/produk/:id/foto (multipart, field "foto") — ADMIN, JPEG/PNG maks 2 MB.
// File disimpan di uploads/produk/, path publik ('/uploads/produk/...') masuk produk.foto_url.
exports.uploadFoto = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'File foto wajib diunggah (field "foto")' });

    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) {
      hapusFileBukti(req.file.path);
      return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    }

    // Hapus foto lama supaya tidak meninggalkan file yatim.
    if (data.fotoUrl) hapusFileBukti(data.fotoUrl);

    const url = urlPublik('produk', req.file.filename);
    await data.update({ fotoUrl: url });
    return res.status(201).json({ success: true, data });
  } catch (err) {
    if (req.file) hapusFileBukti(req.file.path);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    if (data.fotoUrl) hapusFileBukti(data.fotoUrl);
    await data.destroy();
    res.json({ success: true, message: 'Produk dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
