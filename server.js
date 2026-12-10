require('dotenv').config();

const { app } = require('./index');
const { db, initializeDatabase } = require('./db');

async function startServer() {
    if (!process.env.DB_NAME || !process.env.DB_USER || !process.env.JWT_SECRET ||
        process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET.startsWith('replace_with_')) {
        throw new Error('Set DB_NAME, DB_USER and a random JWT_SECRET (32+ characters) in backend/.env.');
    }

    await initializeDatabase();
    const host = process.env.HOST || '127.0.0.1';
    const port = Number(process.env.PORT || 5000);
    app.listen(port, host, () => console.log(`Library running at http://${host}:${port}`));
}

startServer().catch(async (error) => {
    console.error('Startup failed:', error.message);
    process.exitCode = 1;
    await db.end();
});
