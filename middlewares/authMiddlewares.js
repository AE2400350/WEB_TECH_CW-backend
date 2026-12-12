const jwt = require('jsonwebtoken');
const sessionCookieName = require('../utils/sessionCookieName');

function verifyToken(req, res, next) {
    res.set('Cache-Control', 'no-store');
    const cookieName = sessionCookieName(req);
    const token = cookieName && req.cookies[cookieName];
    if (!token) return res.status(401).json({ message: 'Please sign in first.' });

    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        return res.status(401).json({ message: 'Your session expired. Please sign in again.' });
    }

    next();
}

function verifyAdmin(req, res, next) {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only library staff can do that.' });
    }
    next();
}

module.exports = { verifyToken, verifyAdmin };
