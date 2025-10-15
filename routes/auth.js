const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const db = require('../config/database');
const jwt = require('jsonwebtoken');

// Login route
router.post('/login', async (req, res) => {
    const { email, password } = req.body;

    try {
        // Check if user exists
        const [users] = await db.execute(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );

        if (users.length === 0) {
            // If user doesn't exist, create a new account
            const hashedPassword = await bcrypt.hash(password, 10);
            
            const [result] = await db.execute(
                'INSERT INTO users (email, password, role, points) VALUES (?, ?, ?, ?)',
                [email, hashedPassword, 'user', 0]
            );

            const token = jwt.sign(
                { userId: result.insertId, email, role: 'user' },
                process.env.JWT_SECRET,
                { expiresIn: '24h' }
            );

            return res.json({
                success: true,
                message: 'Account created and logged in successfully',
                token,
                user: {
                    id: result.insertId,
                    email,
                    role: 'user',
                    points: 0
                }
            });
        }

        // If user exists, verify password
        const user = users[0];
        const isValidPassword = await bcrypt.compare(password, user.password);

        if (!isValidPassword) {
            return res.status(401).json({
                success: false,
                message: 'Invalid password'
            });
        }

        // Generate JWT token
        const token = jwt.sign(
            { userId: user.id, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            success: true,
            message: 'Logged in successfully',
            token,
            user: {
                id: user.id,
                email: user.email,
                role: user.role,
                points: user.points
            }
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'An error occurred during login'
        });
    }
});

// Get current user
router.get('/me', async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Not authenticated'
            });
        }

        res.json({
            success: true,
            user: req.user
        });
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({
            success: false,
            message: 'An error occurred while fetching user data'
        });
    }
});

// Handle Clerk webhook for user creation/updates
router.post('/webhook', express.json(), async (req, res) => {
    try {
        const { type, data } = req.body;
        
        switch (type) {
            case 'user.created':
                await db.execute(
                    'INSERT INTO users (id, email, role) VALUES (?, ?, "user")',
                    [data.id, data.email_addresses[0].email_address]
                );
                break;

            case 'user.updated':
                await db.execute(
                    'UPDATE users SET email = ? WHERE id = ?',
                    [data.email_addresses[0].email_address, data.id]
                );
                break;

            case 'user.deleted':
                await db.execute('DELETE FROM users WHERE id = ?', [data.id]);
                break;
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Webhook error:', error);
        res.status(500).json({ success: false });
    }
});

// Get current user data
router.get('/user', async (req, res) => {
    try {
        const [user] = await db.execute(
            'SELECT id, email, role, points FROM users WHERE id = ?',
            [req.auth.userId]
        );

        if (user.length > 0) {
            res.json({
                success: true,
                user: user[0]
            });
        } else {
            res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching user data'
        });
    }
});

module.exports = router; 