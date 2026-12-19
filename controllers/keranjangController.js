const KeranjangBelanja = require('../models/keranjang_belanja');
const ProdukKantin = require('../models/produk_kantin');

exports.getAll = async (req, res) => {
  try {
    const data = await KeranjangBelanja.findAll({
      include: [{ model: ProdukKantin }]
    });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.addItem = async (req, res) => {
  try {
    const { userId, produkKantinId, jumlah } = req.body;
    const produk = await ProdukKantin.findByPk(produkKantinId);
    if (!produk) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });

    let item = await KeranjangBelanja.findOne({ where: { userId, produkKantinId } });
    if (item) {
      item.jumlah = item.jumlah + (jumlah || 1);
      await item.save();
    } else {
      item = await KeranjangBelanja.create({ userId, produkKantinId, jumlah: jumlah || 1 });
    }
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateItem = async (req, res) => {
  try {
    const item = await KeranjangBelanja.findByPk(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: 'Item keranjang tidak ditemukan' });
    await item.update({ jumlah: req.body.jumlah });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.removeItem = async (req, res) => {
  try {
    const item = await KeranjangBelanja.findByPk(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: 'Item keranjang tidak ditemukan' });
    await item.destroy();
    res.json({ success: true, message: 'Item keranjang dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
