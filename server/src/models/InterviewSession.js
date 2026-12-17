const mongoose = require("mongoose");

const interviewSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    sessionId: {
      type: String,
      required: true,
      unique: true,
    },

    topic: {
      domain: String,
      tech: String,
    },

    difficulty: String,
    totalQuestions: Number,
    isResumeMode: { type: Boolean, default: false },
    adaptiveMode: { type: Boolean, default: true },

    adaptiveState: {
      currentTopic: { type: String, default: "" },
      currentDifficulty: { type: String, default: "Medium" },
      questionsOnCurrentTopic: { type: Number, default: 1 },
      coveredTopics: { type: [String], default: [] },
      topicPlan: { type: [String], default: [] },
      conversationHistory: [{
        role: { type: String, enum: ["interviewer", "candidate"], required: true },
        content: { type: String, required: true },
        strategy: String,
        difficulty: String,
        timestamp: { type: Date, default: Date.now },
      }],
      assessedConcepts: { type: [String], default: [] },
      weakConcepts: { type: [String], default: [] },
      nextQuestionStrategy: {
        type: String,
        enum: ["follow_up", "deep_dive", "new_topic", "revisit_weak", "scenario", "wrap_up"],
        default: "follow_up",
      },
    },

    questions: {
      type: [String], // 👈 IMPORTANT
      default: [],
    },

    overallScore: Number,
    averageTechnical: Number,
    averageClarity: Number,
    averageConfidence: Number,
    consistencyScore: Number,
    consistencyNote: String,
    recommendation: String,
    strengths: [String],
    weaknesses: [String],
    perQuestionFeedback: [{
      question: String,
      answer: String,
      technicalScore: Number,
      clarityScore: Number,
      confidenceScore: Number,
      feedback: String,
    }],
    skillMetrics: [{
      skill: String,
      averageScore: Number,
      count: Number,
    }],

    startedAt: Date,
    endedAt: Date,
  },
  { timestamps: true }
);

interviewSessionSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("InterviewSession", interviewSessionSchema);
