const pdf = require("pdf-parse");
const mammoth = require("mammoth");
const aiPrompt = require("../utils/aiPrompt");
const aiController = require("./aiController");
const resumeQueue = require("../queues/resumeQueue");
const { parseResumeDeterministically } = require("../utils/atsParser");

/**
 * Extracts plain text from a PDF or DOCX buffer.
 * @param {Buffer} buffer
 * @param {string} mimetype
 * @returns {Promise<string>}
 */
async function extractText(buffer, mimetype) {
    const isDocx = mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        || mimetype === 'application/msword';

    if (isDocx) {
        const result = await mammoth.extractRawText({ buffer });
        return result.value;
    }

    // Default: treat as PDF
    const data = await pdf(buffer);
    return data.text;
}

exports.extractText = extractText;

exports.parseResume = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded" });
        }

        let resumeText;
        try {
            resumeText = await extractText(req.file.buffer, req.file.mimetype);
        } catch (parseErr) {
            console.error("File parsing error:", parseErr);
            throw new Error("Could not extract text from the uploaded file.");
        }

        if (!resumeText || resumeText.trim().length === 0) {
            return res.status(400).json({ success: false, message: "Could not extract text from the file" });
        }

        const prompt = aiPrompt.resumeParserPrompt(resumeText);
        const aiResponse = await aiController.generateResumeData(prompt);

        if (aiResponse.isResume === false) {
            return res.status(400).json({ success: false, message: "Only resume files are allowed." });
        }

        return res.status(200).json({
            success: true,
            data: aiResponse,
            textPreview: resumeText.substring(0, 500) + "..."
        });

    } catch (error) {
        console.error("Resume parsing error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.analyzeResume = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded" });
        }

        let resumeText;
        try {
            resumeText = await extractText(req.file.buffer, req.file.mimetype);
        } catch (parseErr) {
            console.error("File parsing error:", parseErr);
            return res.status(400).json({ success: false, message: "Could not read the uploaded file. Please upload a valid PDF or Word document." });
        }

        if (!resumeText || resumeText.trim().length === 0) {
            return res.status(400).json({ success: false, message: "Could not extract text from the file" });
        }

        const targetRole = String(req.body?.targetRole || "").trim();
        const experienceLevel = String(req.body?.experienceLevel || "").trim();
        const jobDescription = String(req.body?.jobDescription || "").trim();
        const parsedMetrics = parseResumeDeterministically(resumeText, {
            originalName: req.file.originalname,
        });

        // 2. Add to Queue for background processing (trim overly long resumes for fast scoring)
        const job = await resumeQueue.add(`analyze-resume-${req.user}`, {
            resumeText: resumeText.slice(0, 6000),
            userId: req.user,
            originalName: req.file.originalname,
            targetRole,
            experienceLevel,
            jobDescription: jobDescription.slice(0, 2000),
            parsedMetrics,
        }, {
            attempts: 2,
            backoff: { type: 'exponential', delay: 2000 }
        });

        console.log(`[Queue] Added resume job: ${job.id} for user ${req.user}`);

        // 3. Return 202 Accepted immediately
        return res.status(202).json({
            success: true,
            message: "Resume analysis started in the background. You'll be notified once it's ready.",
            jobId: job.id
        });

    } catch (error) {
        console.error("Analysis error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getResumeAnalysisStatus = async (req, res) => {
    try {
        const { jobId } = req.params;
        const job = await resumeQueue.getJob(jobId);

        if (!job) {
            return res.status(404).json({ success: false, status: "not_found", message: "Job not found" });
        }

        if (String(job.data?.userId) !== String(req.user)) {
            return res.status(403).json({ success: false, message: "Unauthorized" });
        }

        const state = await job.getState();

        if (state === "completed") {
            return res.status(200).json({
                success: true,
                status: "completed",
                analysis: job.returnvalue,
            });
        }

        if (state === "failed") {
            return res.status(200).json({
                success: false,
                status: "failed",
                message: job.failedReason || "AI analysis failed in background",
            });
        }

        return res.status(200).json({
            success: true,
            status: state,
        });
    } catch (error) {
        console.error("Job status error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
