const mysql = require('mysql2/promise');
require('dotenv').config();

const db = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    dateStrings: true
});

// Fixed slots are identified by room, date, and starting hour.
// The generated columns are NULL when the corresponding restriction no longer applies.
const tables = [
    `CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role ENUM('admin', 'user') NOT NULL DEFAULT 'user'
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS rooms (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        capacity INT NOT NULL CHECK (capacity > 0)
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        room_id INT NOT NULL,
        booking_date DATE NOT NULL,
        slot_hour INT NOT NULL CHECK (slot_hour BETWEEN 9 AND 16),
        group_size INT NOT NULL CHECK (group_size > 0),
        check_in_deadline INT NOT NULL,
        status ENUM('confirmed', 'checked_in', 'cancelled', 'no_show') NOT NULL DEFAULT 'confirmed',
        occupied_hour INT GENERATED ALWAYS AS
            (CASE WHEN status IN ('confirmed', 'checked_in') THEN slot_hour END) STORED,
        counted_day DATE GENERATED ALWAYS AS
            (CASE WHEN status <> 'cancelled' THEN booking_date END) STORED,
        CONSTRAINT one_room_per_slot UNIQUE (room_id, booking_date, occupied_hour),
        CONSTRAINT one_booking_per_student_per_day UNIQUE (user_id, counted_day),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (room_id) REFERENCES rooms(id)
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS books (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(150) NOT NULL UNIQUE,
        author VARCHAR(150) NOT NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS loans (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        book_id INT NOT NULL,
        due_date DATE,
        status ENUM('reserved', 'picked_up', 'returned') NOT NULL DEFAULT 'reserved',
        held_book INT GENERATED ALWAYS AS
            (CASE WHEN status IN ('reserved', 'picked_up') THEN book_id END) STORED,
        CONSTRAINT one_active_loan UNIQUE (held_book),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (book_id) REFERENCES books(id)
    ) ENGINE=InnoDB`
];

async function initializeDatabase() {
    for (const table of tables) {
        await db.query(table);
    }

    await db.query('INSERT IGNORE INTO rooms (name, capacity) VALUES (?, ?), (?, ?), (?, ?)',
        ['Room A', 4, 'Room B', 6, 'Room C', 8]);
    await db.query('INSERT IGNORE INTO books (title, author) VALUES (?, ?), (?, ?), (?, ?)', [
        'Eloquent JavaScript', 'Marijn Haverbeke',
        'Database System Concepts', 'Silberschatz, Korth and Sudarshan',
        'Computer Networking: A Top-Down Approach', 'Kurose and Ross'
    ]);
}

module.exports = { db, initializeDatabase };
