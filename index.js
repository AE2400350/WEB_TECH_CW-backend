const express = require('express');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const path = require('node:path');
const authRouter = require('./routes/authRoutes');
const libraryRouter = require('./routes/libraryRoutes');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());

// Write requests come from the same-origin frontend and always send JSON.
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (['POST', 'PUT'].includes(req.method) && !req.is('application/json')) {
        return res.status(415).json({ message: 'Send the request as JSON.' });
    }
    next();
});

app.use('/api/auth/login', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { message: 'Too many attempts. Try again in 15 minutes.' }
}));
app.use('/api/auth', authRouter);
app.use('/api', libraryRouter);
app.use('/api', (req, res) => res.status(404).json({ message: 'Route not found.' }));

const frontendDir = process.env.FRONTEND_DIR || path.join(__dirname, '../WEB_TECH_CW-frontend');
app.use(express.static(frontendDir));
app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 400 || error.status === 413) {
        return res.status(error.status).json({ message: 'Invalid or oversized JSON request.' });
    }
    if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
            message: 'That slot or book is already taken, or you already have a booking for that day.'
        });
    }
    console.error('Request failed:', error.code || error.message);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

module.exports = { app };
