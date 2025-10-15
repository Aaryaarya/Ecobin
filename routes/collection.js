const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { GoogleGenerativeAI } = require('@google/generative-ai');
const db = require('../config/database');

// Configure multer for image upload
const storage = multer.diskStorage({
    destination: './public/uploads/',
    filename: function(req, file, cb) {
        cb(null, 'collection-' + Date.now() + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 10000000 }, // 10MB limit
    fileFilter: function(req, file, cb) {
        checkFileType(file, cb);
    }
});

// Check file type
function checkFileType(file, cb) {
    const filetypes = /jpeg|jpg|png|gif/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);

    if (mimetype && extname) {
        return cb(null, true);
    } else {
        cb('Error: Images Only!');
    }
}

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Get collection tasks
router.get('/tasks', async (req, res) => {
    try {
        const [tasks] = await db.execute(`
            SELECT wr.*, wc.status as collection_status, wc.collector_id
            FROM waste_reports wr
            LEFT JOIN waste_collections wc ON wr.id = wc.report_id
            WHERE wr.status = 'verified' OR (wc.status = 'pending' AND wc.collector_id = ?)
            ORDER BY wr.created_at DESC
        `, [req.auth.userId]);

        res.json({
            success: true,
            tasks: tasks.map(task => ({
                ...task,
                status: task.collection_status === 'pending' ? 'in_progress' : task.status
            }))
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching collection tasks'
        });
    }
});

// Start collection
router.post('/start/:reportId', async (req, res) => {
    try {
        const { reportId } = req.params;
        const userId = req.auth.userId;

        // Check if already being collected
        const [existing] = await db.execute(
            'SELECT * FROM waste_collections WHERE report_id = ?',
            [reportId]
        );

        if (existing.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'This waste is already being collected'
            });
        }

        // Start collection
        await db.execute(
            'INSERT INTO waste_collections (report_id, collector_id, status) VALUES (?, ?, "pending")',
            [reportId, userId]
        );

        res.json({
            success: true,
            message: 'Collection started successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error starting collection'
        });
    }
});

// Verify collection
router.post('/verify/:reportId', upload.single('proof'), async (req, res) => {
    try {
        const { reportId } = req.params;
        const userId = req.auth.userId;
        const proofImageUrl = `/uploads/${req.file.filename}`;

        // Verify with Gemini AI
        const model = genAI.getGenerativeModel({ model: "gemini-pro-vision" });
        
        const imagePath = path.join(__dirname, '../public', proofImageUrl);
        const imageBytes = await fs.readFile(imagePath);

        const result = await model.generateContent([
            "Compare this image with the reported waste image and verify if the area has been cleaned. Respond with JSON format: { cleaned: boolean, confidence: number }",
            {
                inlineData: {
                    data: imageBytes.toString('base64'),
                    mimeType: "image/jpeg"
                }
            }
        ]);

        const analysis = JSON.parse(result.response.text());

        if (analysis.cleaned) {
            await db.execute('START TRANSACTION');

            // Update collection status
            await db.execute(
                'UPDATE waste_collections SET status = "verified", proof_image_url = ? WHERE report_id = ? AND collector_id = ?',
                [proofImageUrl, reportId, userId]
            );

            // Update report status
            await db.execute(
                'UPDATE waste_reports SET status = "collected" WHERE id = ?',
                [reportId]
            );

            // Get reward points configuration
            const [config] = await db.execute('SELECT collection_points FROM reward_config LIMIT 1');
            const points = config[0]?.collection_points || 50;

            // Award points to collector
            await db.execute(
                'UPDATE users SET points = points + ? WHERE id = ?',
                [points, userId]
            );

            // Record reward transaction
            await db.execute(
                'INSERT INTO rewards (user_id, points, type, description) VALUES (?, ?, "earned", "Points earned for collecting waste")',
                [userId, points]
            );

            await db.execute('COMMIT');

            res.json({
                success: true,
                message: 'Collection verified successfully',
                points
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'Could not verify waste collection. Please ensure the area is properly cleaned.'
            });
        }
    } catch (error) {
        await db.execute('ROLLBACK');
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error verifying collection'
        });
    }
});

module.exports = router; 