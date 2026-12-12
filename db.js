const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

const db = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    dateStrings: true
});

// Fixed slots are identified by room, date, and starting hour.
// Controllers clear the unique keys when a booking or loan releases a resource.
const tables = [
    `CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(100) NOT NULL,
        password VARCHAR(255) NOT NULL,
        role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
        CONSTRAINT one_username UNIQUE (username),
        account_slot TINYINT NOT NULL DEFAULT 1,
        CONSTRAINT valid_account_slot CHECK (account_slot = 1 OR (role = 'user' AND account_slot = 2)),
        CONSTRAINT unique_role_slot UNIQUE (role, account_slot)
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
        occupied_hour INT NULL,
        counted_day DATE NULL,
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
        held_book INT NULL,
        CONSTRAINT one_active_loan UNIQUE (held_book),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (book_id) REFERENCES books(id)
    ) ENGINE=InnoDB`
];

async function initializeDatabase() {
    for (const table of tables) {
        await db.query(table);
    }

    // Preserve accounts made with the earlier email-based login.
    const [legacyEmail] = await db.query(`
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'email' AND IS_NULLABLE = 'NO'
    `);
    const [indexes] = await db.query('SHOW INDEX FROM users');
    if (!indexes.some(index => index.Key_name === 'unique_role_slot')) {
        const [accounts] = await db.query('SELECT id, role FROM users');
        const students = accounts.filter(account => account.role === 'user').sort((a, b) => a.id - b.id);
        if (students.length > 2 || accounts.length - students.length > 1) {
            throw new Error('Review existing accounts before upgrading. The limit is two students and one staff account.');
        }

        const [columns] = await db.query("SHOW COLUMNS FROM users LIKE 'account_slot'");
        if (!columns.length) {
            await db.query('ALTER TABLE users ADD COLUMN account_slot TINYINT NOT NULL DEFAULT 1');
        }
        if (students.length === 2) {
            await db.execute('UPDATE users SET account_slot = 2 WHERE id = ?', [students[1].id]);
        }

        const updates = [
            "ADD CONSTRAINT valid_account_slot CHECK (account_slot = 1 OR (role = 'user' AND account_slot = 2))",
            'ADD CONSTRAINT unique_role_slot UNIQUE (role, account_slot)'
        ];
        if (legacyEmail.length) updates.push('MODIFY email VARCHAR(255) NULL');
        if (!indexes.some(index => index.Key_name === 'one_username')) {
            updates.push('ADD CONSTRAINT one_username UNIQUE (username)');
        }
        if (indexes.some(index => index.Key_name === 'one_account_per_role')) {
            updates.push('DROP INDEX one_account_per_role');
        }

        try {
            await db.query('ALTER TABLE users ' + updates.join(', '));
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Existing accounts need distinct usernames. Back up and review the users table before restarting.');
            }
            throw error;
        }
    }

    // MySQL preserves the stored values when changing stored generated columns to plain columns.
    const [bookingColumns] = await db.query('SHOW COLUMNS FROM bookings');
    if (bookingColumns.some(column => ['occupied_hour', 'counted_day'].includes(column.Field) &&
        column.Extra.includes('GENERATED'))) {
        await db.query('ALTER TABLE bookings MODIFY occupied_hour INT NULL, MODIFY counted_day DATE NULL');
    }

    const [loanColumns] = await db.query('SHOW COLUMNS FROM loans');
    if (loanColumns.some(column => column.Field === 'held_book' && column.Extra.includes('GENERATED'))) {
        await db.query('ALTER TABLE loans MODIFY held_book INT NULL');
    }

    await db.query('INSERT IGNORE INTO rooms (name, capacity) VALUES (?, ?), (?, ?)',
        ['Room A', 4, 'Room B', 6]);
    const catalog = [
        ['Eloquent JavaScript', 'Finance World', 'Mia Lee'],
        ['Database System Concepts', 'Ethics of Cybersecurity', 'Alex Kim'],
        ['Computer Networking: A Top-Down Approach', 'Psychology World', 'Sam Cole']
    ];
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        for (const [oldTitle, title, author] of catalog) {
            // Keep the book ID so current reservations and loans still point to the copy.
            await connection.execute('UPDATE books SET title = ?, author = ? WHERE title = ?',
                [title, author, oldTitle]);
            await connection.execute('INSERT IGNORE INTO books (title, author) VALUES (?, ?)',
                [title, author]);
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = { db, initializeDatabase };
