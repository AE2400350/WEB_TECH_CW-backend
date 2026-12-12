const bcrypt = require('bcrypt');
const { db } = require('../db');
const signToken = require('../utils/signToken');
const sessionCookieName = require('../utils/sessionCookieName');

const cookieOptions = {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/'
};

function signIn(res, user, cookieName) {
    res.cookie(cookieName, signToken(user.id, user.role), { ...cookieOptions, maxAge: 3600000 });
    return res.json({ user });
}

async function loginUser(req, res) {
    res.set('Cache-Control', 'no-store');
    const cookieName = sessionCookieName(req);
    if (!cookieName) return res.status(400).json({ message: 'Refresh the sign-in page and try again.' });

    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !username.trim() || username.trim().length > 100 || typeof password !== 'string' || Buffer.byteLength(password) > 72) {
        return res.status(400).json({ message: 'Enter your username and password.' });
    }
    try {
        const [[user]] = await db.execute(
            'SELECT id, username, password, role FROM users WHERE username = ?', [username.trim()]
        );
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: 'Invalid username or password.' });
        }
        return signIn(res, { id: user.id, username: user.username, role: user.role }, cookieName);
    } catch {
        return res.status(500).json({ message: 'Unable to sign in. Try again.' });
    }
}

function logoutUser(req, res) {
    res.set('Cache-Control', 'no-store');
    const cookieName = sessionCookieName(req);
    if (cookieName) res.clearCookie(cookieName, cookieOptions);
    return res.json({ message: 'Signed out.' });
}

module.exports = { loginUser, logoutUser };
