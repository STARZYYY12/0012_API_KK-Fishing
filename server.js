require('dotenv').config();

const app = require('./app');
const sequelize = require('./config/database');

const PORT = process.env.PORT || 3000;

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
