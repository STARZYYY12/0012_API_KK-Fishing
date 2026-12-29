const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/user');
const RefreshToken = require('../models/refreshToken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-ubah-later';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
const REFRESH_SECRET = process.env.REFRESH_SECRET || 'dev-refresh-secret-ubah-later';
const REFRESH_EXPIRES_IN_DAYS = parseInt(process.env.REFRESH_EXPIRES_IN_DAYS || '7', 10);

const generateAccessToken = (user) =>
  jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

const generateRefreshToken = (userId) => {
  // jti unik: dua login pada detik yang sama tidak menghasilkan token identik
  // (kolom refresh_tokens.token unik, tanpa jti akan kena unique violation -> 500).
  const token = jwt.sign({ id: userId, jti: crypto.randomUUID() }, REFRESH_SECRET, { expiresIn: '7d' });
  return token;
};

const saveRefreshToken = async (token, userId) => {
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000);
  await RefreshToken.create({ token, userId, expiresAt });
};

exports.register = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, password } = req.body;
    // Normalisasi juga di controller (jaring pengaman bila validator berubah).
    const email = String(req.body.email || '').trim().toLowerCase();
    const exists = await User.findOne({ where: { email } });
    if (exists) {
      return res.status(409).json({ success: false, message: 'Email sudah terdaftar' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const user = await User.create({
      kode: `USR${Date.now().toString().slice(-6)}`,
      name,
      email,
      password_hash,
      role: 'CUSTOMER',
    });

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user.id);
    await saveRefreshToken(refreshToken, user.id);

    res.status(201).json({
      success: true,
      message: 'Registrasi berhasil',
      data: {
        user: { id: user.id, kode: user.kode, name: user.name, email: user.email, role: user.role },
        accessToken,
        refreshToken,
      },
    });
  } catch (err) {
    console.error('[controllers/authController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { password } = req.body;
    // Email dicari dalam bentuk ternormalisasi (trim + lowercase).
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Email atau password salah' });
    }
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Akun tidak aktif' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Email atau password salah' });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user.id);
    await saveRefreshToken(refreshToken, user.id);

    res.json({
      success: true,
      data: {
        user: { id: user.id, kode: user.kode, name: user.name, email: user.email, role: user.role },
        accessToken,
        refreshToken,
      },
    });
  } catch (err) {
    console.error('[controllers/authController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/auth/logout — cabut refresh token milik pengguna yang login (REQ-AUTH-7).
// Tanpa refreshToken di body: semua token milik pengguna tersebut dicabut.
exports.logout = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    const where = { userId: req.user.id };
    if (refreshToken) where.token = refreshToken;
    const dicabut = await RefreshToken.destroy({ where });
    if (refreshToken && dicabut === 0) {
      // Token sudah tidak ada / bukan milik pengguna: tetap sukses agar logout idempoten.
      return res.json({ success: true, message: 'Logout berhasil', data: { dicabut: 0 } });
    }
    res.json({ success: true, message: 'Logout berhasil', data: { dicabut } });
  } catch (err) {
    console.error('[controllers/authController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ success: false, message: 'Refresh token wajib diisi' });
    }

    const stored = await RefreshToken.findOne({ where: { token: refreshToken } });
    if (!stored) {
      return res.status(401).json({ success: false, message: 'Refresh token tidak valid' });
    }

    const payload = jwt.verify(refreshToken, REFRESH_SECRET);
    const user = await User.findByPk(payload.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User tidak ditemukan' });
    }
    // Akun nonaktif tidak boleh memperpanjang sesi: token dibuang supaya tidak dipakai lagi.
    if (!user.is_active) {
      await stored.destroy();
      return res.status(403).json({ success: false, message: 'Akun tidak aktif' });
    }

    await stored.destroy();
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user.id);
    await saveRefreshToken(newRefreshToken, user.id);

    res.json({
      success: true,
      data: {
        user: { id: user.id, kode: user.kode, name: user.name, email: user.email, role: user.role },
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      },
    });
  } catch (err) {
    res.status(401).json({ success: false, message: 'Refresh token tidak valid' });
  }
};
