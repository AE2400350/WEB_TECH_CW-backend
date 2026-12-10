const express = require('express');
const { verifyToken, verifyAdmin } = require('../middlewares/authMiddlewares');
const library = require('../controllers/libraryController');

const router = express.Router();
router.use(['/me', '/rooms', '/bookings', '/books', '/loans'], verifyToken);
router.get('/me', library.getUser);
router.get('/rooms', library.getRooms);
router.get('/bookings', library.getBookings);
router.post('/bookings', library.addBooking);
router.put('/bookings/:id/cancel', library.cancelBooking);
router.put('/bookings/:id/check-in', verifyAdmin, library.checkIn);
router.put('/bookings/:id/no-show', verifyAdmin, library.markNoShow);
router.get('/books', library.getBooks);
router.get('/loans', library.getLoans);
router.post('/loans', library.reserveBook);
router.put('/loans/:id/pickup', verifyAdmin, library.pickUpBook);
router.put('/loans/:id/return', verifyAdmin, library.returnBook);

module.exports = router;
