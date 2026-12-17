const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
  startSession,
  nextQuestion,
  createSummary,
  getMySummary,
} = require("../controllers/interviewSessionController");

const router = express.Router();

router.post("/start-session", protect, startSession);
router.post("/next-question", protect, nextQuestion);
router.post("/summary", protect, createSummary);
router.get("/summary", protect, getMySummary);
router.get("/summary/:id", protect, getMySummary);

module.exports = router;
