const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { ClerkExpressRequireAuth } = require('@clerk/clerk-sdk-node');
const db = require('./config/database');
const { getUserData } = require('./middleware/auth');

const app = express();

// SSL configuration
const sslOptions = {
    key: fs.readFileSync(path.join(__dirname, 'ssl', 'private.key')),
    cert: fs.readFileSync(path.join(__dirname, 'ssl', 'certificate.crt'))
};

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(getUserData);

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Routes
const authRoutes = require('./routes/auth');
const wasteRoutes = require('./routes/waste');
const rewardsRoutes = require('./routes/rewards');
const adminRoutes = require('./routes/admin');
const collectionRoutes = require('./routes/collection');

// Public routes
app.use('/api/auth', authRoutes);

// Add login route
app.get('/login', (req, res) => {
    res.render('login', {
        path: '/login',
        user: null
    });
});

// Add logout route
app.get('/logout', (req, res) => {
    res.redirect('/');
});

// Protected routes
app.use('/api/waste', ClerkExpressRequireAuth(), wasteRoutes);
app.use('/api/rewards', ClerkExpressRequireAuth(), rewardsRoutes);
app.use('/api/waste/collection', ClerkExpressRequireAuth(), collectionRoutes);
app.use('/api/admin', ClerkExpressRequireAuth(), adminRoutes);

// Page routes
app.get('/', (req, res) => {
    res.render('home', { 
        path: '/',
        user: req.user || null
    });
});

app.get('/report', (req, res) => {
    res.render('report', { 
        path: '/report',
        user: req.user || null
    });
});

app.get('/collect', (req, res) => {
    res.render('collect', { 
        path: '/collect',
        user: req.user || null
    });
});

app.get('/rewards', (req, res) => {
    res.render('rewards', { 
        path: '/rewards',
        user: req.user || null
    });
});

app.get('/leaderboard', (req, res) => {
    res.render('leaderboard', { 
        path: '/leaderboard',
        user: req.user || null
    });
});

// Admin dashboard
app.get('/admin', ClerkExpressRequireAuth(), async (req, res) => {
    try {
        const [user] = await db.execute(
            'SELECT role FROM users WHERE id = ?',
            [req.auth.userId]
        );

        if (user[0].role === 'admin') {
            res.render('admin');
        } else {
            res.status(403).send('Access denied');
        }
    } catch (error) {
        console.error(error);
        res.status(500).send('Server error');
    }
});

// Create HTTPS server
const server = https.createServer(sslOptions, app);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on https://localhost:${PORT}`);
}); 