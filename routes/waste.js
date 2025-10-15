const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { GoogleGenerativeAI } = require('@google/generative-ai');
const db = require('../config/database');
const isAdmin = require('../middleware/isAdmin');

// Configure multer for image upload
const storage = multer.diskStorage({
    destination: './public/uploads/',
    filename: function(req, file, cb) {
        cb(null, 'waste-' + Date.now() + path.extname(file.originalname));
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

// Render report page
router.get('/report', (req, res) => {
    res.render('report');
});

// Handle waste report submission
router.post('/report', upload.single('image'), async (req, res) => {
    try {
        const { location } = req.body;
        const userId = req.auth.userId;
        const imageUrl = `/uploads/${req.file.filename}`;

        // Use Gemini AI to verify waste in image
        const model = genAI.getGenerativeModel({ model: "gemini-pro-vision" });
        
        const imagePath = path.join(__dirname, '../public', imageUrl);
        const imageBytes = await fs.readFile(imagePath);

        const result = await model.generateContent([
            "Analyze this image and tell me if it shows dumped waste. If yes, identify the type of waste (e.g., plastic, paper, metal, mixed) and estimate the quantity in kg. Format the response as JSON with fields: isWaste (boolean), wasteType (string), estimatedQuantity (number), confidence (number between 0 and 1)",
            {
                inlineData: {
                    data: imageBytes.toString('base64'),
                    mimeType: "image/jpeg"
                }
            }
        ]);

        const analysis = JSON.parse(result.response.text());

        if (analysis.isWaste) {
            // Insert into database
            const [report] = await db.execute(
                'INSERT INTO waste_reports (user_id, location, image_url, waste_type, estimated_amount) VALUES (?, ?, ?, ?, ?)',
                [userId, location, imageUrl, analysis.wasteType, `${analysis.estimatedQuantity} kg`]
            );

            res.json({
                success: true,
                reportId: report.insertId,
                analysis
            });
        } else {
            res.status(400).json({
                success: false,
                message: 'No waste detected in the image'
            });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error processing waste report'
        });
    }
});

// Admin: Get pending reports
router.get('/pending', isAdmin, async (req, res) => {
    try {
        const [reports] = await db.execute(
            'SELECT wr.*, u.email FROM waste_reports wr JOIN users u ON wr.user_id = u.id WHERE wr.status = "pending" ORDER BY wr.created_at DESC'
        );
        res.json({ success: true, reports });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error fetching pending reports'
        });
    }
});

// Admin: Verify waste report
router.post('/verify/:reportId', isAdmin, async (req, res) => {
    try {
        const { reportId } = req.params;
        const { approved } = req.body;

        if (approved) {
            // Update report status and award points
            await db.execute('START TRANSACTION');

            // Update report status
            await db.execute(
                'UPDATE waste_reports SET status = "verified" WHERE id = ?',
                [reportId]
            );

            // Get user ID from report
            const [report] = await db.execute(
                'SELECT user_id FROM waste_reports WHERE id = ?',
                [reportId]
            );

            if (report.length > 0) {
                // Award points to user
                await db.execute(
                    'UPDATE users SET points = points + 10 WHERE id = ?',
                    [report[0].user_id]
                );

                // Record reward transaction
                await db.execute(
                    'INSERT INTO rewards (user_id, points, type, description) VALUES (?, 10, "earned", "Points earned for reporting waste")',
                    [report[0].user_id]
                );
            }

            await db.execute('COMMIT');

            res.json({
                success: true,
                message: 'Report verified and points awarded'
            });
        } else {
            // Delete report if not approved
            await db.execute('DELETE FROM waste_reports WHERE id = ?', [reportId]);
            res.json({
                success: true,
                message: 'Report rejected and deleted'
            });
        }
    } catch (error) {
        await db.execute('ROLLBACK');
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Error verifying report'
        });
    }
});

module.exports = router; 