const express = require('express');
const cookieParser = require('cookie-parser');
const { verifyToken, verifyAdmin } = require('../middlewares/authMiddlewares');
const library = require('../controllers/libraryController');
const readJson = require('../utils/readJson');

const router = express.Router();
const readCookies = cookieParser();

router.get('/me', readCookies, verifyToken, library.getUser);
router.get('/rooms', readCookies, verifyToken, library.getRooms);
router.get('/bookings', readCookies, verifyToken, library.getBookings);
router.post('/bookings', readCookies, verifyToken, readJson, library.addBooking);
router.put('/bookings/:id/cancel', readCookies, verifyToken, readJson, library.cancelBooking);
router.put('/bookings/:id/check-in', readCookies, verifyToken, verifyAdmin, readJson, library.checkIn);
router.put('/bookings/:id/no-show', readCookies, verifyToken, verifyAdmin, readJson, library.markNoShow);
router.get('/books', readCookies, verifyToken, library.getBooks);
router.get('/loans', readCookies, verifyToken, library.getLoans);
router.post('/loans', readCookies, verifyToken, readJson, library.reserveBook);
router.put('/loans/:id/pickup', readCookies, verifyToken, verifyAdmin, readJson, library.pickUpBook);
router.put('/loans/:id/return', readCookies, verifyToken, verifyAdmin, readJson, library.returnBook);

module.exports = router;
