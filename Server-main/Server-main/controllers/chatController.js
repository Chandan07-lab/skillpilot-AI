const axios = require('axios');

exports.generateChatResponse = async (req, res) => {
    try {
        const { contents, generationConfig } = req.body;
        const apiKey = process.env.GEMINI_API_KEY;

        if (!apiKey) {
            console.error('GEMINI_API_KEY environment variable is not defined.');
            return res.status(500).json({ error: 'Server configuration error' });
        }

        const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

        const response = await axios.post(GEMINI_URL, {
            contents,
            generationConfig
        }, {
            headers: { 'Content-Type': 'application/json' }
        });

        res.status(200).json(response.data);
    } catch (error) {
        console.error('Error proxying to Gemini API:', error?.response?.data || error.message);
        res.status(500).json({ 
            error: 'Failed to generate chat response', 
            details: error?.response?.data || error.message 
        });
    }
};
