require('dotenv').config();

const app = require('./app');
const sequelize = require('./config/database');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');

const PORT = process.env.PORT || 3000;

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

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
