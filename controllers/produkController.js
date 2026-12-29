const ProdukKantin = require('../models/produk_kantin');
const Kategori = require('../models/kategori');
const DetailPesanan = require('../models/detail_pesanan');
const KeranjangBelanja = require('../models/keranjang_belanja');
const { Op } = require('sequelize');
const { hapusFileBukti, urlPublik } = require('../middleware/upload');

const FIELD = ['kode', 'nama', 'kategoriId', 'harga', 'stok', 'isAktif'];
const ambilField = (body) =>
  FIELD.reduce((acc, f) => {
    if (body[f] !== undefined) acc[f] = body[f];
    return acc;
  }, {});

exports.getAll = async (req, res) => {
  try {
    // Filter menu (REQ-MENU-3 & REQ-MENU-6): ?search= nama, ?kategoriId=, ?aktif=true|false
    const where = {};
    const kata = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (kata) where.nama = { [Op.iLike]: '%' + kata + '%' };
    if (req.query.kategoriId !== undefined && req.query.kategoriId !== '') {
      const kategoriId = Number(req.query.kategoriId);
      if (!Number.isInteger(kategoriId)) {
        return res.status(400).json({ success: false, message: 'kategoriId harus bilangan bulat' });
      }
      where.kategoriId = kategoriId;
    }
    if (req.query.aktif !== undefined) {
      if (!['true', 'false'].includes(req.query.aktif)) {
        return res.status(400).json({ success: false, message: 'aktif harus true atau false' });
      }
      where.isAktif = req.query.aktif === 'true';
    }
    const data = await ProdukKantin.findAll({ where, order: [['id', 'ASC']] });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/produkController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/produkController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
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
    if (payload.stok !== undefined && Number(payload.stok) < 0) {
      return res.status(400).json({ success: false, message: 'stok tidak boleh negatif' });
    }
    const kategori = await Kategori.findByPk(payload.kategoriId);
    if (!kategori) {
      return res.status(400).json({ success: false, message: 'kategoriId tidak ditemukan' });
    }
    const data = await ProdukKantin.create(payload);
    res.status(201).json({ success: true, data });
  } catch (err) {
    console.error('[controllers/produkController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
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
    if (payload.stok !== undefined && Number(payload.stok) < 0) {
      return res.status(400).json({ success: false, message: 'stok tidak boleh negatif' });
    }
    if (payload.kategoriId !== undefined) {
      const kategori = await Kategori.findByPk(payload.kategoriId);
      if (!kategori) return res.status(400).json({ success: false, message: 'kategoriId tidak ditemukan' });
    }
    await data.update(payload);
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/produkController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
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
    return console.error('[controllers/produkController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    // REQ-MENU-5: produk yang pernah dipesan TIDAK dihapus, cukup dinonaktifkan
    // supaya riwayat detail_pesanan tetap utuh.
    const pernahDipesan = await DetailPesanan.count({ where: { produkKantinId: data.id } });
    if (pernahDipesan > 0) {
      await data.update({ isAktif: false });
      return res.json({
        success: true,
        message: 'Produk punya riwayat pesanan: dinonaktifkan (tidak dihapus)',
        data,
      });
    }
    if (data.fotoUrl) hapusFileBukti(data.fotoUrl);
    // Bersihkan keranjang yang menunjuk produk ini, lalu hapus produknya.
    await KeranjangBelanja.destroy({ where: { produkKantinId: data.id } });
    await data.destroy();
    res.json({ success: true, message: 'Produk dihapus' });
  } catch (err) {
    console.error('[controllers/produkController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
