const axios = require('axios');
const aiPrompt = require('../utils/aiPrompt');
const mongoose = require('mongoose');
const InterviewSession = require('../models/InterviewSession');
const DailyInsight = require('../models/DailyInsight');
const { redis, isRedisAvailable } = require("../config/redis");

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_API_URL = process.env.OPENROUTER_API_URL || 'https://openrouter.ai/api/v1/chat/completions';
const MODEL = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_API_URL = process.env.OPENAI_API_URL || 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-3.5-turbo';

// ==========================================
// HELPERS
// ==========================================

function normalizeText(t = '') {
	return String(t).replace(/[^\w\s]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function hashText(str = '') {
	let h = 5381;
	for (let i = 0; i < str.length; i++) h = ((h << 5) + h) + str.charCodeAt(i);
	return String(h >>> 0);
}

function extractFirstJson(s = '') {
	if (!s) return null;
	const cleaned = s.replace(/```json/g, '').replace(/```/g, '').trim();
	const start = cleaned.indexOf('{');
	const end = cleaned.lastIndexOf('}');
	if (start === -1 || end === -1 || end <= start) return null;
	const potentialJson = cleaned.slice(start, end + 1);
	try {
		return JSON.parse(potentialJson);
	} catch (e) {
		let depth = 0;
		for (let i = 0; i < cleaned.length; i++) {
			if (cleaned[i] === '{') {
				if (depth === 0) var sidx = i;
				depth++;
			}
			if (cleaned[i] === '}') {
				depth--;
				if (depth === 0 && typeof sidx !== 'undefined') {
					try { return JSON.parse(cleaned.slice(sidx, i + 1)); } catch (err) { }
				}
			}
		}
		return null;
	}
}

async function callOpenRouter(prompt, temperature = 0.1, maxTokens = 3000) {
	console.log(`[AI] Calling OpenRouter (prompt length: ${prompt.length})...`);
	if (!OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY not configured');
	const body = {
		model: MODEL,
		messages: [{ role: 'user', content: prompt }],
		temperature,
		max_tokens: maxTokens
	};
	try {
		const res = await axios.post(OPENROUTER_API_URL, body, {
			headers: {
				'Content-Type': 'application/json',
				'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
				'HTTP-Referer': 'https://vivamate.com',
				'X-Title': 'VivaMate AI'
			},
			timeout: 60000
		});
		return res.data?.choices?.[0]?.message?.content || '';
	} catch (error) {
		const msg = error.response?.data?.error?.message || error.message;
		throw new Error(`OpenRouter: ${msg}`);
	}
}

async function callOpenAI(prompt) {
	console.log(`[AI] Calling OpenAI (prompt length: ${prompt.length})...`);
	if (!OPENAI_API_KEY) throw new Error('OPENAI_API_KEY not configured');
	const body = {
		model: OPENAI_MODEL,
		messages: [{ role: 'user', content: prompt }],
		temperature: 0.1
	};
	try {
		const res = await axios.post(OPENAI_API_URL, body, {
			headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${OPENAI_API_KEY}` },
			timeout: 60000
		});
		return res.data?.choices?.[0]?.message?.content || '';
	} catch (error) {
		const msg = error.response?.data?.error?.message || error.message;
		throw new Error(`OpenAI: ${msg}`);
	}
}

function parseQuestionsFromLLM(content) {
	const parsed = extractFirstJson(content);
	if (!parsed) return [];
	let items = [];
	if (Array.isArray(parsed.questions)) items = parsed.questions;
	else if (parsed.question) items = [{ question: parsed.question }];
	else {
		for (const k of Object.keys(parsed)) {
			if (typeof parsed[k] === 'string') items.push({ question: parsed[k] });
		}
	}
	const map = new Map();
	for (const it of items) {
		const text = String(it.question ?? it.text ?? '').trim();
		if (!text) continue;
		const key = hashText(normalizeText(text));
		if (!map.has(key)) map.set(key, { ...it, _norm: normalizeText(text), _key: key });
	}
	return Array.from(map.values());
}

async function gatherExistingKeys({ sessionId, userId, topic }) {
	const set = new Set();
	try {
		if (sessionId) {
			const q = mongoose.Types.ObjectId.isValid(sessionId) ?
				await InterviewSession.findById(sessionId).lean() :
				await InterviewSession.findOne({ sessionId }).lean();
			if (q && Array.isArray(q.questions)) {
				for (const it of q.questions) {
					// questions are stored as plain strings in the array
					const txt = String(typeof it === 'string' ? it : (it.question ?? it.text ?? it.prompt ?? '')).trim();
					if (txt) set.add(hashText(normalizeText(txt)));
				}
			}
		}
		if (userId) {
			// Build query: filter by the same user, and optionally the same topic/domain
			const filter = { user: userId }; // FIX: was 'userId', model field is 'user'
			if (topic) {
				filter['topic.domain'] = topic.domain;
				if (topic.tech) filter['topic.tech'] = topic.tech;
			}
			const sessions = await InterviewSession.find(filter).select('questions').lean().limit(50);
			for (const s of sessions) {
				if (!s.questions) continue;
				for (const it of s.questions) {
					const txt = String(typeof it === 'string' ? it : (it.question ?? it.text ?? '')).trim();
					if (txt) set.add(hashText(normalizeText(txt)));
				}
			}
		}
	} catch (e) {
		console.warn('gatherExistingKeys error', e.message);
	}
	console.log(`[AI] Gathered ${set.size} existing question hashes for dedup`);
	return set;
}

function applyGenerousScoreCurve(score) {
	const numScore = Number(score) || 0;
	let boosted = numScore;
	if (numScore <= 3) boosted += 2;
	else if (numScore <= 6) boosted += 1.5;
	else if (numScore <= 8) boosted += 1;
	else boosted += 0.5;
	return Math.round(Math.min(10, boosted) * 10) / 10;
}

// ==========================================
// EXPORTS
// ==========================================

exports.generateUniqueQuestions = async (options = {}) => {
	const { type = 'general', count = 5, sessionId = null, userId = null, topic = null, maxAttempts = 3 } = options;
	const existingKeys = await gatherExistingKeys({ sessionId, userId, topic });
	const result = [];
	const seen = new Set(existingKeys);

	let attempts = 0;
	let remaining = count;

	while (attempts < maxAttempts && result.length < count) {
		attempts++;
		const prompt = aiPrompt.generateQuestionPrompt(type, remaining);
		let content = null;
		try {
			content = await callOpenRouter(prompt);
		} catch (err) {
			if (OPENAI_API_KEY) content = await callOpenAI(prompt);
			else throw err;
		}

		if (content) {
			const items = parseQuestionsFromLLM(content);
			for (const it of items) {
				if (result.length >= count) break;
				if (!seen.has(it._key)) {
					seen.add(it._key);
					result.push({ question: it.question || it.text });
				}
			}
			remaining = count - result.length;
		}
	}
	return result;
};

exports.evaluateAnswer = async (question, answer) => {
	const prompt = aiPrompt.evaluateAnswerPrompt(question, answer);
	let content = null;
	try {
		content = await callOpenRouter(prompt);
	} catch (err) {
		if (OPENAI_API_KEY) content = await callOpenAI(prompt);
		else throw err;
	}
	const parsed = extractFirstJson(content);
	if (!parsed) throw new Error('Failed to evaluate answer');
	return {
		technicalScore: applyGenerousScoreCurve(parsed.technicalScore),
		clarityScore: applyGenerousScoreCurve(parsed.clarityScore),
		confidenceScore: applyGenerousScoreCurve(parsed.confidenceScore),
		feedback: parsed.feedback || 'Good effort!'
	};
};

const GENERIC_STOPWORDS = new Set([
	'about', 'after', 'again', 'also', 'another', 'answer', 'because', 'between',
	'could', 'describe', 'different', 'elaborate', 'elements', 'example', 'explain',
	'feature', 'features', 'following', 'given', 'having', 'how', 'important',
	'importance', 'including', 'interview', 'like', 'more', 'most', 'necessary',
	'other', 'please', 'practical', 'question', 'scenario', 'should', 'some',
	'specific', 'specifically', 'structure', 'such', 'techniques', 'than', 'that',
	'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through',
	'understand', 'using', 'walk', 'what', 'when', 'where', 'which', 'while',
	'with', 'would', 'your'
]);

function getSignificantTokens(text = '') {
	return normalizeText(text)
		.split(' ')
		.filter((w) => w.length >= 3 && !GENERIC_STOPWORDS.has(w));
}

function extractOverusedKeywords(askedQuestions = []) {
	const counts = new Map();
	for (const q of askedQuestions || []) {
		const uniqueTokens = new Set(getSignificantTokens(q));
		for (const tok of uniqueTokens) {
			counts.set(tok, (counts.get(tok) || 0) + 1);
		}
	}
	const overused = [];
	for (const [tok, count] of counts.entries()) {
		if (count >= 2) overused.push(tok);
	}
	return overused;
}

function isQuestionTooSimilar(candidate = '', askedQuestions = [], avoidKeywords = []) {
	const normCand = normalizeText(candidate);
	if (!normCand) return true;
	const candWords = new Set(getSignificantTokens(candidate));

	// Reject if candidate still uses any banned/overused keyword from previous questions
	if (Array.isArray(avoidKeywords) && avoidKeywords.length > 0) {
		for (const banned of avoidKeywords) {
			if (candWords.has(banned)) return true;
		}
	}

	for (const prev of askedQuestions || []) {
		const normPrev = normalizeText(prev);
		if (!normPrev) continue;
		if (normCand === normPrev) return true;

		const prevWords = new Set(getSignificantTokens(prev));
		if (candWords.size === 0 || prevWords.size === 0) continue;

		let intersection = 0;
		for (const w of candWords) {
			if (prevWords.has(w)) intersection++;
		}
		const union = new Set([...candWords, ...prevWords]).size;
		const minSize = Math.min(candWords.size, prevWords.size);
		const jaccard = union > 0 ? intersection / union : 0;
		const overlapCoeff = minSize > 0 ? intersection / minSize : 0;

		if (jaccard >= 0.35 || overlapCoeff >= 0.50) {
			return true;
		}
	}
	return false;
}

exports.generateTopicPlan = async (domain, tech, count = 5) => {
	try {
		const prompt = aiPrompt.generateTopicPlanPrompt(domain, tech, count);
		let content = null;
		try {
			content = await callOpenRouter(prompt, 0.6);
		} catch (err) {
			if (OPENAI_API_KEY) content = await callOpenAI(prompt);
			else throw err;
		}
		const parsed = extractFirstJson(content);
		if (Array.isArray(parsed?.topics) && parsed.topics.length > 0) {
			return parsed.topics.map((t) => String(t).trim()).filter(Boolean);
		}
	} catch (err) {
		console.warn('[AI] Topic plan generation failed, using fallback:', err.message);
	}
	return [tech || domain || 'Core Concepts'];
};

exports.generateAdaptiveStep = async (context) => {
	const avoidKeywords = extractOverusedKeywords(context.askedQuestions || []);
	const enrichedContext = { ...context, avoidKeywords };

	const callLLM = async (ctx) => {
		const prompt = aiPrompt.adaptiveNextStepPrompt(ctx);
		try {
			return await callOpenRouter(prompt, 0.55);
		} catch (err) {
			if (OPENAI_API_KEY) return await callOpenAI(prompt);
			throw err;
		}
	};

	// When mustSwitchTopic is true, evaluate the previous answer first, then generate
	// the new question purely from targetNextTopic so the old topic cannot bleed through.
	if (context.mustSwitchTopic && !context.isLastQuestion && context.targetNextTopic) {
		const evalResult = await exports.evaluateAnswer(context.lastQuestion, context.lastAnswer);
		const avg = (evalResult.technicalScore + evalResult.clarityScore + evalResult.confidenceScore) / 3;
		const allowedDifficulties = ['Easy', 'Medium', 'Hard'];
		const curIdx = allowedDifficulties.indexOf(context.currentDifficulty);
		let nextDifficulty = curIdx >= 0 ? allowedDifficulties[curIdx] : 'Medium';
		if (avg >= 8 && curIdx < 2) nextDifficulty = allowedDifficulties[curIdx + 1];
		else if (avg < 5 && curIdx > 0) nextDifficulty = allowedDifficulties[curIdx - 1];

		const unique = await exports.generateUniqueQuestions({
			type: `${context.domain || 'Software Engineering'} ${context.tech || 'General'} specifically about ${context.targetNextTopic} (${nextDifficulty})`,
			count: 1,
			sessionId: context.sessionId || null,
			userId: context.userId || null,
		});

		const nextQuestion = unique[0]?.question ||
			`Let's explore ${context.targetNextTopic}: how would you apply it in a real-world ${context.tech || context.domain} project?`;

		return {
			evaluation: {
				...evalResult,
				isVagueOrIncomplete: avg < 5.5,
				demonstratedConcepts: [],
				missingConcepts: [],
			},
			decision: {
				nextQuestionStrategy: 'new_topic',
				nextDifficulty,
				currentTopic: context.targetNextTopic,
				interviewerAck: `Got it, thanks! Let's shift gears and move on to ${context.targetNextTopic}.`,
				nextQuestion,
			},
		};
	}

	const content = await callLLM(enrichedContext);
	let parsed = extractFirstJson(content);
	const allowedDifficulties = ['Easy', 'Medium', 'Hard'];
	const allowedStrategies = ['follow_up', 'deep_dive', 'scenario', 'revisit_weak', 'new_topic', 'wrap_up'];

	if (!parsed || !parsed.evaluation || !parsed.decision) {
		const fallbackDiff = allowedDifficulties.includes(context.currentDifficulty) ? context.currentDifficulty : 'Medium';
		let fallbackNext = '';
		if (!context.isLastQuestion) {
			const unique = await exports.generateUniqueQuestions({
				type: `${context.domain || 'Software Engineering'} ${context.tech || 'General'} ${fallbackDiff}`,
				count: 1,
				sessionId: context.sessionId || null,
				userId: context.userId || null,
			});
			fallbackNext = unique[0]?.question || `How would you troubleshoot a production issue involving ${context.tech || context.domain}?`;
		}
		return {
			evaluation: {
				technicalScore: 6,
				clarityScore: 7,
				confidenceScore: 7,
				feedback: 'Thank you for your response. Let us continue exploring this area.',
				isVagueOrIncomplete: false,
				demonstratedConcepts: [],
				missingConcepts: [],
			},
			decision: {
				nextQuestionStrategy: context.isLastQuestion ? 'wrap_up' : 'new_topic',
				nextDifficulty: fallbackDiff,
				currentTopic: context.currentTopic || context.tech || 'Core Concepts',
				interviewerAck: context.isLastQuestion ? 'Thank you for completing the interview.' : 'Got it, let us move to our next area.',
				nextQuestion: fallbackNext,
			},
		};
	}

	const rawEval = parsed.evaluation;
	let rawDec = parsed.decision;
	let nextDifficulty = allowedDifficulties.includes(rawDec.nextDifficulty)
		? rawDec.nextDifficulty
		: (allowedDifficulties.includes(context.currentDifficulty) ? context.currentDifficulty : 'Medium');
	let nextStrategy = allowedStrategies.includes(rawDec.nextQuestionStrategy)
		? rawDec.nextQuestionStrategy
		: (context.isLastQuestion ? 'wrap_up' : 'follow_up');
	let nextQuestionText = context.isLastQuestion ? '' : String(rawDec.nextQuestion || '').trim();

	// Guard against duplicate/repetitive follow-up questions OR staying on the same topic when a switch is required
	const stayedOnSameTopic =
		context.mustSwitchTopic &&
		normalizeText(rawDec.currentTopic || '') === normalizeText(context.currentTopic || '');
	const needsTopicSwitch =
		!context.isLastQuestion &&
		(isQuestionTooSimilar(nextQuestionText, context.askedQuestions, avoidKeywords) ||
			(context.mustSwitchTopic && (nextStrategy !== 'new_topic' || stayedOnSameTopic)));

	if (needsTopicSwitch) {
		console.log('[AI] Enforcing topic rotation / deduplication -> target:', context.targetNextTopic || 'new subtopic');
		try {
			const retryContent = await callLLM({
				...enrichedContext,
				forceNewTopic: true,
				mustSwitchTopic: true,
			});
			const retryParsed = extractFirstJson(retryContent);
			if (
				retryParsed?.decision?.nextQuestion &&
				!isQuestionTooSimilar(retryParsed.decision.nextQuestion, context.askedQuestions, avoidKeywords)
			) {
				rawDec = retryParsed.decision;
				nextQuestionText = String(rawDec.nextQuestion).trim();
				nextStrategy = 'new_topic';
				if (allowedDifficulties.includes(rawDec.nextDifficulty)) nextDifficulty = rawDec.nextDifficulty;
			} else {
				const topicFocus = context.targetNextTopic || 'Advanced Concepts';
				const unique = await exports.generateUniqueQuestions({
					type: `${context.domain || 'Software Engineering'} ${context.tech || 'General'} specifically about ${topicFocus} (${nextDifficulty})`,
					count: 1,
					sessionId: context.sessionId || null,
					userId: context.userId || null,
				});
				if (unique[0]?.question) {
					nextQuestionText = unique[0].question;
					nextStrategy = 'new_topic';
					rawDec.currentTopic = topicFocus;
				}
			}
		} catch (retryErr) {
			console.warn('[AI] Topic rotation retry failed:', retryErr.message);
		}
	}

	return {
		evaluation: {
			technicalScore: applyGenerousScoreCurve(rawEval.technicalScore),
			clarityScore: applyGenerousScoreCurve(rawEval.clarityScore),
			confidenceScore: applyGenerousScoreCurve(rawEval.confidenceScore),
			feedback: rawEval.feedback || 'Good effort!',
			isVagueOrIncomplete: Boolean(rawEval.isVagueOrIncomplete),
			demonstratedConcepts: Array.isArray(rawEval.demonstratedConcepts) ? rawEval.demonstratedConcepts.filter(Boolean) : [],
			missingConcepts: Array.isArray(rawEval.missingConcepts) ? rawEval.missingConcepts.filter(Boolean) : [],
		},
		decision: {
			nextQuestionStrategy: context.isLastQuestion ? 'wrap_up' : nextStrategy,
			nextDifficulty,
			currentTopic: rawDec.currentTopic || context.currentTopic || context.tech || 'General',
			interviewerAck: rawDec.interviewerAck || 'Thanks for explaining that.',
			nextQuestion: nextQuestionText,
		},
	};
};

exports.generateResumeData = async (prompt) => {
	let content = null;
	try {
		content = await callOpenRouter(prompt, 0.2, 1800);
	} catch (err) {
		if (OPENAI_API_KEY) content = await callOpenAI(prompt);
		else throw err;
	}
	const parsed = extractFirstJson(content);
	if (!parsed) {
		console.error('Raw AI content:', content);
		throw new Error('Failed to parse AI resume data');
	}
	return parsed;
};

exports.generateQuestions = async (req, res) => {
	try {
		const { type = 'general', count = 5, sessionId = null, userId = null } = req.body;
		const questions = await exports.generateUniqueQuestions({ type, count, sessionId, userId });
		return res.status(200).json({ success: true, questions });
	} catch (err) {
		console.error('generateQuestions error:', err);
		return res.status(500).json({ success: false, error: err.message });
	}
};

exports.getDailyInsight = async (req, res) => {
	try {
		const { type = 'fact' } = req.query;
		const normalizedType = String(type).toUpperCase() === 'TIP' ? 'TIP' : 'FACT';
		const todayKey = new Date().toISOString().split('T')[0];
		const cacheKey = `insight:${normalizedType}:${todayKey}`;

		// 1. Try Redis Cache first
		if (await isRedisAvailable()) {
			const cached = await redis.get(cacheKey);
			if (cached) {
				console.log(`[Redis] Cache Hit for ${cacheKey}`);
				return res.status(200).json({
					success: true,
					insight: JSON.parse(cached)
				});
			}
		}

		// 2. Try MongoDB second
		const existing = await DailyInsight.findOne({ date: todayKey, type: normalizedType }).lean();
		if (existing) {
			const insightData = {
				title: existing.title,
				content: existing.content,
				type: existing.type
			};

			// Save to Redis for next time (expires in 24 hours)
			if (await isRedisAvailable()) {
				await redis.set(cacheKey, JSON.stringify(insightData), "EX", 86400);
				console.log(`[Redis] Cached insight for ${cacheKey}`);
			}

			return res.status(200).json({
				success: true,
				insight: insightData
			});
		}

		const recent = await DailyInsight.find({ type: normalizedType })
			.sort({ date: -1 })
			.limit(30)
			.select('title content hash')
			.lean();
		const recentHashes = new Set(recent.map(r => r.hash));

		let attempts = 0;
		let parsed = null;
		let content = null;

		while (attempts < 3 && !parsed) {
			attempts++;
			const prompt = aiPrompt.generateInsightPrompt(normalizedType.toLowerCase(), recent);
			try {
				content = await callOpenRouter(prompt);
			} catch (err) {
				if (OPENAI_API_KEY) content = await callOpenAI(prompt);
				else throw err;
			}
			const candidate = extractFirstJson(content);
			if (candidate && candidate.title && candidate.content) {
				const hash = hashText(normalizeText(`${candidate.title} ${candidate.content}`));
				if (!recentHashes.has(hash)) {
					parsed = { ...candidate, hash };
				}
			}
		}

		if (!parsed) {
			const fallbackTitle = normalizedType === 'TIP' ? 'Daily Tip' : 'Did You Know?';
			const fallbackContent = content ? content.replace(/```json|```/g, '').trim() : 'Come back tomorrow for a fresh insight.';
			const hash = hashText(normalizeText(`${fallbackTitle} ${fallbackContent}`));
			parsed = { title: fallbackTitle, content: fallbackContent, hash };
		}

		try {
			await DailyInsight.create({
				date: todayKey,
				type: normalizedType,
				title: parsed.title,
				content: parsed.content,
				hash: parsed.hash
			});
		} catch (createErr) {
			if (createErr.code === 11000) {
				const latest = await DailyInsight.findOne({ date: todayKey, type: normalizedType }).lean();
				if (latest) {
					return res.status(200).json({
						success: true,
						insight: { title: latest.title, content: latest.content, type: latest.type }
					});
				}
			}
			throw createErr;
		}

		return res.status(200).json({
			success: true,
			insight: { title: parsed.title, content: parsed.content, type: normalizedType }
		});
	} catch (err) {
		return res.status(500).json({ success: false, error: err.message });
	}
};

exports.health = (req, res) => {
	res.status(200).json({ status: 'ok', openrouter: !!OPENROUTER_API_KEY, openai: !!OPENAI_API_KEY });
};
