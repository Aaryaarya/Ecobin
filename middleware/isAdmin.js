const db = require('../config/database');

async function isAdmin(req, res, next) {
    try {
        const [rows] = await db.execute(
            'SELECT role FROM users WHERE id = ?',
            [req.auth.userId]
        );

        if (rows.length > 0 && rows[0].role === 'admin') {
            next();
        } else {
            res.status(403).json({
                success: false,
                message: 'Access denied. Admin privileges required.'
            });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error checking admin status'
        });
    }
}

module.exports = isAdmin; 