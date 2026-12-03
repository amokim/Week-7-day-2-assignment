import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
dotenv.config();
import { authenticateToken, tokenBlacklist } from './middleware/auth.js';


const app = express();
app.use(express.json());

const users = []; // In-memory user storage
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
const refreshTokens = new Map(); // userId -> Set of refresh tokens

if (!JWT_SECRET || !JWT_REFRESH_SECRET) {
    console.error('JWT_SECRET and JWT_REFRESH_SECRET must be set in .env');
    process.exit(1);
}

function generateToken(user) {
    return jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
    );
}

// Generate Access Token function
function generateAccessToken(user) {
    return jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '15m' }
    );
}

// Refresh token function
function generateRefreshToken(user) {
    return jwt.sign(
        { userId: user.id },
        JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
    );
}

// function to generate both access and refresh tokens
function generateTokens(user) {
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    if (!refreshTokens.has(user.id)) refreshTokens.set(user.id, new Set());
    refreshTokens.get(user.id).add(refreshToken);

    return { accessToken,refreshToken };
}

// Return user data without the password hash
function toPublicUser(user) {
    const { password, ...publicUser } = user;
    return publicUser;
}

// sample user for test-token endpoint
const sampleUser = {
    id: 1,
    email: 'sampleuser@mail.com',
    role: 'user'
};

// sleep variable to simulate delay
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Test-token endpoint
app.get('/api/test-token', async (req, res) => {

    // Test 1: Valid Token
    console.log('--- Test 1: Valid Token ---');
    const token = generateToken(sampleUser);
    console.log('Token:', token);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('Decoded:', decoded);

    // Test 2: Expired Token
    console.log('\n--- Test 2: Expired Token ---');
    const shortToken = jwt.sign(
        { userId: sampleUser.id, email: sampleUser.email, role: sampleUser.role },
        process.env.JWT_SECRET,
        { expiresIn: '1s' }
    );
    await sleep(2000); // wait until token has expired
    try {
        jwt.verify(shortToken, process.env.JWT_SECRET);
    } catch (err) {
        console.log(`Error: ${err.name} - ${err.message}`);
    }

    // Test 3: Tampered Token
    console.log('\n--- Test 3: Tampered Token ---');
    const validToken = generateToken(sampleUser);
    const [header, payload, signature] = validToken.split('.');
    
    // modify one character in middle of the signature
    const i = 10;
    const newChar = signature[i] === 'A' ? 'B' : 'A';
    const tamperedSignature = signature.slice(0, i) + newChar + signature.slice(i + 1);
    const tamperedToken = `${header}.${payload}.${tamperedSignature}`;
    
    try {
        jwt.verify(tamperedToken, process.env.JWT_SECRET);
    } catch (err) {
        console.log(`Error: ${err.name} - ${err.message}`);
    }
    res.json({ message: 'Token tests complete. See server console for output.' });
});


// POST /api/auth/register endpoint
app.post('/api/auth/register', async (req, res) => {
    try {
        const { email, password, name } = req.body;

        if (!email || !password || !name) {
            return res.status(400).json({
                error: 'Email, password, and name are required.'
            });
        }

        const normalizedEmail = email.toLowerCase().trim();

        if (users.find(u => u.email === normalizedEmail)) {
            return res.status(400).json({
                error: 'User with this email already exists.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = {
            id: users.length + 1,
            email: normalizedEmail,
            name,
            password: hashedPassword,
        };
        users.push(newUser);

        const { accessToken, refreshToken } = generateTokens(newUser);

        res.status(201).json({
            message: 'User registered successfully.',
            token: accessToken, refreshToken,
            user: toPublicUser(newUser),
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error during registration.' });
    }
});

// POST /api/auth/login endpoint
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required.' });
        }

        const user = users.find(u => u.email === email.toLowerCase().trim());

        // Returns same message for both invalid email and password to avoid revealing which one is incorrect
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({
                error: 'Invalid email or password.'
            });
        }

        const { accessToken, refreshToken } = generateTokens(user);

        res.json({
            message: 'Login successful.',
            token: accessToken, refreshToken,
            user: toPublicUser(user),
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error during login.' });
    }
});

// POST /api/auth/refresh endpoint
app.post('/api/auth/refresh', (req, res) => {
    const { refreshToken } = req.body;

    if (!refreshToken) {
        return res.status(400).json({
            error: 'Refresh token is required.'
        });
    }

    if (tokenBlacklist.has(refreshToken)) {
        return res.status(401).json({
            error: 'Token has been revoked.'
        });
    }

    try {
        const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET);

        if (!refreshTokens.get(decoded.userId)?.has(refreshToken)) {
            return res.status(401).json({ error: 'Token has been revoked.' });
        }

        const user = users.find(u => u.id === decoded.userId);
        if (!user) {
            return res.status(404).json({ error: 'User no longer exists.' });
        }
        res.json({ accessToken: generateAccessToken(user) });
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Refresh token has expired. Please log in again.' });
        }
        return res.status(401).json({ error: 'Invalid refresh token.' });
    }
});

// POST /api/auth/logout endpoint
app.post('/api/auth/logout', authenticateToken, (req, res) => {
    
    tokenBlacklist.add(req.token); // revoke the access token used for this request
    refreshTokens.delete(req.user.userId); // revoke all refresh tokens for this user

    res.json({ message: 'Logged out successfully.' });
});

// GET api/profile endpoint (protected route)
app.get('/api/profile', authenticateToken, (req, res) => {
    const user = users.find(u => u.id === req.user.userId);

    if (!user) {
        return res.status(404).json({ error: 'User not found.' });
    }

    res.json({ user: toPublicUser(user) });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, (err) => {
    if (err) {
        console.error('Failed to start server:', err.message);
        process.exit(1);
    }
    console.log(`Server is running on port http://localhost:${PORT}`);
});