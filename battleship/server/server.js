// --- Imports ---
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');

// --- Configuration ---
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'your-very-secret-dkey';
const SALT_ROUNDS = 10;

// --- Middleware ---
app.use(cors());
app.use(express.json());

// ✅ Serve frontend (IMPORTANT FIX)
app.use(express.static(path.join(__dirname, '../dist')));

// ✅ Root route FIX (this removes "Cannot GET /")
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../dist/index.html'));
});

// --- Database Connection ---
const dbPool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '',  
    database: 'battleship_db',
    port: 3307 ,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: true
});

const PlayersocketMap = new Map();

/*
===========================
API ROUTES
===========================
*/

// Register
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;

    try {
        const hash = await bcrypt.hash(password, SALT_ROUNDS);
        await dbPool.query('CALL sp_RegisterPlayer(?, ?)', [username, hash]);
        res.status(201).json({ message: 'Registered' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const [rows] = await dbPool.query(
            'SELECT PlayerID, PasswordHash FROM Players WHERE Username=?',
            [username]
        );

        if (!rows.length) return res.status(401).json({ msg: 'Invalid' });

        const match = await bcrypt.compare(password, rows[0].PasswordHash);
        if (!match) return res.status(401).json({ msg: 'Invalid' });

        const token = jwt.sign(
            { PlayerID: rows[0].PlayerID, Username: username },
            JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.json({ token, PlayerID: rows[0].PlayerID });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Leaderboard
app.get('/api/leaderboard', async (req, res) => {
    try {
        const [rows] = await dbPool.query(
            'SELECT Username, TotalWins FROM V_Leaderboard'
        );
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


/*
===========================
SOCKET.IO
===========================
*/

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

// --- Start Server ---
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});