const express = require('express');
const path = require('node:path');
const authRouter = require('./routes/authRoutes');
const libraryRouter = require('./routes/libraryRoutes');

const app = express();
app.disable('x-powered-by');

app.use('/api/auth', authRouter);
app.use('/api', libraryRouter);
app.all('/api/{*route}', (req, res) => res.status(404).json({ message: 'Route not found.' }));

const frontendDir = process.env.FRONTEND_DIR || path.join(__dirname, '../WEB_TECH_CW-frontend');
app.get('/{*page}', express.static(frontendDir));

module.exports = { app };
