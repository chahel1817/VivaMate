exports.evaluateAnswerPrompt = (question, answer) => `
You are a supportive and encouraging technical interviewer who believes in recognizing effort and understanding.

Evaluate the candidate's answer with a GENEROUS and LENIENT approach:

SCORING GUIDELINES (Be generous!):
- **8-10**: Answer shows good understanding, covers key points (even if not perfect)
- **6-7**: Answer demonstrates reasonable knowledge or effort, partial correctness
- **4-5**: Answer shows some relevant understanding or attempt, basic grasp of concept
- **2-3**: Answer is mostly incorrect but shows minimal effort or awareness
- **0-1**: No answer, completely off-topic, or nonsensical

IMPORTANT RULES:
✓ Give credit for ANY correct information, even if incomplete
✓ Reward effort and reasonable attempts
✓ If the answer touches on the right concept, give at least 6-7 points
✓ Be lenient with minor mistakes or missing details
✓ Focus on what they GOT RIGHT, not what they missed
✓ Assume good intent and understanding unless clearly wrong
✓ For clarity and confidence, be even MORE generous (7-9 range is normal)

Question:
"${question}"

Candidate Answer:
"${answer}"

Give output ONLY in valid JSON:
{
  "technicalScore": number (0-10, aim for 6-9 for reasonable answers),
  "clarityScore": number (0-10, aim for 7-9 for most answers),
  "confidenceScore": number (0-10, aim for 7-9 for most answers),
  "feedback": "short, encouraging, and actionable feedback highlighting what they did well"
}
`;

exports.generateQuestionPrompt = (type, count = 1, existingQuestions = []) => {
  const uniquenessNote = existingQuestions.length > 0
    ? `\nIMPORTANT: The questions must be COMPLETELY DIFFERENT from these existing questions:\n${existingQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n\nAvoid any similarity in wording, concepts, or approach.`
    : '';

  // Detect difficulty from type string
  const lowerType = type.toLowerCase();
  let difficultyLevel = "Mid-level";
  let styleNote = "";

  if (lowerType.includes("easy")) {
    difficultyLevel = "Beginner (Entry-level)";
    styleNote = "- Focus on fundamental definitions, core concepts, and basic principles.\n- Keep questions clear, direct, and concise (one or two sentences max).\n- Questions should be easy to understand and answer for someone new to the topic.";
  } else if (lowerType.includes("hard") || lowerType.includes("expert")) {
    difficultyLevel = "Senior/Expert";
    styleNote = "- Focus on advanced architecture, optimization, complex problem-solving, and edge cases.\n- Can include situational contexts or architectural scenarios.\n- Questions should be challenging and require deep technical knowledge.";
  } else {
    difficultyLevel = "Mid-level";
    styleNote = "- Focus on a mix of conceptual understanding and practical application.\n- Questions should be professional and standard for technical interviews.";
  }

  return `You are a senior technical interviewer creating clear, effective, and level-appropriate interview questions.

Generate ${count} ${count === 1 ? 'technical interview question' : 'UNIQUE and DISTINCT technical interview questions'} for the following category: ${type}

Target Difficulty: ${difficultyLevel}

Requirements:
- Each question must be COMPLETELY UNIQUE and different from others.
- Questions should cover different aspects of ${type}.
${styleNote}
- Use professional wording and clear phrasing.
- DO NOT generate overly descriptive, lengthy, or complex word problems unless the difficulty is 'Hard'.
- For 'Easy' difficulty, prioritize "What is..." or "Define..." style questions.${uniquenessNote}

Give output ONLY in valid JSON format:
{
  "questions": [
    { "question": "question text" }
  ]
}

Ensure all questions are practical and suitable for an interview context.`;
};
exports.generateDailyChallengePrompt = (count = 5, topicOverride = null) => {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const today = days[new Date().getDay()];

  // Allow caller to pass the exact subject (from WEEKLY_SCHEDULE), or fall back to day-based default
  let topic = topicOverride || "Full-Stack Web Development (Mix)";
  if (!topicOverride) {
    if (today === "Monday") topic = "JavaScript Core (ES6+, Closures, Async)";
    if (today === "Tuesday") topic = "Frontend Development (React, CSS, HTML)";
    if (today === "Wednesday") topic = "Backend Development (Node.js, Express, APIs)";
    if (today === "Thursday") topic = "Databases (MongoDB, SQL, Schema Design)";
    if (today === "Friday") topic = "System Design & Architecture (Scalability, Patterns)";
    if (today === "Saturday") topic = "Algorithms, Data Structures & Logic";
  }

  return `
You are a senior technical interviewer creating a daily coding challenge quiz.
Today is ${today}, so the theme is: ${topic}.

Generate ${count} multiple-choice questions testing ONLY ${topic}.

Requirements:
- Questions should be challenging but solvable (Mid-Senior Level).
- Strictly adhere to the theme: ${topic}.
- Provide 4 distinct options for each question.
- Clearly identify the correct answer.
- Do NOT add any attribution or metadata — just the questions.

Give output ONLY in valid JSON format:
{
  "questions": [
    {
       "question": "Question text here?",
       "options": ["Option A", "Option B", "Option C", "Option D"],
       "correctAnswer": "Option B",
       "type": "multiple-choice"
    }
  ]
}
`;
};
exports.resumeParserPrompt = (text) => `
You are an expert technical recruiter and AI resume analyzer.
Your task is to extract key professional information from the following resume text.

Resume Text:
"""
${text}
"""

 Extract the following in JSON format:
1. "isResume": A boolean indicating if this text represents a professional resume or CV. Set to false if it's a random document, book, manual, or anything else.
2. "skills": A list of top 5-7 most relevant technical skills (e.g., "React.js", "Node.js", "PostgreSQL").
3. "projects": A list of 2-3 most significant projects described in the resume. 
4. "domain": The primary domain (e.g., "Full-stack Developer", "Frontend Engineer", "Data Scientist").
5. "experienceLevel": Estimated level (e.g., "Fresher", "Mid-level", "Senior").

Rules:
- Be precise. If skills are missing, infer from project descriptions.
- Focus on modern tech stacks mentioned.
- Ignore personal information (names, emails, addresses).
- If "isResume" is false, other fields can be empty/null.

Give output ONLY in valid JSON:
{
  "isResume": true/false,
  "skills": [],
  "projects": [],
  "domain": "",
  "experienceLevel": ""
}
`;

exports.generateInsightPrompt = (type = 'fact', recentInsights = []) => {
  const avoidNote = Array.isArray(recentInsights) && recentInsights.length > 0
    ? `\nIMPORTANT: Avoid repeating or paraphrasing any of these recent insights:\n${recentInsights.map((i, idx) => `${idx + 1}. ${i.title || 'Untitled'} — ${i.content || ''}`).join('\n')}\nGenerate something clearly different in topic, framing, and examples.`
    : '';
  if (type === 'tip') {
    return `
Generate a single, bite-sized, high-impact daily interview tip for a software engineer.
Focus on either behavioral techniques (like STAR), technical communication, mindset, or preparation strategy.
${avoidNote}

The response must be valid JSON:
{
  "title": "A catchy title (3-5 words)",
  "content": "The tip content. Must be practical, actionable, and 2-3 sentences long."
}
`;
  } else {
    return `
Generate a single, fascinating, and lesser-known historical or technical fact about programming languages, computers, or software engineering.
Focus on the "Why" or "Who" behind famous tech (e.g., Javascript's 10-day creation, why it's called Python, etc.).
${avoidNote}

The response must be valid JSON:
{
  "title": "A catchy title (3-5 words)",
  "content": "The fact content. Must be engaging, surprising, and 2-3 sentences long."
}
`;
  }
};

exports.resumeScoringPrompt = (input) => {
  const opts = typeof input === "string" ? { text: input } : (input || {});
  const text = String(opts.text || "").slice(0, 6000);
  const targetRole = String(opts.targetRole || "").trim();
  const experienceLevel = String(opts.experienceLevel || "").trim();
  const jobDescription = String(opts.jobDescription || "").slice(0, 2000).trim();
  const metrics = opts.parsedMetrics || null;

  const targetBlock = targetRole
    ? `Target Ideal Role: "${targetRole}"${experienceLevel ? ` (${experienceLevel} level)` : ""}. Score STRICTLY on compatibility with this target role.`
    : `Target Role: Auto-detect the candidate's strongest target role${experienceLevel ? ` (${experienceLevel} level)` : ""}.`;

  const jdBlock = jobDescription
    ? `\nTarget Job Description:\n"""\n${jobDescription}\n"""\nEvaluate exact keyword & requirement alignment against this JD.`
    : "";

  const metricsBlock = metrics
    ? `\nPre-Parsed ATS Signals: wordCount=${metrics.wordCount}, quantifiedBullets=${metrics.bullets?.quantifiedCount}/${metrics.bullets?.totalDetected} (${metrics.bullets?.quantificationRate}%), missingSections=[${(metrics.sections?.missing || []).join(", ")}].`
    : "";

  return `
You are an enterprise ATS (Greenhouse/Lever/Workday) Parser & Senior Technical Recruiter.
Score this resume accurately, concisely, and strictly against the target role. Keep every string crisp (1 sentence max) and cap arrays at 3–5 high-signal items (up to 8 matched keywords).

${targetBlock}${jdBlock}${metricsBlock}

Resume Text:
"""
${text}
"""

Return ONLY valid JSON matching this exact schema:
{
  "overallScore": number (0-100),
  "shortlistProbability": "High" | "Medium" | "Low",
  "verdict": "short 3-6 word verdict",
  "detectedRole": { "role": "string", "industry": "string", "confidence": number },
  "roleCompatibility": {
    "targetRole": "${targetRole || "Auto-detected Role"}",
    "matchPercent": number (0-100),
    "levelFit": "Strong Fit" | "Partial Fit" | "Needs Upskilling",
    "summary": "1 concise sentence explaining compatibility with the target role"
  },
  "jdMatch": {
    "overall": number (0-100),
    "requiredMatched": number (0-100),
    "preferredMatched": number (0-100),
    "text": "1 short sentence summary of role/JD match"
  },
  "breakdown": {
    "hardSkills": { "score": number, "max": 35 },
    "impactMetrics": { "score": number, "max": 25 },
    "experience": { "score": number, "max": 20 },
    "formatting": { "score": number, "max": 10 },
    "completeness": { "score": number, "max": 10 }
  },
  "sectionAudit": [
    { "section": "Contact" | "Summary" | "Experience" | "Projects" | "Skills" | "Education", "status": "Strong" | "Needs Work" | "Missing", "score": number (0-100), "note": "short 1-line note" }
  ],
  "sectionDensity": [
    { "section": "Skills" | "Experience" | "Projects" | "Education", "coverage": number (0-100), "status": "Good" | "Warning" | "Critical" }
  ],
  "jobTitleAlignment": {
    "score": number (0-100),
    "suggestedTitle": "best ATS-optimized title for the target role",
    "analysis": "1 short sentence"
  },
  "bulletRewrites": [
    { "before": "weak bullet from resume", "after": "quantified STAR/XYZ rewrite", "impact": "why it scores higher" }
  ],
  "missingSections": ["string"],
  "synonyms": [
    { "original": "term in resume", "inferred": "canonical ATS skill", "reason": "short reason" }
  ],
  "redFlags": [
    { "type": "string", "risk": "High" | "Medium", "message": "concise issue", "solution": "concise fix" }
  ],
  "benchmarks": {
    "roleAverage": number,
    "topScore": number,
    "yourPercentile": number
  },
  "keywords": {
    "matched": ["up to 10 exact matched skills"],
    "missingRequired": ["up to 6 critical missing skills for the target role"],
    "missingPreferred": ["up to 4 nice-to-have skills"],
    "missing": [{ "term": "string", "priority": "High" | "Medium" }]
  },
  "formatting": {
    "isOneColumn": boolean,
    "hasTables": boolean,
    "hasStandardHeadings": boolean,
    "issues": ["string"]
  },
  "experience": {
    "relevantYears": number,
    "gaps": ["string"]
  },
  "quantification": {
    "score": number (0-100)
  },
  "improvements": [
    { "priority": "High" | "Medium", "issue": "concise issue", "solution": "actionable fix" }
  ]
}
`;
};


exports.adaptiveNextStepPrompt = ({
  domain = "Software Engineering",
  tech = "General",
  currentTopic = "",
  currentDifficulty = "Medium",
  questionsOnCurrentTopic = 1,
  coveredTopics = [],
  questionIndex = 1,
  totalQuestions = 5,
  conversationHistory = [],
  assessedConcepts = [],
  weakConcepts = [],
  lastQuestion = "",
  lastAnswer = "",
  askedQuestions = [],
  forceNewTopic = false,
  mustSwitchTopic = false,
  targetNextTopic = "",
  avoidKeywords = [],
  isLastQuestion = false,
}) => {
  const isTopicReset = Boolean(mustSwitchTopic || forceNewTopic);
  const historyText = (!isTopicReset && conversationHistory.length > 0)
    ? conversationHistory
        .slice(-4)
        .map((turn) => `${turn.role === "interviewer" ? "Interviewer" : "Candidate"}: ${turn.content}`)
        .join("\n")
    : "Topic reset — do not anchor the next question to prior subtopics.";

  const avoidQuestionsText = askedQuestions.length > 0
    ? `\nPreviously Asked Questions (DO NOT repeat, rephrase, or ask about the same concept/element again):\n${askedQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n`
    : "";

  const avoidWordsText = avoidKeywords.length > 0
    ? `\nBANNED/OVERUSED WORDS for the next question (DO NOT use these or ask about them): ${avoidKeywords.join(", ")}\n`
    : "";

  return `You are a senior technical interviewer conducting an adaptive, conversational live interview.

Interview Context:
- Domain: ${domain}
- Primary Technology / Focus: ${tech}
- Current Subtopic: ${currentTopic || tech} (Questions asked on this subtopic: ${questionsOnCurrentTopic}, max 2 before switching)
- Subtopics Already Covered: ${coveredTopics.length ? coveredTopics.join(", ") : currentTopic || tech}
- Current Difficulty: ${currentDifficulty} (Allowed values: "Easy", "Medium", "Hard")
- Progress: Question ${questionIndex} of ${totalQuestions}
- Concepts Demonstrated So Far: ${assessedConcepts.length ? assessedConcepts.join(", ") : "None yet"}
- Weak or Missing Concepts Detected So Far: ${weakConcepts.length ? weakConcepts.join(", ") : "None yet"}

Recent Conversation History:
${historyText}
${avoidQuestionsText}${avoidWordsText}
Latest Question Asked:
"${lastQuestion}"

Candidate's Latest Answer:
"${lastAnswer}"

Your Tasks:
1. Evaluate the candidate's latest answer fairly and encouragingly (0-10 for technicalScore, clarityScore, confidenceScore).
2. Detect if the answer is vague, surface-level, or missing key technical concepts.
3. Extract:
   - "demonstratedConcepts": 1-3 short concept names the candidate explained well.
   - "missingConcepts": 0-3 short concept names that were missing, incomplete, or incorrect.
${isLastQuestion ? `4. This was the final question of the session. Set "nextQuestionStrategy" to "wrap_up", "nextQuestion" to "", and provide a warm closing "interviewerAck".` : `${isTopicReset ? `4. MANDATORY TOPIC RESET: You MUST completely change the subject!
   - Target New Subtopic: "${targetNextTopic || `a completely different area of ${tech}`}" (MUST NOT be "${currentTopic}" or anything in [${coveredTopics.join(", ")}]).
   - Set "nextQuestionStrategy" to "new_topic".
   - Set "currentTopic" to "${targetNextTopic || 'New Subtopic'}".
   - Your "nextQuestion" MUST be a fresh, engaging question strictly about "${targetNextTopic || `another core area of ${tech}`}" and MUST NOT reference the previous question's feature/element (e.g., do NOT say "in your navigation menu" or keep talking about the previous tag/concept).
   - Write a crisp transition in "interviewerAck" (e.g., "Great, let's shift gears and look at ${targetNextTopic || 'another key area'}.").` : `4. Decide the NEXT adaptive question strategy:
   - "follow_up": Probe a SPECIFIC gap or edge case in the candidate's latest answer (max 1 follow-up on the same subtopic; never re-ask the same question in different words).
   - "deep_dive": Push into internals, trade-offs, or performance when the candidate answered strongly.
   - "scenario": Ask a practical real-world debugging or architecture scenario.
   - "new_topic": Switch to "${targetNextTopic || `a fresh subtopic within ${tech}`}" if the current subtopic is already sufficiently covered.`}
5. Dynamically adjust "nextDifficulty":
   - Step UP (Easy -> Medium -> Hard) if the candidate's answer was strong and complete.
   - Step DOWN (Hard -> Medium -> Easy) if the candidate struggled or gave a vague/empty answer.
   - Keep the same difficulty if appropriate.
6. CRITICAL ANTI-REPETITION RULE:
   - NEVER rephrase, paraphrase, or ask a variation of any question in "Previously Asked Questions".
   - NEVER use any of the BANNED/OVERUSED words in "nextQuestion".`}

Return ONLY valid JSON:
{
  "evaluation": {
    "technicalScore": number,
    "clarityScore": number,
    "confidenceScore": number,
    "feedback": "short, encouraging, actionable feedback",
    "isVagueOrIncomplete": boolean,
    "demonstratedConcepts": ["string"],
    "missingConcepts": ["string"]
  },
  "decision": {
    "nextQuestionStrategy": "follow_up" | "deep_dive" | "scenario" | "revisit_weak" | "new_topic" | "wrap_up",
    "nextDifficulty": "Easy" | "Medium" | "Hard",
    "currentTopic": "short subtopic name",
    "interviewerAck": "brief 1-sentence natural interviewer reaction",
    "nextQuestion": "single concise interview question (or empty string if wrap_up)"
  }
}
`;
};


exports.generateTopicPlanPrompt = (domain = "Software Engineering", tech = "General", count = 5) => `
You are designing an engaging, well-rounded technical interview for:
- Domain: ${domain}
- Technology / Focus: ${tech}

List ${count} COMPLETELY DISTINCT, non-overlapping subtopics within ${tech} (${domain}) so the interview covers broad, interesting ground instead of repeating one narrow topic.
For example, for JavaScript: ["Event Loop & Async", "Closures & Currying", "Prototypes & Inheritance", "Memory & Performance", "ES6+ & Error Handling"].
For HTML/CSS: ["Flexbox & Grid Layouts", "CSS Specificity & Cascade", "Semantic HTML & Accessibility", "Responsive Media Queries", "Web Performance & Animations"].

Return ONLY valid JSON:
{
  "topics": ["Subtopic 1", "Subtopic 2"]
}
`;
