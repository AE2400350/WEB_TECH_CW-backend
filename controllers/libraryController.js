const { db } = require('../db');
const clock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
});

function libraryTime() {
    const [date, time] = clock.format(new Date()).split(' ');
    const [hour, minute] = time.split(':').map(Number);
    return { date, minutes: hour * 60 + minute };
}

function isDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function slotIsOpen(date, hour, released, now) {
    const start = hour * 60;
    return date > now.date ||
        (date === now.date && (now.minutes < start || (released && now.minutes < start + 60)));
}

async function getUser(req, res) {
    const [[user]] = await db.execute('SELECT id, username, role FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(401).json({ message: 'Please sign in again.' });
    res.json({ ...user, today: libraryTime().date });
}

async function getRooms(req, res) {
    const now = libraryTime();
    const { date } = req.query;
    if (!isDate(date)) return res.status(400).json({ message: 'Choose a valid date.' });

    const [rooms] = await db.execute('SELECT id, name, capacity FROM rooms WHERE name <> ?', ['Room C']);
    const [bookings] = await db.execute(
        "SELECT room_id, slot_hour, status FROM bookings WHERE booking_date = ? AND status <> 'cancelled'",
        [date]
    );

    for (const room of rooms) {
        room.slots = [];
        for (let hour = 9; hour < 17; hour++) {
            const sameSlot = booking => booking.room_id === room.id && booking.slot_hour === hour;
            const occupied = bookings.some(booking => sameSlot(booking) && booking.status !== 'no_show');
            const released = bookings.some(booking => sameSlot(booking) && booking.status === 'no_show');
            if (!occupied && slotIsOpen(date, hour, released, now)) {
                room.slots.push({ hour, remainingOnly: date === now.date && now.minutes >= hour * 60 });
            }
        }
    }
    res.json(rooms.sort((a, b) => a.id - b.id));
}

async function getBookings(req, res) {
    const sql = `SELECT b.id, b.booking_date, b.slot_hour, b.group_size, b.status,
        b.check_in_deadline, r.name AS room, u.username AS student
        FROM bookings b JOIN rooms r ON r.id = b.room_id JOIN users u ON u.id = b.user_id`;
    const staff = req.user.role === 'admin';
    const now = libraryTime();
    const [rows] = await db.execute(
        sql + ' WHERE ' + (staff ? 'b.booking_date = ?' : 'b.user_id = ?'),
        [staff ? req.query.date || now.date : req.user.id]
    );

    for (const booking of rows) {
        const start = booking.slot_hour * 60;
        const today = booking.booking_date === now.date;
        const confirmed = booking.status === 'confirmed';
        booking.canCancel = !staff && confirmed &&
            (booking.booking_date > now.date || (today && now.minutes < start));
        booking.canCheckIn = staff && confirmed && today &&
            now.minutes >= start && now.minutes < Math.min(start + 60, booking.check_in_deadline);
        booking.canMarkNoShow = staff && confirmed &&
            (booking.booking_date < now.date || (today && now.minutes >= booking.check_in_deadline));
    }

    res.json(rows.sort((a, b) => b.booking_date.localeCompare(a.booking_date) || a.slot_hour - b.slot_hour || b.id - a.id));
}

async function addBooking(req, res) {
    const { roomId, date, hour, groupSize } = req.body || {};
    if (!Number.isInteger(roomId) || !isDate(date) || !Number.isInteger(hour) || hour < 9 || hour > 16 ||
        !Number.isInteger(groupSize) || groupSize < 1) {
        return res.status(400).json({ message: 'Choose a room, date, time, and valid group size.' });
    }

    const [[room]] = await db.execute('SELECT capacity FROM rooms WHERE id = ? AND name <> ?', [roomId, 'Room C']);
    if (!room) return res.status(404).json({ message: 'Room not found.' });
    if (groupSize > room.capacity) return res.status(400).json({ message: 'Your group is too large for this room.' });

    const [[release]] = await db.execute(
        "SELECT id FROM bookings WHERE room_id = ? AND booking_date = ? AND slot_hour = ? AND status = 'no_show' LIMIT 1",
        [roomId, date, hour]
    );
    const now = libraryTime();
    if (!slotIsOpen(date, hour, release, now)) {
        return res.status(409).json({ message: 'This slot has already started or ended.' });
    }

    const checkInDeadline = Math.max(hour * 60, date === now.date ? now.minutes : 0) + 15;
    const [result] = await db.execute(
        'INSERT INTO bookings (user_id, room_id, booking_date, slot_hour, group_size, check_in_deadline, occupied_hour, counted_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [req.user.id, roomId, date, hour, groupSize, Math.min((hour + 1) * 60, checkInDeadline), hour, date]
    );
    res.status(201).json({ id: result.insertId, message: 'Room booked.' });
}

async function cancelBooking(req, res) {
    const [[booking]] = await db.execute(
        "SELECT booking_date, slot_hour FROM bookings WHERE id = ? AND user_id = ? AND status = 'confirmed'",
        [req.params.id, req.user.id]
    );
    const message = 'This booking cannot be cancelled.';
    if (!booking || !slotIsOpen(booking.booking_date, booking.slot_hour, false, libraryTime())) {
        return res.status(409).json({ message });
    }

    const [result] = await db.execute(
        "UPDATE bookings SET status = 'cancelled', occupied_hour = NULL, counted_day = NULL WHERE id = ? AND user_id = ? AND status = 'confirmed'",
        [req.params.id, req.user.id]
    );
    if (!result.affectedRows) return res.status(409).json({ message });
    res.json({ message: 'Booking cancelled.' });
}

async function checkIn(req, res) {
    const [[booking]] = await db.execute(
        "SELECT booking_date, slot_hour, check_in_deadline FROM bookings WHERE id = ? AND status = 'confirmed'",
        [req.params.id]
    );
    const { date, minutes } = libraryTime();
    const message = 'This booking is outside its check-in window.';
    if (!booking || booking.booking_date !== date || minutes < booking.slot_hour * 60 ||
        minutes >= booking.check_in_deadline) {
        return res.status(409).json({ message });
    }

    const [result] = await db.execute(
        "UPDATE bookings SET status = 'checked_in' WHERE id = ? AND status = 'confirmed'", [req.params.id]
    );
    if (!result.affectedRows) return res.status(409).json({ message });
    res.json({ message: 'Student checked in.' });
}

async function markNoShow(req, res) {
    const [[booking]] = await db.execute(
        "SELECT booking_date, check_in_deadline FROM bookings WHERE id = ? AND status = 'confirmed'",
        [req.params.id]
    );
    const { date, minutes } = libraryTime();
    const message = 'The check-in window has not ended or the booking has changed.';
    if (!booking || booking.booking_date > date ||
        (booking.booking_date === date && minutes < booking.check_in_deadline)) {
        return res.status(409).json({ message });
    }

    const [result] = await db.execute(
        "UPDATE bookings SET status = 'no_show', occupied_hour = NULL WHERE id = ? AND status = 'confirmed'", [req.params.id]
    );
    if (!result.affectedRows) return res.status(409).json({ message });
    res.json({ message: 'Booking marked as a no-show.' });
}

async function getBooks(req, res) {
    const [rows] = await db.execute(
        'SELECT b.id, b.title, b.author, l.id AS loan_id FROM books b LEFT JOIN loans l ON l.held_book = b.id'
    );
    res.json(rows.map(({ loan_id, ...book }) => ({ ...book, available: loan_id === null }))
        .sort((a, b) => a.title.localeCompare(b.title)));
}

async function getLoans(req, res) {
    const sql = `SELECT l.id, l.due_date, l.status, b.title, u.username AS student
        FROM loans l JOIN books b ON b.id = l.book_id JOIN users u ON u.id = l.user_id`;
    const staff = req.user.role === 'admin';
    const [rows] = await db.execute(
        sql + (staff ? '' : ' WHERE l.user_id = ?'),
        staff ? [] : [req.user.id]
    );
    res.json(rows.sort((a, b) => b.id - a.id));
}

async function reserveBook(req, res) {
    const { bookId } = req.body || {};
    if (!Number.isInteger(bookId) || bookId < 1) return res.status(400).json({ message: 'Choose a book.' });
    const [result] = await db.execute(
        'INSERT INTO loans (user_id, book_id, held_book) SELECT ?, id, id FROM books WHERE id = ?', [req.user.id, bookId]
    );
    if (!result.affectedRows) return res.status(404).json({ message: 'Book not found.' });
    res.status(201).json({ id: result.insertId, message: 'Book reserved. Pick it up at the library desk.' });
}

async function pickUpBook(req, res) {
    const { dueDate } = req.body || {};
    if (!isDate(dueDate) || dueDate < libraryTime().date) {
        return res.status(400).json({ message: 'Choose a due date from today onwards.' });
    }
    const [result] = await db.execute(
        "UPDATE loans SET status = 'picked_up', due_date = ? WHERE id = ? AND status = 'reserved'",
        [dueDate, req.params.id]
    );
    if (!result.affectedRows) return res.status(409).json({ message: 'Only reserved books can be picked up.' });
    res.json({ message: 'Pickup recorded.' });
}

async function returnBook(req, res) {
    const [result] = await db.execute(
        "UPDATE loans SET status = 'returned', held_book = NULL WHERE id = ? AND status = 'picked_up'", [req.params.id]
    );
    if (!result.affectedRows) return res.status(409).json({ message: 'Only picked-up books can be returned.' });
    res.json({ message: 'Book returned.' });
}

function libraryAction(action, conflictMessage) {
    return async function (req, res) {
        try {
            await action(req, res);
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY' && conflictMessage) {
                return res.status(409).json({ message: conflictMessage });
            }
            return res.status(500).json({ message: 'Something went wrong. Please try again.' });
        }
    };
}

module.exports = {
    getUser: libraryAction(getUser),
    getRooms: libraryAction(getRooms),
    getBookings: libraryAction(getBookings),
    addBooking: libraryAction(addBooking, 'That slot is taken.'),
    cancelBooking: libraryAction(cancelBooking),
    checkIn: libraryAction(checkIn),
    markNoShow: libraryAction(markNoShow),
    getBooks: libraryAction(getBooks),
    getLoans: libraryAction(getLoans),
    reserveBook: libraryAction(reserveBook, 'This book is already reserved or on loan.'),
    pickUpBook: libraryAction(pickUpBook),
    returnBook: libraryAction(returnBook)
};
