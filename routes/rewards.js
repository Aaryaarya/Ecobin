const express = require('express');
const router = express.Router();
const db = require('../config/database');

// Get user's reward points and transactions
router.get('/points', async (req, res) => {
    try {
        const userId = req.auth.userId;

        // Get user points
        const [user] = await db.execute(
            'SELECT points FROM users WHERE id = ?',
            [userId]
        );

        // Get recent transactions
        const [transactions] = await db.execute(
            'SELECT * FROM rewards WHERE user_id = ? ORDER BY created_at DESC LIMIT 10',
            [userId]
        );

        res.json({
            success: true,
            points: user[0].points,
            transactions
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching reward points'
        });
    }
});

// Get leaderboard
router.get('/leaderboard', async (req, res) => {
    try {
        const [leaders] = await db.execute(`
            SELECT u.id, u.email, u.points,
                   (SELECT COUNT(*) FROM waste_reports wr WHERE wr.user_id = u.id) as reports_count,
                   (SELECT COUNT(*) FROM waste_collections wc WHERE wc.collector_id = u.id AND wc.status = 'verified') as collections_count
            FROM users u
            WHERE u.role = 'user'
            ORDER BY u.points DESC
            LIMIT 10
        `);

        res.json({
            success: true,
            leaders
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching leaderboard'
        });
    }
});

// Redeem points
router.post('/redeem', async (req, res) => {
    try {
        const userId = req.auth.userId;
        const { points } = req.body;

        if (!points || points <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid points amount'
            });
        }

        await db.execute('START TRANSACTION');

        // Check if user has enough points
        const [user] = await db.execute(
            'SELECT points FROM users WHERE id = ? FOR UPDATE',
            [userId]
        );

        if (user[0].points < points) {
            await db.execute('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'Insufficient points'
            });
        }

        // Deduct points
        await db.execute(
            'UPDATE users SET points = points - ? WHERE id = ?',
            [points, userId]
        );

        // Record redemption
        await db.execute(
            'INSERT INTO rewards (user_id, points, type, description) VALUES (?, ?, "redeemed", "Points redeemed for rewards")',
            [userId, points]
        );

        await db.execute('COMMIT');

        res.json({
            success: true,
            message: 'Points redeemed successfully',
            remainingPoints: user[0].points - points
        });
    } catch (error) {
        await db.execute('ROLLBACK');
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error redeeming points'
        });
    }
});

module.exports = router; 