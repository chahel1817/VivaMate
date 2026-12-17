/**
 * Deterministic ATS Pre-Parser
 * Extracts contact metadata, standard sections, quantification rate,
 * action-verb usage, and formatting signals directly from resume text.
 */

const STANDARD_SECTIONS = [
  { key: "summary", label: "Summary / Objective", patterns: [/\b(summary|professional summary|profile|objective|about me)\b/i] },
  { key: "experience", label: "Work Experience", patterns: [/\b(experience|work experience|employment|professional experience|work history|internships?)\b/i] },
  { key: "projects", label: "Projects", patterns: [/\b(projects|key projects|personal projects|academic projects)\b/i] },
  { key: "skills", label: "Technical Skills", patterns: [/\b(skills|technical skills|core competencies|tech stack|technologies)\b/i] },
  { key: "education", label: "Education", patterns: [/\b(education|academic background|qualifications|degree)\b/i] },
  { key: "certifications", label: "Certifications", patterns: [/\b(certifications?|licenses?|achievements?|awards?)\b/i] },
];

const STRONG_ACTION_VERBS = new Set([
  "accelerated", "architected", "automated", "built", "created", "decreased",
  "delivered", "designed", "developed", "drove", "engineered", "enhanced",
  "established", "executed", "expanded", "implemented", "improved", "increased",
  "launched", "led", "migrated", "optimized", "orchestrated", "pioneered",
  "reduced", "refactored", "resolved", "scaled", "shipped", "spearheaded",
  "streamlined", "transformed"
]);

function parseResumeDeterministically(rawText = "", fileInfo = {}) {
  const text = String(rawText || "").replace(/\r\n/g, "\n");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const estimatedPages = Math.max(1, Math.round((wordCount / 450) * 10) / 10);

  // Contact signals
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text);
  const hasPhone = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\+?\d{10,13}/.test(text);
  const hasLinkedIn = /linkedin\.com\/in\/|linkedin/i.test(text);
  const hasGitHub = /github\.com\/|github/i.test(text);
  const hasPortfolio = /https?:\/\/|portfolio|vercel\.app|netlify\.app/i.test(text);

  // Bullet / achievement quantification signals
  const bulletLines = lines.filter((l) => /^([•\-–*]|\d+\.)\s+/.test(l) || (l.length >= 35 && l.length <= 240));
  const metricRegex = /\b\d+(?:\.\d+)?%|\$\d+|\b\d+\+?\s*(?:x|ms|s|sec|users?|clients?|requests?|req|rps|k|m|hours?|days?|weeks?|months?|projects?|bugs?|issues?|apis?|endpoints?)\b/i;
  const quantifiedCount = bulletLines.filter((l) => metricRegex.test(l)).length;
  const actionVerbCount = bulletLines.filter((l) => {
    const firstWord = l.replace(/^([•\-–*]|\d+\.)\s+/, "").split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "");
    return STRONG_ACTION_VERBS.has(firstWord);
  }).length;

  // Standard section presence
  const detectedSections = [];
  const missingSections = [];
  for (const sec of STANDARD_SECTIONS) {
    const found = sec.patterns.some((re) => re.test(text));
    if (found) detectedSections.push(sec.label);
    else if (sec.key !== "certifications") missingSections.push(sec.label);
  }

  // Formatting & ATS parseability checks
  const formattingIssues = [];
  if (wordCount < 150) {
    formattingIssues.push("Resume appears too short or text-sparse (under 150 words). Avoid image-based PDFs.");
  }
  if (wordCount > 1100) {
    formattingIssues.push(`Resume is ${wordCount} words (~${estimatedPages} pages). Consider trimming to 1–2 concise pages.`);
  }
  if (!hasEmail || !hasPhone) {
    formattingIssues.push("Missing clear email or phone number in plain text (avoid placing contact info inside PDF headers/images).");
  }
  const pipeOrTabLines = lines.filter((l) => (l.match(/\|/g) || []).length >= 3).length;
  const likelyMultiColumn = pipeOrTabLines >= 5;
  if (likelyMultiColumn) {
    formattingIssues.push("Detected table/multi-column separators that older ATS parsers may scramble.");
  }

  const ext = String(fileInfo.originalName || "").split(".").pop()?.toUpperCase() || "PDF";
  const quantificationRate = bulletLines.length > 0
    ? Math.round((quantifiedCount / bulletLines.length) * 100)
    : 0;

  return {
    wordCount,
    estimatedPages,
    fileType: ext === "DOCX" || ext === "DOC" ? "DOCX" : "PDF",
    contact: {
      email: hasEmail,
      phone: hasPhone,
      linkedin: hasLinkedIn,
      github: hasGitHub,
      portfolio: hasPortfolio,
    },
    bullets: {
      totalDetected: bulletLines.length,
      quantifiedCount,
      quantificationRate,
      actionVerbCount,
    },
    sections: {
      detected: detectedSections,
      missing: missingSections,
    },
    formatting: {
      isOneColumn: !likelyMultiColumn,
      hasStandardHeadings: missingSections.length <= 1,
      issues: formattingIssues,
    },
  };
}

module.exports = { parseResumeDeterministically };

