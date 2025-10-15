const express = require('express');
const router = express.Router();
const isAdmin = require('../middleware/isAdmin');
const db = require('../config/database');

// Admin dashboard - Review reports
router.get('/reports', isAdmin, (req, res) => {
    res.render('admin/reports');
});

// Admin dashboard - Configuration
router.get('/config', isAdmin, (req, res) => {
    res.render('admin/config');
});

// Admin dashboard - Statistics
router.get('/stats', isAdmin, async (req, res) => {
    try {
        const [stats] = await db.execute(`
            SELECT 
                (SELECT COUNT(*) FROM waste_reports WHERE status = 'pending') as pending_reports,
                (SELECT COUNT(*) FROM waste_reports WHERE status = 'verified') as verified_reports,
                (SELECT COUNT(*) FROM waste_reports WHERE status = 'collected') as collected_reports,
                (SELECT COUNT(*) FROM users WHERE role = 'user') as total_users,
                (SELECT SUM(points) FROM rewards WHERE type = 'earned') as total_points_awarded
        `);
        
        res.json({
            success: true,
            stats: stats[0]
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching admin statistics'
        });
    }
});

// Get all users
router.get('/users', isAdmin, async (req, res) => {
    try {
        const [users] = await db.execute(
            'SELECT id, email, role, points FROM users ORDER BY created_at DESC'
        );
        res.json({ success: true, users });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching users'
        });
    }
});

// Update user role
router.post('/users/role', isAdmin, async (req, res) => {
    try {
        const { userId, role } = req.body;
        
        // Prevent removing the last admin
        if (role === 'user') {
            const [admins] = await db.execute(
                'SELECT COUNT(*) as count FROM users WHERE role = "admin"'
            );
            if (admins[0].count <= 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Cannot remove the last admin'
                });
            }
        }

        await db.execute(
            'UPDATE users SET role = ? WHERE id = ?',
            [role, userId]
        );

        res.json({
            success: true,
            message: 'User role updated successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error updating user role'
        });
    }
});

// Reset user points
router.post('/users/points/reset', isAdmin, async (req, res) => {
    try {
        const { userId } = req.body;

        await db.execute('START TRANSACTION');

        // Reset points
        await db.execute(
            'UPDATE users SET points = 0 WHERE id = ?',
            [userId]
        );

        // Clear reward history
        await db.execute(
            'DELETE FROM rewards WHERE user_id = ?',
            [userId]
        );

        await db.execute('COMMIT');

        res.json({
            success: true,
            message: 'User points reset successfully'
        });
    } catch (error) {
        await db.execute('ROLLBACK');
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error resetting user points'
        });
    }
});

// Get reward configuration
router.get('/config/rewards', isAdmin, async (req, res) => {
    try {
        const [config] = await db.execute('SELECT * FROM reward_config LIMIT 1');
        res.json({
            success: true,
            config: config[0] || { reportPoints: 10, collectionPoints: 50 }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching reward configuration'
        });
    }
});

// Update report points
router.post('/config/rewards/report', isAdmin, async (req, res) => {
    try {
        const { points } = req.body;
        await db.execute(
            'UPDATE reward_config SET report_points = ?',
            [points]
        );
        res.json({
            success: true,
            message: 'Report points updated successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error updating report points'
        });
    }
});

// Update collection points
router.post('/config/rewards/collection', isAdmin, async (req, res) => {
    try {
        const { points } = req.body;
        await db.execute(
            'UPDATE reward_config SET collection_points = ?',
            [points]
        );
        res.json({
            success: true,
            message: 'Collection points updated successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error updating collection points'
        });
    }
});

module.exports = router; 