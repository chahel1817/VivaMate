const mongoose = require("mongoose");
const InterviewSession = require("../models/InterviewSession");
const Response = require("../models/Response");
const aiController = require("./aiController");

exports.startSession = async (req, res) => {
  try {
    let {
      domain,
      tech,
      difficulty = "Medium",
      totalQuestions = 5,
      isResumeMode,
      extractedSkills,
      extractedProjects,
      adaptiveMode = true,
    } = req.body;

    difficulty =
      difficulty.charAt(0).toUpperCase() + difficulty.slice(1).toLowerCase();

    const sessionId = `session_${Date.now()}_${req.user}`;
    const isAdaptive = adaptiveMode !== false;

    // Create custom prompt type for resume
    let generationType = `${domain} ${tech} ${difficulty}`;
    if (isResumeMode) {
      generationType = `Professional Interview based on Resume. 
      Domain: ${domain}. 
      Skills: ${extractedSkills ? extractedSkills.join(", ") : "Not specified"}. 
      Recent Projects: ${extractedProjects ? extractedProjects.join(", ") : "Not specified"}. 
      Difficulty: ${difficulty}`;
    }

    const initialCount = isAdaptive ? 1 : totalQuestions;
    console.log(`Generating ${initialCount} question(s) for session: ${sessionId} (Adaptive: ${isAdaptive}, ResumeMode: ${!!isResumeMode})`);

    let topicPlan = [];
    if (isAdaptive && !isResumeMode) {
      topicPlan = await aiController.generateTopicPlan(domain, tech, Math.max(Number(totalQuestions) || 5, 5));
    }
    const initialTopic = topicPlan[0] || tech || domain || "General";

    const firstGenType = (isAdaptive && !isResumeMode && topicPlan[0])
      ? `${domain} ${tech} - ${topicPlan[0]} (${difficulty})`
      : generationType;

    const questionsData = await aiController.generateUniqueQuestions({
      type: firstGenType,
      count: initialCount,
      userId: req.user,
      topic: { domain, tech },
    });

    const questionTexts = questionsData.map(q => q.question);
    const firstQuestion = questionTexts[0] || `Tell me about your experience with ${initialTopic}.`;
    if (questionTexts.length === 0) questionTexts.push(firstQuestion);

    const adaptiveState = isAdaptive
      ? {
          currentTopic: initialTopic,
          currentDifficulty: ["Easy", "Medium", "Hard"].includes(difficulty) ? difficulty : "Medium",
          questionsOnCurrentTopic: 1,
          coveredTopics: [initialTopic],
          topicPlan,
          conversationHistory: [
            {
              role: "interviewer",
              content: firstQuestion,
              strategy: "opening",
              difficulty,
            },
          ],
          assessedConcepts: [],
          weakConcepts: [],
          nextQuestionStrategy: "follow_up",
        }
      : undefined;

    await InterviewSession.create({
      user: req.user,
      sessionId,
      topic: { domain, tech },
      difficulty,
      totalQuestions,
      isResumeMode: !!isResumeMode,
      adaptiveMode: isAdaptive,
      adaptiveState,
      questions: questionTexts,
      interviewType: isResumeMode ? `Resume-Based (${difficulty})` : `${domain} - ${tech} (${difficulty})`,
      startedAt: new Date(),
    });

    res.json({ sessionId, questions: questionTexts, adaptiveMode: isAdaptive, adaptiveState });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Session start failed" });
  }
};

exports.nextQuestion = async (req, res) => {
  try {
    const { sessionId, answer } = req.body;
    if (!sessionId) {
      return res.status(400).json({ message: "Missing sessionId" });
    }

    const session = await InterviewSession.findOne({ sessionId });
    if (!session) {
      return res.status(404).json({ message: "Interview session not found" });
    }
    if (String(session.user) !== String(req.user)) {
      return res.status(403).json({ message: "Unauthorized access to session" });
    }
    if (session.endedAt) {
      return res.status(400).json({ message: "Interview session already completed" });
    }

    const answerText = String(answer || "").trim() || "No answer provided.";
    const lastQuestion = session.questions[session.questions.length - 1] || "";
    const questionIndex = session.questions.length;
    const totalQuestions = Number(session.totalQuestions) || 5;
    const isLastQuestion = questionIndex >= totalQuestions;

    const currentState = session.adaptiveState || {
      currentTopic: session.topic?.tech || session.topic?.domain || "General",
      currentDifficulty: session.difficulty || "Medium",
      questionsOnCurrentTopic: 1,
      coveredTopics: [session.topic?.tech || session.topic?.domain || "General"],
      conversationHistory: [],
      assessedConcepts: [],
      weakConcepts: [],
      nextQuestionStrategy: "follow_up",
    };

    const questionsOnCurrentTopic = Number(currentState.questionsOnCurrentTopic) || 1;
    const coveredTopics = Array.isArray(currentState.coveredTopics) && currentState.coveredTopics.length > 0
      ? currentState.coveredTopics
      : [currentState.currentTopic || session.topic?.tech || "General"];
    const topicPlan = Array.isArray(currentState.topicPlan) ? currentState.topicPlan : [];
    const coveredNorm = new Set(coveredTopics.map((t) => String(t).trim().toLowerCase()));
    const targetNextTopic = topicPlan.find((t) => !coveredNorm.has(String(t).trim().toLowerCase())) || "";
    const mustSwitchTopic = questionsOnCurrentTopic >= 2;

    const stepResult = await aiController.generateAdaptiveStep({
      sessionId: session.sessionId,
      userId: req.user,
      domain: session.topic?.domain || "Software Engineering",
      tech: session.topic?.tech || "General",
      currentTopic: currentState.currentTopic,
      currentDifficulty: currentState.currentDifficulty || session.difficulty || "Medium",
      questionsOnCurrentTopic,
      coveredTopics,
      targetNextTopic,
      mustSwitchTopic,
      questionIndex,
      totalQuestions,
      conversationHistory: currentState.conversationHistory || [],
      assessedConcepts: currentState.assessedConcepts || [],
      weakConcepts: currentState.weakConcepts || [],
      askedQuestions: session.questions || [],
      lastQuestion,
      lastAnswer: answerText,
      isLastQuestion,
    });

    const { evaluation, decision } = stepResult;

    // Save evaluated Response immediately so createSummary can reuse scores
    await Response.create({
      user: req.user,
      sessionId: session.sessionId,
      question: lastQuestion,
      transcript: answerText,
      domain: session.topic?.domain,
      tech: session.topic?.tech,
      difficulty: currentState.currentDifficulty || session.difficulty,
      interviewType: session.isResumeMode ? "Resume-Based" : "Adaptive",
      feedback: evaluation.feedback,
      scores: {
        technical: evaluation.technicalScore,
        clarity: evaluation.clarityScore,
        confidence: evaluation.confidenceScore,
      },
    });

    // Update concept tracking
    const demonstratedSet = new Set([
      ...(currentState.assessedConcepts || []),
      ...(evaluation.demonstratedConcepts || []),
    ]);
    const weakSet = new Set(currentState.weakConcepts || []);
    for (const c of evaluation.demonstratedConcepts || []) {
      weakSet.delete(c);
    }
    for (const c of evaluation.missingConcepts || []) {
      if (!demonstratedSet.has(c)) weakSet.add(c);
    }

    const updatedHistory = [
      ...(currentState.conversationHistory || []),
      {
        role: "candidate",
        content: answerText,
        difficulty: currentState.currentDifficulty || session.difficulty,
      },
    ];

    let nextQuestionText = "";
    if (!isLastQuestion) {
      nextQuestionText =
        decision.nextQuestion ||
        `Can you share a practical scenario where ${decision.currentTopic || session.topic?.tech} matters most?`;

      session.questions.push(nextQuestionText);
      updatedHistory.push({
        role: "interviewer",
        content: nextQuestionText,
        strategy: decision.nextQuestionStrategy,
        difficulty: decision.nextDifficulty,
      });
    }

    const prevTopicNorm = String(currentState.currentTopic || "").trim().toLowerCase();
    const nextTopic = decision.currentTopic || currentState.currentTopic || session.topic?.tech || "General";
    const nextTopicNorm = String(nextTopic).trim().toLowerCase();
    const switchedTopic = mustSwitchTopic || (decision.nextQuestionStrategy === "new_topic" && nextTopicNorm && nextTopicNorm !== prevTopicNorm);

    const updatedCoveredTopics = Array.from(new Set([...coveredTopics, nextTopic].filter(Boolean)));
    const updatedTopicCount = switchedTopic ? 1 : questionsOnCurrentTopic + 1;

    session.adaptiveState = {
      currentTopic: nextTopic,
      currentDifficulty: decision.nextDifficulty,
      questionsOnCurrentTopic: updatedTopicCount,
      coveredTopics: updatedCoveredTopics,
      topicPlan,
      conversationHistory: updatedHistory,
      assessedConcepts: Array.from(demonstratedSet),
      weakConcepts: Array.from(weakSet),
      nextQuestionStrategy: decision.nextQuestionStrategy,
    };

    await session.save();

    return res.json({
      completed: isLastQuestion,
      nextQuestion: nextQuestionText,
      interviewerAck: decision.interviewerAck,
      evaluation,
      adaptiveState: session.adaptiveState,
      questionIndex: session.questions.length,
    });
  } catch (err) {
    console.error("Adaptive nextQuestion error:", err);
    return res.status(500).json({ message: "Failed to generate adaptive follow-up" });
  }
};

exports.createSummary = async (req, res) => {
  const sessionId = req.params.id || req.body.sessionId || req.body._id;
  if (!sessionId) return res.status(400).json({ message: "Missing session id" });

  try {
    let session = null;
    if (mongoose.Types.ObjectId.isValid(sessionId)) {
      session = await InterviewSession.findById(sessionId).lean();
    }
    if (!session) session = await InterviewSession.findOne({ sessionId }).lean();
    if (!session) return res.status(404).json({ message: "Interview session not found" });

    const responses = await Response.find({ sessionId: session.sessionId || sessionId })
      .sort({ createdAt: 1 })
      .lean();

    console.log(`Found ${responses.length} responses for session ${sessionId}`);

    // Parallelize evaluations
    const evaluationPromises = responses.map(async (response) => {
      const questionText = String(response.question || "").trim();
      const answerText = String(response.transcript || "").trim();

      if (!questionText) return null;

      let technicalScore = 0;
      let clarityScore = 0;
      let confidenceScore = 0;
      let feedback = response.feedback || "";

      // Check if scores are actually non-zero or if feedback exists (indicating previous evaluation)
      const hasScores = response.scores && (response.scores.technical > 0 || response.scores.clarity > 0 || response.scores.confidence > 0);

      if (hasScores) {
        technicalScore = Number(response.scores.technical) || 0;
        clarityScore = Number(response.scores.clarity) || 0;
        confidenceScore = Number(response.scores.confidence) || 0;
      } else if (answerText && answerText !== "No answer provided.") {
        try {
          const evalRes = await aiController.evaluateAnswer(questionText, answerText);
          technicalScore = evalRes.technicalScore || 0;
          clarityScore = evalRes.clarityScore || 0;
          confidenceScore = evalRes.confidenceScore || 0;
          feedback = evalRes.feedback || feedback;

          // Optionally update the response in DB with these scores
          await Response.findByIdAndUpdate(response._id, {
            $set: {
              scores: { technical: technicalScore, clarity: clarityScore, confidence: confidenceScore },
              feedback: feedback
            }
          });
        } catch (e) {
          console.warn(`Failed to evaluate answer for question: ${questionText.substring(0, 50)}`, e.message);
        }
      }

      return {
        question: questionText,
        answer: answerText,
        technicalScore,
        clarityScore,
        confidenceScore,
        feedback,
        tech: response.tech,
        domain: response.domain
      };
    });

    const perQuestionFeedbackRaw = await Promise.all(evaluationPromises);
    const perQuestionFeedback = perQuestionFeedbackRaw.filter(Boolean);

    let techSum = 0, claritySum = 0, confidenceSum = 0, count = 0;
    const skillMap = new Map();

    for (const item of perQuestionFeedback) {
      techSum += item.technicalScore;
      claritySum += item.clarityScore;
      confidenceSum += item.confidenceScore;
      count++;

      // Skill metrics calculation using evaluated scores
      const skillKey = (item.tech || item.domain || "General").trim();
      if (!skillMap.has(skillKey)) {
        skillMap.set(skillKey, { skill: skillKey, total: 0, count: 0 });
      }
      const entry = skillMap.get(skillKey);
      entry.total += item.technicalScore;
      entry.count += 1;
    }

    const averageTechnical = count > 0 ? Math.round((techSum / count) * 10) / 10 : 0;
    const averageClarity = count > 0 ? Math.round((claritySum / count) * 10) / 10 : 0;
    const averageConfidence = count > 0 ? Math.round((confidenceSum / count) * 10) / 10 : 0;
    const overallScore = Math.round(((averageTechnical + averageClarity + averageConfidence) / 3) * 10) / 10;

    let consistencyScore = null;
    let consistencyNote = null;
    if (count > 1) {
      const scores = perQuestionFeedback.map((p) => Number(p.technicalScore || 0));
      const mean = scores.reduce((s, v) => s + v, 0) / scores.length;
      const variance = scores.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / scores.length;
      const stdDev = Math.sqrt(variance);
      const raw = Math.max(0, 10 - stdDev * 2);
      consistencyScore = Math.round(raw * 10) / 10;

      if (consistencyScore >= 8.5) consistencyNote = "Very consistent performance across questions.";
      else if (consistencyScore >= 7) consistencyNote = "Generally consistent with minor fluctuations.";
      else if (consistencyScore >= 5.5) consistencyNote = "Technically strong but inconsistent under stress.";
      else consistencyNote = "High fluctuation in performance; work on staying steady under pressure.";
    } else {
      consistencyNote = "More questions are needed to accurately measure consistency.";
    }

    let recommendation = "Needs improvement";
    if (overallScore >= 8) recommendation = "Strong hire";
    else if (overallScore >= 6) recommendation = "Consider with reservations";
    else if (overallScore >= 4) recommendation = "Needs improvement";
    else recommendation = "Not recommended";

    const sortedByTech = [...perQuestionFeedback].sort((a, b) => (b.technicalScore || 0) - (a.technicalScore || 0));
    const strengths = sortedByTech.slice(0, 2).map((p) => p.feedback).filter(Boolean);
    const weaknesses = sortedByTech.slice(-2).reverse().map((p) => p.feedback).filter(Boolean);

    const skillMetrics = Array.from(skillMap.values())
      .map((e) => ({
        skill: e.skill,
        averageScore: e.count > 0 ? Math.round((e.total / e.count) * 10) / 10 : 0,
        count: e.count,
      }))
      .sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0));

    const update = {
      overallScore,
      averageTechnical,
      averageClarity,
      averageConfidence,
      consistencyScore,
      consistencyNote,
      recommendation,
      strengths: strengths.length > 0 ? strengths : ["Keep practicing to improve your skills"],
      weaknesses: weaknesses.length > 0 ? weaknesses : ["Focus on technical fundamentals"],
      perQuestionFeedback,
      skillMetrics,
      endedAt: new Date(),
    };

    let updatedSession = null;
    if (mongoose.Types.ObjectId.isValid(sessionId)) {
      updatedSession = await InterviewSession.findByIdAndUpdate(sessionId, { $set: update }, { new: true });
    }
    if (!updatedSession) {
      updatedSession = await InterviewSession.findOneAndUpdate({ sessionId }, { $set: update }, { new: true });
    }

    if (!updatedSession) return res.status(404).json({ message: "Failed to update session summary" });

    // ── Streak and XP Update ──
    try {
      if (updatedSession.overallScore !== null && !isNaN(updatedSession.overallScore)) {
        const User = require("../models/User");
        const user = await User.findById(req.user);
        if (user) {
          const { updateStreakFromActivity } = require("../services/streakService");
          const activityDate = req.body?.clientDate ? new Date(req.body.clientDate) : new Date();
          const { currentStreak, streakBonus } = await updateStreakFromActivity(user, {
            activityDate,
            type: "interview",
            metadata: {
              interviewId: updatedSession._id,
              score: updatedSession.overallScore || 0,
              total: 10,
              xpEarned: 100
            }
          });

          // Reward 100 XP for completing an interview (plus streak bonus)
          const interviewXpBase = 100;
          const totalXp = interviewXpBase + streakBonus;
          user.xp += totalXp;

          // Update level
          user.level = Math.floor(1 + user.xp / 500);

          await user.save();
          console.log(`[InterviewController] Updated streak to ${currentStreak} and XP (+${totalXp}) for user ${user._id}`);

          // ── Leaderboard Sync ──
          const leaderboardService = require('../services/leaderboardService');
          leaderboardService.updateUserScore(
            user._id,
            user.xp,
            user.streak,
            user.weeklyStats?.weeklyXP || 0
          ).catch(err => console.error('[InterviewController] Leaderboard update failed:', err));
        }
      } else {
        console.log(`[InterviewController] Skipped streak/XP update for session ${sessionId} due to invalid score: ${updatedSession.overallScore}`);
      }
    } catch (streakErr) {
      console.error("[InterviewController] Streak update failed:", streakErr);
      // Don't fail the whole request if streak update fails
    }

    return res.status(200).json(updatedSession);
  } catch (err) {
    console.error("createSummary error", err);
    return res.status(500).json({ message: err.message || "Internal server error" });
  }
};

exports.getMySummary = async (req, res) => {
  try {
    const { id } = req.params;
    let session;

    if (id && id !== "undefined") {
      session = await InterviewSession.findOne({ _id: id, user: req.user }).lean();
    } else {
      session = await InterviewSession.findOne({ user: req.user }).sort({
        createdAt: -1,
      }).lean();
    }

    if (!session) {
      return res.status(404).json({ message: "Interview summary not found" });
    }

    // Find the previous session to calculate growth
    const prevSession = await InterviewSession.findOne({
      user: req.user,
      createdAt: { $lt: session.createdAt },
      overallScore: { $exists: true, $ne: null }
    }).sort({ createdAt: -1 }).lean();

    const result = { ...session };
    if (prevSession) {
      result.previousScore = prevSession.overallScore;
      result.growthDelta = Math.round((session.overallScore - prevSession.overallScore) * 10) / 10;
    } else {
      result.previousScore = null;
      result.growthDelta = 0;
    }

    res.json(result);
  } catch (err) {
    console.error("getMySummary error:", err);
    res.status(500).json({ message: err.message });
  }
};
