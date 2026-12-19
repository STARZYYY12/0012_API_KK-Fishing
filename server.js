require('dotenv').config();

const app = require('./app');
const sequelize = require('./config/database');
const authRoutes = require('./routes/auth');

const PORT = process.env.PORT || 3000;

app.use('/api/auth', authRoutes);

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
