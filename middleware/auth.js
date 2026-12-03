import jwt from 'jsonwebtoken';

export const tokenBlacklist = new Set(); // In-memory blacklist for invalidated tokens

export function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];

    // Check if the Authorization header is present and starts with 'Bearer '
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    req.token = token; // Attach the token to the request object for later use

    // check token blacklist before verifying the token
    if (tokenBlacklist.has(token)) {
        return res.status(401).json({ error: 'Token has been revoked.' });
    }

    // Verify the token and decode the payload
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded; // Attach the decoded payload to the request object
        next();
    } catch (err) {
        // Check if token is expired
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token has expired. Please log in again.' });
        }
        // Captures all other errors, including invalid signature or malformed token
        return res.status(401).json({ error: 'Invalid token.' });
    }
}