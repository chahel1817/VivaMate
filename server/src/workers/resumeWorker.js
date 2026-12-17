const { Worker } = require('bullmq');
const { connection } = require('../config/bullmq');
const aiPrompt = require("../utils/aiPrompt");
const aiController = require("../controllers/aiController");
const User = require("../models/User");
const Sentry = require("@sentry/node");

const resumeWorker = new Worker('resume-analysis', async (job) => {
    const {
        resumeText,
        userId,
        targetRole = "",
        experienceLevel = "",
        jobDescription = "",
        parsedMetrics = null,
    } = job.data;

    console.log(`[Worker] Started processing resume for user: ${userId} (Job ID: ${job.id}, Target: ${targetRole || 'Auto'})`);

    try {
        const prompt = aiPrompt.resumeScoringPrompt({
            text: resumeText,
            targetRole,
            experienceLevel,
            jobDescription,
            parsedMetrics,
        });
        const aiAnalysis = await aiController.generateResumeData(prompt);

        // Merge deterministic ATS parser metrics so contact/wordCount/quantification/formatting are exact
        const analysis = {
            ...aiAnalysis,
            atsMetrics: parsedMetrics,
            targetRoleUsed: targetRole || aiAnalysis?.roleCompatibility?.targetRole || aiAnalysis?.detectedRole?.role || "Software Engineer",
            experienceLevelUsed: experienceLevel || "",
        };
        if (parsedMetrics?.formatting) {
            analysis.formatting = {
                ...aiAnalysis.formatting,
                fileType: parsedMetrics.fileType,
                isOneColumn: parsedMetrics.formatting.isOneColumn && (aiAnalysis.formatting?.isOneColumn ?? true),
                hasStandardHeadings: parsedMetrics.formatting.hasStandardHeadings,
                issues: Array.from(new Set([
                    ...(parsedMetrics.formatting.issues || []),
                    ...(aiAnalysis.formatting?.issues || []),
                ])),
            };
        }
        if (parsedMetrics?.sections?.missing?.length && (!analysis.missingSections || analysis.missingSections.length === 0)) {
            analysis.missingSections = parsedMetrics.sections.missing;
        }

        // 1. Update user record
        await User.findByIdAndUpdate(userId, { hasResume: true });

        // 2. Notify frontend via Socket.io
        if (global.io) {
            global.io.emit(`resume-analysis-completed:${userId}`, {
                success: true,
                analysis,
                jobId: job.id
            });
            console.log(`[Worker] Socket.io event emitted for user: ${userId}`);
        }

        console.log(`[Worker] Completed job: ${job.id}`);
        return analysis;

    } catch (error) {
        console.error(`[Worker] Failed job ${job.id}:`, error.message);

        // Report error to Sentry
        Sentry.captureException(error, {
            extra: { jobId: job.id, userId: userId }
        });

        // Notify frontend of failure
        if (global.io) {
            global.io.emit(`resume-analysis-completed:${userId}`, {
                success: false,
                message: "AI analysis failed in background",
                jobId: job.id
            });
        }

        throw error;
    }
}, { connection, concurrency: 3 });

console.log('Resume Worker started and listening for jobs...');

module.exports = resumeWorker;
