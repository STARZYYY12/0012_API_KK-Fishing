require('dotenv').config();

const app = require('./app');
const sequelize = require('./config/database');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const kolamRoutes = require('./routes/kolam');
const profileRoutes = require('./routes/profile');
const bookingRoutes = require('./routes/booking');
const kategoriRoutes = require('./routes/kategori');
const produkRoutes = require('./routes/produk');
const keranjangRoutes = require('./routes/keranjang');
const pesananRoutes = require('./routes/pesanan');
const transaksiRoutes = require('./routes/transaksi');
const hasilPancingRoutes = require('./routes/hasil_pancing');

const PORT = process.env.PORT || 3000;

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/kolam', kolamRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/kategori', kategoriRoutes);
app.use('/api/produk', produkRoutes);
app.use('/api/keranjang', keranjangRoutes);
app.use('/api/pesanan', pesananRoutes);
app.use('/api/transaksi', transaksiRoutes);
app.use('/api/hasil-pancing', hasilPancingRoutes);

sequelize
  .sync({ alter: false })
  .then(() => {
    app.listen(PORT, () => {
      console.log(`KK Fishing API berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('DB sync error:', err.message);
    process.exit(1);
  });
