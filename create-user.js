const { createInterface } = require('node:readline');
const bcrypt = require('bcrypt');
const { db } = require('./db');
const { validatePassword } = require('./utils/validators');

async function createUser() {
    const [nameArg = '', role = 'user'] = process.argv.slice(2);
    const name = nameArg.trim();

    if (name.length < 2 || name.length > 100) {
        throw new Error('Enter a username between 2 and 100 characters.');
    }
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
    const [accounts] = await db.execute('SELECT account_slot FROM users WHERE role = ?', [role]);
    const slots = role === 'user' ? [1, 2] : [1];
    const slot = slots.find(number => !accounts.some(account => account.account_slot === number));
    if (!slot) throw new Error(role === 'user' ? 'Both student accounts already exist.' : 'The staff account already exists.');

    await db.execute('INSERT INTO users (username, password, role, account_slot) VALUES (?, ?, ?, ?)',
        [name, hash, role, slot]);
    process.stdout.write(`Account created for ${name}. Sign in with the password you entered.\n`);
}

createUser().catch(error => {
    const message = error.code === 'ER_DUP_ENTRY' ? 'That username is taken or the account slot was just filled.' : error.message;
    process.stderr.write(message + '\n');
    process.exitCode = 1;
}).finally(() => db.end());
