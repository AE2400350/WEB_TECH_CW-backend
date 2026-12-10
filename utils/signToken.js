const jwt = require('jsonwebtoken');

module.exports = function signToken(id, role) {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '1h', algorithm: 'HS256' });
};
