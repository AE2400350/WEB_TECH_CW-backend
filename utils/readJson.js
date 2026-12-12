const express = require('express');
const parseJson = express.json({ limit: '16kb' });

function readJson(req, res, next) {
    if (!req.is('application/json')) {
        return res.status(415).json({ message: 'Send the request as JSON.' });
    }

    parseJson(req, res, error => {
        if (error) {
            const status = error.status === 413 ? 413 : 400;
            return res.status(status).json({ message: 'Invalid or oversized JSON request.' });
        }
        next();
    });
}

module.exports = readJson;
