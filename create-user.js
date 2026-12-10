const { createInterface } = require('node:readline');
const bcrypt = require('bcrypt');
const { db } = require('./db');
const { validateEmail, validatePassword } = require('./utils/validators');

async function createUser() {
    const [nameArg = '', emailArg = '', role = 'user'] = process.argv.slice(2);
    const name = nameArg.trim();
    const email = emailArg.trim().toLowerCase();

    if (name.length < 2 || name.length > 100) {
        throw new Error('Enter a name between 2 and 100 characters.');
    }
    if (email.length > 255 || validateEmail(email)) throw new Error('Enter a valid email address.');
    if (!['user', 'admin'].includes(role)) throw new Error('Use user for a student or admin for staff.');
    if (process.stdin.isTTY) throw new Error('Pipe a masked password prompt into this command. See README.md.');

    const input = createInterface({ input: process.stdin });
    let password = '';
    for await (const line of input) {
        password = line;
        break;
    }

    const passwordError = validatePassword(password);
    if (passwordError) throw new Error(passwordError);
    if (Buffer.byteLength(password) > 72) throw new Error('Password is too long.');

    const hash = await bcrypt.hash(password, 12);
    await db.execute('INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)',
        [name, email, hash, role]);
    console.log(`Account created for ${email}. Sign in with the password you entered.`);
}

createUser().catch(error => {
    console.error(error.code === 'ER_DUP_ENTRY' ? 'An account already uses that email.' : error.message);
    process.exitCode = 1;
}).finally(() => db.end());
