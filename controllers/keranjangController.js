const KeranjangBelanja = require('../models/keranjang_belanja');
const ProdukKantin = require('../models/produk_kantin');

// Keranjang selalu milik pengguna yang login (identitas dari token, bukan body) — REQ-RBAC-4.
// Customer hanya bisa melihat/mengubah item miliknya sendiri (SRS 4.3, SEC-3).

exports.getAll = async (req, res) => {
  try {
    const data = await KeranjangBelanja.findAll({
      where: { userId: req.user.id },
      order: [['id', 'ASC']],
    });
    // Sertakan data produk supaya klien tidak perlu request tambahan per item.
    const produkIds = [...new Set(data.map((d) => d.produkKantinId))];
    const produk = produkIds.length
      ? await ProdukKantin.findAll({ where: { id: produkIds } })
      : [];
    const petaProduk = new Map(produk.map((p) => [p.id, p.toJSON()]));
    const hasil = data.map((item) => {
      const json = item.toJSON();
      json.produk = petaProduk.get(item.produkKantinId) || null;
      return json;
    });
    res.json({ success: true, data: hasil });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.addItem = async (req, res) => {
  try {
    const { produkKantinId, jumlah } = req.body;
    const userId = req.user.id;

    const produk = await ProdukKantin.findByPk(produkKantinId);
    if (!produk) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    if (produk.isAktif === false) {
      return res.status(400).json({ success: false, message: `Produk ${produk.nama} sedang tidak tersedia` });
    }

    const tambah = jumlah === undefined ? 1 : Number(jumlah);
    if (!Number.isInteger(tambah) || tambah < 1) {
      return res.status(400).json({ success: false, message: 'jumlah harus bilangan bulat minimal 1' });
    }

    let item = await KeranjangBelanja.findOne({ where: { userId, produkKantinId } });
    const jumlahBaru = (item ? item.jumlah : 0) + tambah;
    if (jumlahBaru > produk.stok) {
      return res.status(400).json({ success: false, message: `Stok ${produk.nama} hanya ${produk.stok}` });
    }

    if (item) {
      item.jumlah = jumlahBaru;
      await item.save();
    } else {
      item = await KeranjangBelanja.create({ userId, produkKantinId, jumlah: tambah });
    }
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.updateItem = async (req, res) => {
  try {
    const item = await KeranjangBelanja.findByPk(req.params.id);
    // Item milik orang lain diperlakukan sebagai tidak ditemukan (tidak membocorkan data).
    if (!item || item.userId !== req.user.id) {
      return res.status(404).json({ success: false, message: 'Item keranjang tidak ditemukan' });
    }
    const jumlah = Number(req.body.jumlah);
    if (!Number.isInteger(jumlah) || jumlah < 1) {
      return res.status(400).json({ success: false, message: 'jumlah harus bilangan bulat minimal 1' });
    }
    const produk = await ProdukKantin.findByPk(item.produkKantinId);
    if (produk && jumlah > produk.stok) {
      return res.status(400).json({ success: false, message: `Stok ${produk.nama} hanya ${produk.stok}` });
    }
    await item.update({ jumlah });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.removeItem = async (req, res) => {
  try {
    const item = await KeranjangBelanja.findByPk(req.params.id);
    if (!item || item.userId !== req.user.id) {
      return res.status(404).json({ success: false, message: 'Item keranjang tidak ditemukan' });
    }
    await item.destroy();
    res.json({ success: true, message: 'Item keranjang dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
