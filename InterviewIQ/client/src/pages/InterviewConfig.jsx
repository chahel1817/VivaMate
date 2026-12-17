import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { useState } from "react";
import { useTheme } from "../context/themeContext";

export default function InterviewConfig() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { isDarkMode } = useTheme();

  const [difficulty, setDifficulty] = useState("Medium");
  const [count, setCount] = useState(5);
  const [adaptiveMode, setAdaptiveMode] = useState(true);

  if (!state) {
    navigate("/interview/select");
    return null;
  }

  return (
    <>
      <Navbar />

      <div className={`min-h-screen ${isDarkMode ? 'bg-slate-900' : 'bg-slate-100'} p-6`}>
        <div className="max-w-3xl mx-auto space-y-6">

          {/* HEADER */}
          <div className={`${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-white'} rounded-2xl p-6 shadow-sm ${isDarkMode ? 'border' : ''}`}>
            <h1 className={`text-2xl font-semibold ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>
              Interview Setup
            </h1>
            <p className={`${isDarkMode ? 'text-slate-400' : 'text-slate-500'} mt-1`}>
              Configure your interview before you begin. Choose the difficulty
              and number of questions based on your comfort level.
            </p>
          </div>

          {/* TOPIC INFO */}
          <div className={`${isDarkMode ? 'bg-slate-800 border-green-700' : 'bg-white border-green-100'} rounded-2xl p-6 border`}>
            <p className={`text-sm ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {state.isResumeMode ? "Resume Background" : "Selected Topic"}
            </p>
            <h2 className={`text-xl font-semibold ${isDarkMode ? 'text-green-400' : 'text-green-700'} mt-1`}>
              {state.isResumeMode ? state.resumeFileName : state.tech}
            </h2>
            <p className={`${isDarkMode ? 'text-slate-300' : 'text-slate-600'} mt-2`}>
              Domain: <span className="font-medium">{state.domain}</span>
            </p>

            {state.isResumeMode && state.extractedSkills && (
              <div className="mt-4">
                <p className={`text-xs uppercase font-bold tracking-wider ${isDarkMode ? 'text-slate-500' : 'text-slate-400'} mb-2`}>
                  Key Skills Detected
                </p>
                <div className="flex flex-wrap gap-2">
                  {state.extractedSkills.map((skill, i) => (
                    <span
                      key={i}
                      className={`px-3 py-1 rounded-full text-xs font-medium ${isDarkMode ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-green-50 text-green-700 border border-green-100'
                        }`}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* CONFIG CARD */}
          <div className={`${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-white'} rounded-2xl p-6 shadow-sm space-y-6 ${isDarkMode ? 'border' : ''}`}>

            {/* DIFFICULTY */}
            <div>
              <label className={`block font-medium mb-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                Difficulty Level
              </label>

              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className={`w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-green-500 ${isDarkMode
                  ? 'bg-slate-700 border-slate-600 text-white'
                  : 'bg-white border-slate-300 text-slate-900'
                  }`}
              >
                <option>Easy</option>
                <option>Medium</option>
                <option>Hard</option>
              </select>

              <p className={`text-sm ${isDarkMode ? 'text-slate-400' : 'text-slate-500'} mt-2`}>
                {difficulty === "Easy" &&
                  "Basic conceptual questions suitable for beginners."}
                {difficulty === "Medium" &&
                  "Moderate questions covering concepts and practical usage."}
                {difficulty === "Hard" &&
                  "Advanced, scenario-based interview questions."}
              </p>
            </div>

            {/* QUESTION COUNT */}
            <div>
              <label className={`block font-medium mb-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                Number of Questions
              </label>

              <input
                type="number"
                min={3}
                max={5}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className={`w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-green-500 ${isDarkMode
                  ? 'bg-slate-700 border-slate-600 text-white'
                  : 'bg-white border-slate-300 text-slate-900'
                  }`}
              />

              <p className={`text-sm ${isDarkMode ? 'text-slate-400' : 'text-slate-500'} mt-2`}>
                Interviews usually contain 3–5 questions. More questions give
                more accurate feedback.
              </p>
            </div>

            {/* ADAPTIVE MODE TOGGLE */}
            <div className={`flex items-start justify-between gap-4 pt-4 border-t ${isDarkMode ? 'border-slate-700' : 'border-slate-200'}`}>
              <div>
                <div className="flex items-center gap-2">
                  <span className={`font-medium ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                    Adaptive AI Interviewer
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-green-500/15 text-green-500 border border-green-500/30">
                    Recommended
                  </span>
                </div>
                <p className={`text-sm ${isDarkMode ? 'text-slate-400' : 'text-slate-500'} mt-1`}>
                  AI evaluates each answer in real time, asks targeted follow-up questions, probes missing concepts, and scales difficulty dynamically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdaptiveMode((prev) => !prev)}
                aria-pressed={adaptiveMode}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${adaptiveMode ? 'bg-green-600' : (isDarkMode ? 'bg-slate-600' : 'bg-slate-300')}`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${adaptiveMode ? 'translate-x-5' : 'translate-x-0'}`}
                />
              </button>
            </div>
          </div>

          {/* INFO / TIPS */}
          <div className={`${isDarkMode ? 'bg-green-900/30 border-green-700' : 'bg-green-50 border-green-200'} border rounded-2xl p-5`}>
            <h3 className={`font-semibold ${isDarkMode ? 'text-green-400' : 'text-green-700'} mb-2`}>
              Interview Tips
            </h3>
            <ul className={`text-sm ${isDarkMode ? 'text-green-300' : 'text-green-700'} list-disc pl-5 space-y-1`}>
              <li>Ensure your camera and microphone are enabled</li>
              <li>Answer clearly and explain your thought process</li>
              <li>Real-world examples improve your score</li>
            </ul>
          </div>

          {/* START BUTTON */}
          <div className={`${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-white'} rounded-2xl p-6 shadow-sm ${isDarkMode ? 'border' : ''}`}>
            <button
              onClick={() =>
                navigate("/interview", {
                  state: {
                    domain: state.domain,
                    tech: state.isResumeMode ? "Resume-Based Interview" : state.tech,
                    difficulty,
                    totalQuestions: count,
                    adaptiveMode,
                    isResumeMode: state.isResumeMode,
                    extractedSkills: state.extractedSkills,
                    extractedProjects: state.extractedProjects
                  },
                })
              }
              className="
                w-full bg-green-600 text-white py-3 rounded-xl
                text-lg font-semibold
                hover:bg-green-700 transition
              "
            >
              Start Interview
            </button>

            <p className={`text-center text-sm ${isDarkMode ? 'text-slate-400' : 'text-slate-500'} mt-3`}>
              You can't change these settings once the interview begins
            </p>
          </div>

        </div>
      </div>
    </>
  );
}

