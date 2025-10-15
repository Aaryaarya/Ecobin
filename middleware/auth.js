const { Clerk } = require('@clerk/clerk-sdk-node');
const db = require('../config/database');

const clerk = Clerk({ apiKey: process.env.CLERK_API_KEY });

const getUserData = async (req, res, next) => {
    try {
        if (req.auth) {
            const [user] = await db.execute(
                'SELECT * FROM users WHERE id = ?',
                [req.auth.userId]
            );

            if (user[0]) {
                req.user = user[0];
            }
        }
        next();
    } catch (error) {
        console.error('Error fetching user data:', error);
        next();
    }
};

module.exports = {
    getUserData
}; 