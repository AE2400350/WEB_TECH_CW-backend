const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { loginUser, logoutUser } = require('../controllers/authController');
const readJson = require('../utils/readJson');

const authRouter = express.Router();
const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { message: 'Too many attempts. Try again in 15 minutes.' }
});

authRouter.post('/login', loginLimit, readJson, loginUser);
authRouter.post('/logout', readJson, logoutUser);

module.exports = authRouter;
