const bcrypt = require('bcrypt');
const { db } = require('../db');
const signToken = require('../utils/signToken');

const cookieOptions = {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/'
};

function signIn(res, user) {
    res.cookie('jwt', signToken(user.id, user.role), { ...cookieOptions, maxAge: 3600000 });
    return res.json({ user });
}

async function loginUser(req, res) {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || Buffer.byteLength(password) > 72) {
        return res.status(400).json({ message: 'Enter your email and password.' });
    }
    const [[user]] = await db.execute(
        'SELECT id, username, password, role FROM users WHERE email = ?', [email.trim().toLowerCase()]
    );
    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ message: 'Invalid email or password.' });
    }
    return signIn(res, { id: user.id, username: user.username, role: user.role });
}

function logoutUser(req, res) {
    res.clearCookie('jwt', cookieOptions);
    return res.json({ message: 'Signed out.' });
}

module.exports = { loginUser, logoutUser };
