import { useCallback, useEffect, useMemo, useState } from "react";
import { jstSyllabus as localSyllabus } from "./data/jstSyllabus";
import {
  clearContentSourceConfig,
  getStoredContentSourceConfig,
  getTopicExplainer,
  loadSyllabusContent,
  saveContentSourceConfig,
  simplifyLocalText,
} from "./data/contentService";
import Layout from "./components/Layout";

const STUDY_STATS_KEY = "jst-study-stats-v1";
const TOPIC_PROGRESS_KEY = "jst-topic-progress-v1";
const MISTAKE_NOTEBOOK_KEY = "jst-mistake-notebook-v1";
const APP_PREFS_KEY = "jst-app-prefs-v1";

const shuffle = (arr) => {
  const clone = [...arr];
  for (let i = clone.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [clone[i], clone[j]] = [clone[j], clone[i]];
  }
  return clone;
};

const getCoverage = (data) => {
  const subjects = Object.keys(data).length;
  const topics = Object.values(data).reduce((sum, sub) => sum + sub.notes.length, 0);
  const mcqs = Object.values(data).reduce((sum, sub) => sum + sub.mcqs.length, 0);
  return { subjects, topics, mcqs };
};

const JST_SUBJECT_DISTRIBUTION = {
  english: 10,
  pedagogy: 20,
  general_knowledge: 10,
  mathematics: 12,
  physics: 12,
  biology: 12,
  chemistry: 12,
  computer_science: 12,
};

const JST_GENERAL_PART_DISTRIBUTION = {
  english: 10,
  pedagogy: 20,
  general_knowledge: 10,
};

const JST_SCIENCE_PART_DISTRIBUTION = {
  mathematics: 12,
  physics: 12,
  biology: 12,
  chemistry: 12,
  computer_science: 12,
};

const MOCK_PART_DISTRIBUTIONS = {
  full: JST_SUBJECT_DISTRIBUTION,
  general: JST_GENERAL_PART_DISTRIBUTION,
  science: JST_SCIENCE_PART_DISTRIBUTION,
};

const MOCK_PART_LABELS = {
  full: "Full Paper",
  general: "General Part",
  science: "Science Part",
};

const SUBJECT_LABELS = {
  english: "English",
  pedagogy: "Pedagogy",
  general_knowledge: "GK",
  mathematics: "Mathematics",
  physics: "Physics",
  biology: "Biology",
  chemistry: "Chemistry",
  computer_science: "Computer Science",
};

const distributionTotal = (distribution) =>
  Object.values(distribution).reduce((sum, value) => sum + value, 0);

const scaleDistribution = (distribution, targetTotal) => {
  const baseTotal = distributionTotal(distribution);
  if (targetTotal >= baseTotal) return { ...distribution };

  const entries = Object.entries(distribution).map(([key, value]) => {
    const scaled = (value / baseTotal) * targetTotal;
    return { key, floor: Math.floor(scaled), fraction: scaled - Math.floor(scaled) };
  });

  const result = entries.reduce((acc, entry) => {
    acc[entry.key] = entry.floor;
    return acc;
  }, {});

  let used = Object.values(result).reduce((sum, value) => sum + value, 0);
  const sorted = [...entries].sort((a, b) => b.fraction - a.fraction);
  let idx = 0;
  while (used < targetTotal) {
    const key = sorted[idx % sorted.length].key;
    result[key] += 1;
    used += 1;
    idx += 1;
  }

  return result;
};

const formatDistribution = (distribution) =>
  Object.entries(distribution)
    .map(([key, count]) => `${SUBJECT_LABELS[key] || key} ${count}`)
    .join(", ");

const toTaggedPool = (data, keys) =>
  keys.flatMap((key) => {
    const subjectData = data[key];
    if (!subjectData?.mcqs?.length) return [];
    return subjectData.mcqs.map((q) => ({ ...q, subject: subjectData.label, subjectKey: key }));
  });

const buildBalancedMock = (data, options = {}) => {
  const { part = "full", total } = options;
  const baseDistribution = MOCK_PART_DISTRIBUTIONS[part] || MOCK_PART_DISTRIBUTIONS.full;
  const targetDistribution = Number.isInteger(total)
    ? scaleDistribution(baseDistribution, total)
    : baseDistribution;
  const targetTotal = Number.isInteger(total) ? total : distributionTotal(targetDistribution);
  const selected = [];
  const used = new Set();
  const officialKeys = Object.keys(targetDistribution);

  Object.entries(targetDistribution).forEach(([subjectKey, count]) => {
    const pool = shuffle(toTaggedPool(data, [subjectKey]));
    let remaining = count;
    for (let idx = 0; idx < pool.length && selected.length < targetTotal && remaining > 0; idx += 1) {
      const item = pool[idx];
      const uniqueKey = `${item.subjectKey}::${item.q}`;
      if (used.has(uniqueKey)) continue;
      used.add(uniqueKey);
      selected.push(item);
      remaining -= 1;
    }
  });

  if (selected.length < targetTotal) {
    const fallbackPool = shuffle(
      officialKeys.flatMap((key) =>
        (data[key]?.mcqs || []).map((q) => ({ ...q, subject: data[key].label, subjectKey: key }))
      )
    );

    for (let idx = 0; idx < fallbackPool.length && selected.length < targetTotal; idx += 1) {
      const item = fallbackPool[idx];
      const uniqueKey = `${item.subjectKey}::${item.q}`;
      if (used.has(uniqueKey)) continue;
      used.add(uniqueKey);
      selected.push(item);
    }
  }

  if (selected.length < targetTotal) {
    const fallbackPool = shuffle(
      Object.entries(data).flatMap(([key, subjectData]) =>
        (subjectData?.mcqs || []).map((q) => ({ ...q, subject: subjectData.label, subjectKey: key }))
      )
    );

    for (let idx = 0; idx < fallbackPool.length && selected.length < targetTotal; idx += 1) {
      const item = fallbackPool[idx];
      const uniqueKey = `${item.subjectKey}::${item.q}`;
      if (used.has(uniqueKey)) continue;
      used.add(uniqueKey);
      selected.push(item);
    }
  }

  return shuffle(selected).slice(0, targetTotal);
};

function MobileProgressRing({ label, value, max = 100 }) {
  const pct = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  return (
    <div className="m-progress-ring" style={{ "--pct": pct }}>
      <div className="m-progress-center">
        <strong>{pct}%</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

function MobileRuntimeHub({ coverage, stats, onQuickStart, onPickSubject, onStartPractice }) {
  const [expanded, setExpanded] = useState(true);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    }, 1000 * 30);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="mobile-runtime-hub panel">
      <div className="panel-head">
        <h2>Daily Dashboard</h2>
        <p>Track progress, jump to key subjects, and start your JST test flow instantly. Live at {clock}.</p>
      </div>

      <section className="m-tracker-grid">
        <MobileProgressRing label="Syllabus Completion" value={stats.syllabusCompletion} />
        <MobileProgressRing label="Mock Scores" value={stats.mockScore} />
      </section>

      <section className="m-subject-grid">
        <button type="button" className="m-subject-card" onClick={() => onPickSubject("mathematics")}>
          <span>∑</span>
          <strong>Mathematics</strong>
          <small>{Math.max(12, Math.floor((coverage.mcqs || 0) * 0.18))} focused MCQs</small>
        </button>
        <button type="button" className="m-subject-card" onClick={() => onPickSubject("english")}>
          <span>✎</span>
          <strong>English</strong>
          <small>{Math.max(20, Math.floor((coverage.mcqs || 0) * 0.22))} focused MCQs</small>
        </button>
        <button type="button" className="m-subject-card" onClick={() => onPickSubject("general_knowledge")}>
          <span>◎</span>
          <strong>General Knowledge</strong>
          <small>{Math.max(10, Math.floor((coverage.mcqs || 0) * 0.15))} focused MCQs</small>
        </button>
      </section>

      <div className="m-live-strip">
        <span>Practice Best: {stats.practiceScore}%</span>
        <span>Mock Attempts: {stats.mockAttempts}</span>
      </div>

      <button type="button" className="practice-quiz-btn" onClick={onQuickStart}>Start 100-MCQ Mock</button>
      <div className={`formula-card ${expanded ? "open" : ""}`}>
        <button type="button" className="formula-head" onClick={() => setExpanded((prev) => !prev)}>
          <span>Lesson Spotlight: Quadratic Equations</span>
          <span>{expanded ? "−" : "+"}</span>
        </button>
        {expanded && (
          <div className="formula-body">
            <p>ax² + bx + c = 0</p>
            <p>x = (-b +- sqrt(b² - 4ac)) / 2a</p>
            <small>Tap Practice Quiz to jump directly into Mathematics MCQs.</small>
            <button type="button" className="inline-practice-btn" onClick={onStartPractice}>Practice Quiz</button>
          </div>
        )}
      </div>
    </section>
  );
}

function SubjectRail({ subjectEntries, subjectKey, setSubjectKey, locked }) {
  return (
    <aside className="subject-rail">
      <div className="subject-rail-head">
        <h3>Subjects</h3>
        <p>Pick one lane and stay focused.</p>
      </div>

      <div className="subject-list">
        {subjectEntries.map(([key, value]) => (
          <button
            key={key}
            className={`subject-pill ${subjectKey === key ? "active" : ""}`}
            onClick={() => !locked && setSubjectKey(key)}
            disabled={locked}
          >
            <span>{value.emoji}</span>
            <span>{value.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}

function NotesView({ subjectKey, syllabus, simpleMode, easyNotesMode, topicProgress, onTopicStatusChange, focusTopicIndex }) {
  const [openIndex, setOpenIndex] = useState(0);
  const [topicExplain, setTopicExplain] = useState({});
  const [loadingTopic, setLoadingTopic] = useState(false);
  const data = syllabus[subjectKey];
  const activeNote = data.notes[openIndex];
  const normalizeLines = (value) => {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  };

  useEffect(() => {
    setOpenIndex(0);
    setTopicExplain({});
  }, [subjectKey]);

  useEffect(() => {
    if (Number.isInteger(focusTopicIndex) && focusTopicIndex >= 0) {
      setOpenIndex(focusTopicIndex);
    }
  }, [focusTopicIndex]);

  useEffect(() => {
    let cancelled = false;

    async function loadExplain() {
      if (!simpleMode || !activeNote) {
        setLoadingTopic(false);
        return;
      }

      setLoadingTopic(true);
      try {
        const result = await getTopicExplainer(data.label, activeNote.topic, activeNote.points);
        if (!cancelled) {
          setTopicExplain((prev) => ({
            ...prev,
            [activeNote.topic]: result,
          }));
        }
      } finally {
        if (!cancelled) {
          setLoadingTopic(false);
        }
      }
    }

    loadExplain();

    return () => {
      cancelled = true;
    };
  }, [simpleMode, activeNote?.topic, data.label]);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{data.emoji} Learn: {data.label}</h2>
        <p>Read each module and extract the solving pattern, not just definitions.</p>
      </div>

      <div className="notes-stack">
        {data.notes.map((note, i) => {
          const isOpen = openIndex === i;
          const explainer = topicExplain[note.topic];
          const fallbackLine = note.points?.[0] || normalizeLines(note.ruleView)[0] || note.topic;
          const plainEnglish = explainer?.simplified || simplifyLocalText(fallbackLine);
          const hasTripleView = note.conceptView || note.ruleView || note.shortcutView;
          const topicState = topicProgress?.[subjectKey]?.[note.topic] || "not-started";
          const pointsToRender = easyNotesMode ? (note.points || []).slice(0, 5) : (note.points || []);

          return (
            <article key={note.topic} className={`note-card ${isOpen ? "open" : ""}`}>
              <button className="note-head" onClick={() => setOpenIndex(isOpen ? -1 : i)}>
                <span>{note.topic}</span>
                <span className={`topic-status-badge ${topicState}`}>{topicState.replace("-", " ")}</span>
              </button>

              {isOpen && (
                <div className="note-points">
                  {simpleMode && (
                    <div className="simple-explain">
                      <strong>Simple English</strong>
                      <p>{loadingTopic && activeNote?.topic === note.topic ? "Finding a simpler explanation..." : plainEnglish}</p>
                      {explainer?.source && explainer.source.startsWith("http") && (
                        <a href={explainer.source} target="_blank" rel="noreferrer">
                          Open web source
                        </a>
                      )}
                    </div>
                  )}
                  {hasTripleView && (
                    <div className="triple-view-grid">
                      <section className="triple-card">
                        <h4>Concept View</h4>
                        {normalizeLines(note.conceptView).map((line) => (
                          <p key={`${note.topic}-concept-${line}`}>{line}</p>
                        ))}
                      </section>
                      <section className="triple-card rule">
                        <h4>Rule View</h4>
                        {normalizeLines(note.ruleView).map((line) => (
                          <p key={`${note.topic}-rule-${line}`}>{line}</p>
                        ))}
                      </section>
                      <section className="triple-card shortcut">
                        <h4>10-Second Trick</h4>
                        {normalizeLines(note.shortcutView).map((line) => (
                          <p key={`${note.topic}-shortcut-${line}`}>{line}</p>
                        ))}
                      </section>
                    </div>
                  )}
                  {pointsToRender.map((point) => (
                    <p key={point}>• {point}</p>
                  ))}
                  {easyNotesMode && (note.points || []).length > 5 && (
                    <p className="easy-notes-hint">Showing key 5 bullets. Turn off Easy Notes to view full detail.</p>
                  )}
                  <div className="topic-status-actions">
                    <button type="button" onClick={() => onTopicStatusChange(subjectKey, note.topic, "in-progress")}>Mark In Progress</button>
                    <button type="button" onClick={() => onTopicStatusChange(subjectKey, note.topic, "weak")}>Mark Weak</button>
                    <button type="button" onClick={() => onTopicStatusChange(subjectKey, note.topic, "completed")}>Mark Complete</button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function MCQView({ subjectKey, syllabus, onComplete, questionCount = 12 }) {
  const data = syllabus[subjectKey];
  const [questions] = useState(() => shuffle(data.mcqs).slice(0, questionCount).map((q) => ({ ...q, subjectKey })));
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);

  const score = useMemo(() => {
    if (!submitted) return 0;
    return questions.reduce((sum, q, i) => sum + (answers[i] === q.ans ? 1 : 0), 0);
  }, [submitted, answers, questions]);

  const answeredCount = Object.keys(answers).length;

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{data.emoji} Practice: {data.label}</h2>
        <p>Attempt all questions before submitting. Review corrections immediately.</p>
      </div>

      {submitted && (
        <div className={`result-banner ${score >= 9 ? "good" : score >= 6 ? "mid" : "low"}`}>
          <strong>{score}/{questions.length}</strong>
          <span>{score >= 9 ? "Excellent command" : score >= 6 ? "Good progress" : "Needs revision"}</span>
        </div>
      )}

      <div className="question-stack">
        {questions.map((q, qi) => {
          const chosen = answers[qi];
          return (
            <article key={`${q.q}-${qi}`} className="question-card">
              <h3>Q{qi + 1}. {q.q}</h3>
              <div className="option-grid">
                {q.opts.map((opt, oi) => {
                  const isSelected = chosen === oi;
                  const isCorrect = submitted && oi === q.ans;
                  const isWrong = submitted && isSelected && oi !== q.ans;
                  return (
                    <button
                      key={`${opt}-${oi}`}
                      className={`option-btn ${isSelected ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                      onClick={() => !submitted && setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                    >
                      {String.fromCharCode(65 + oi)}. {opt}
                    </button>
                  );
                })}
              </div>
              {submitted && chosen !== undefined && chosen !== q.ans && (
                <p className="correct-line">Correct: {String.fromCharCode(65 + q.ans)}. {q.opts[q.ans]}</p>
              )}
            </article>
          );
        })}
      </div>

      {!submitted ? (
        <button
          className="cta-btn"
          onClick={() => {
            if (answeredCount !== questions.length) return;
            const nextScore = questions.reduce((sum, q, i) => sum + (answers[i] === q.ans ? 1 : 0), 0);
            const wrongQuestions = questions
              .map((q, i) => ({ q, i }))
              .filter(({ q, i }) => answers[i] !== q.ans)
              .map(({ q, i }) => ({
                question: q.q,
                subject: data.label,
                subjectKey,
                correct: q.opts[q.ans],
                chosen: answers[i] !== undefined ? q.opts[answers[i]] : "Not answered",
              }));
            onComplete?.({ score: nextScore, total: questions.length, subjectKey, wrongQuestions });
            setSubmitted(true);
          }}
          disabled={answeredCount !== questions.length}
        >
          Submit Practice ({answeredCount}/{questions.length})
        </button>
      ) : (
        <button className="cta-btn" onClick={() => { setAnswers({}); setSubmitted(false); }}>
          New Practice Set
        </button>
      )}
    </section>
  );
}

function MockTest({ difficulty = "medium", part = "full", syllabus, onComplete }) {
  const baseDistribution = MOCK_PART_DISTRIBUTIONS[part] || MOCK_PART_DISTRIBUTIONS.full;
  const partTotal = distributionTotal(baseDistribution);
  const partLabel = MOCK_PART_LABELS[part] || MOCK_PART_LABELS.full;
  const difficultyConfig = {
    mini: { questions: 30, time: 25 * 60, description: "30 questions in 25 minutes (no negative marking)" },
    easy: {
      questions: partTotal,
      time: Math.round(partTotal * 1.1) * 60,
      description: `${partTotal} questions in ${Math.round(partTotal * 1.1)} minutes (no negative marking)`,
    },
    medium: {
      questions: partTotal,
      time: partTotal * 60,
      description: `${partTotal} questions in ${partTotal} minutes (official style)`,
    },
    hard: {
      questions: partTotal,
      time: Math.max(20, Math.round(partTotal * 0.9)) * 60,
      description: `${partTotal} questions in ${Math.max(20, Math.round(partTotal * 0.9))} minutes (challenge mode)`,
    },
  };

  const config = difficultyConfig[difficulty] || difficultyConfig.medium;
  const [questions] = useState(() => buildBalancedMock(syllabus, { part, total: config.questions }));
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [started, setStarted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(config.time);

  useEffect(() => {
    if (!started || submitted) return undefined;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setSubmitted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [started, submitted]);

  const score = useMemo(() => {
    if (!submitted) return 0;
    return questions.reduce((sum, q, i) => sum + (answers[i] === q.ans ? 1 : 0), 0);
  }, [submitted, answers, questions]);

  useEffect(() => {
    if (!submitted) return;
    const wrongQuestions = questions
      .map((q, i) => ({ q, i }))
      .filter(({ q, i }) => answers[i] !== q.ans)
      .map(({ q, i }) => ({
        question: q.q,
        subject: q.subject,
        subjectKey: q.subjectKey,
        correct: q.opts[q.ans],
        chosen: answers[i] !== undefined ? q.opts[answers[i]] : "Not answered",
      }));
    onComplete?.({ score, total: questions.length, difficulty, wrongQuestions });
  }, [submitted, score, questions.length, difficulty, onComplete, questions, answers]);

  if (!started) {
    return (
      <section className="panel mock-intro">
        <h2>Test Mode: {difficulty.toUpperCase()} | {partLabel}</h2>
        <p>{config.description}. Official mix: {formatDistribution(baseDistribution)}.</p>
        <button className="cta-btn" onClick={() => setStarted(true)}>Start Mock Test</button>
      </section>
    );
  }

  const minutes = Math.floor(timeLeft / 60);
  const seconds = String(timeLeft % 60).padStart(2, "0");

  return (
    <section className="panel">
      <div className="mock-sticky">
        <strong>Timed Mock: {difficulty.toUpperCase()} | {partLabel}</strong>
        <strong className={timeLeft <= 120 ? "danger" : "normal"}>{minutes}:{seconds}</strong>
      </div>

      {submitted && (
        <div className="result-banner good">
          <strong>{score}/{questions.length}</strong>
          <span>Mock completed. Review mistakes and retry for speed.</span>
        </div>
      )}

      <div className="question-stack">
        {questions.map((q, qi) => {
          const chosen = answers[qi];
          return (
            <article key={`${q.q}-${qi}`} className="question-card">
              <div className="question-headline">
                <h3>Q{qi + 1}. {q.q}</h3>
                <span>{q.subject}</span>
              </div>
              <div className="option-grid">
                {q.opts.map((opt, oi) => {
                  const isSelected = chosen === oi;
                  const isCorrect = submitted && oi === q.ans;
                  const isWrong = submitted && isSelected && oi !== q.ans;
                  return (
                    <button
                      key={`${opt}-${oi}`}
                      className={`option-btn ${isSelected ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                      onClick={() => !submitted && setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                    >
                      {String.fromCharCode(65 + oi)}. {opt}
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>

      {!submitted && (
        <button className="cta-btn" onClick={() => setSubmitted(true)}>
          Submit Mock ({Object.keys(answers).length}/{questions.length})
        </button>
      )}
    </section>
  );
}

export default function App() {
  const [syllabus, setSyllabus] = useState(localSyllabus);
  const [contentStatus, setContentStatus] = useState({ source: "local", message: "Built-in content active" });
  const [sourceForm, setSourceForm] = useState(() => getStoredContentSourceConfig());
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [reloadingContent, setReloadingContent] = useState(false);
  const [mode, setMode] = useState("notes");
  const [refreshKey, setRefreshKey] = useState(0);
  const [mockDifficulty, setMockDifficulty] = useState("medium");
  const [mockPart, setMockPart] = useState("full");
  const [selectingDifficulty, setSelectingDifficulty] = useState(false);
  const [simpleMode, setSimpleMode] = useState(true);
  const [easyNotesMode, setEasyNotesMode] = useState(true);
  const [studentMode, setStudentMode] = useState(true);
  const [topicProgress, setTopicProgress] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(TOPIC_PROGRESS_KEY) || "{}");
    } catch {
      return {};
    }
  });
  const [mistakeNotebook, setMistakeNotebook] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(MISTAKE_NOTEBOOK_KEY) || "[]");
    } catch {
      return [];
    }
  });
  const [focusTopicIndex, setFocusTopicIndex] = useState(null);
  const [quickDrillCount, setQuickDrillCount] = useState(12);
  const [showTodayPlan, setShowTodayPlan] = useState(false);
  const [studyStats, setStudyStats] = useState(() => {
    try {
      const saved = localStorage.getItem(STUDY_STATS_KEY);
      return saved
        ? JSON.parse(saved)
        : { visitedSubjects: [], practiceBest: 0, mockBest: 0, mockAttempts: 0 };
    } catch {
      return { visitedSubjects: [], practiceBest: 0, mockBest: 0, mockAttempts: 0 };
    }
  });

  const reloadContent = useCallback(async () => {
    setReloadingContent(true);
    setContentStatus({ source: "loading", message: "Loading internet content..." });

    try {
      const result = await loadSyllabusContent();
      setSyllabus(result.data);
      setContentStatus({
        source: result.source,
        message:
          result.source === "github" || result.source === "api" || result.source === "cms"
            ? `${result.sourceLabel || "Internet content"} loaded`
            : result.source === "cache"
              ? "Cached internet content loaded"
              : result.source === "legacy"
                ? `${result.sourceLabel || "Remote content"} loaded`
                : "Built-in content active",
      });
    } catch {
      setSyllabus(localSyllabus);
      setContentStatus({ source: "local", message: "Built-in content active" });
    } finally {
      setReloadingContent(false);
    }
  }, []);

  useEffect(() => {
    reloadContent();
  }, [reloadContent]);

  const subjectEntries = useMemo(() => Object.entries(syllabus), [syllabus]);
  const [subjectKey, setSubjectKey] = useState(subjectEntries[0]?.[0] || Object.keys(localSyllabus)[0]);
  const coverage = useMemo(() => getCoverage(syllabus), [syllabus]);

  useEffect(() => {
    localStorage.setItem(STUDY_STATS_KEY, JSON.stringify(studyStats));
  }, [studyStats]);

  useEffect(() => {
    localStorage.setItem(TOPIC_PROGRESS_KEY, JSON.stringify(topicProgress));
  }, [topicProgress]);

  useEffect(() => {
    localStorage.setItem(MISTAKE_NOTEBOOK_KEY, JSON.stringify(mistakeNotebook));
  }, [mistakeNotebook]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(APP_PREFS_KEY) || "{}");
      if (typeof saved.simpleMode === "boolean") setSimpleMode(saved.simpleMode);
      if (typeof saved.easyNotesMode === "boolean") setEasyNotesMode(saved.easyNotesMode);
      if (typeof saved.studentMode === "boolean") setStudentMode(saved.studentMode);
    } catch {
      // Ignore invalid saved preferences.
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(
      APP_PREFS_KEY,
      JSON.stringify({ simpleMode, easyNotesMode, studentMode })
    );
  }, [simpleMode, easyNotesMode, studentMode]);

  useEffect(() => {
    if (!subjectEntries.some(([key]) => key === subjectKey) && subjectEntries[0]) {
      setSubjectKey(subjectEntries[0][0]);
    }
  }, [subjectEntries, subjectKey]);

  const handleMockClick = useCallback(() => {
    if (mode !== "mock") setSelectingDifficulty(true);
  }, [mode]);

  const handleSaveSourceConfig = () => {
    saveContentSourceConfig(sourceForm);
    reloadContent();
  };

  const handleClearSourceConfig = () => {
    clearContentSourceConfig();
    const cleared = getStoredContentSourceConfig();
    setSourceForm(cleared);
    reloadContent();
  };

  const startMock = (difficulty, part = mockPart) => {
    setMockPart(part);
    setMockDifficulty(difficulty);
    setMode("mock");
    setSelectingDifficulty(false);
    setRefreshKey((k) => k + 1);
  };

  const handleQuickStart = useCallback(() => {
    setMockPart("full");
    setMode("mock");
    setSelectingDifficulty(true);
    setRefreshKey((k) => k + 1);
  }, []);

  const markSubjectVisited = useCallback((key) => {
    setStudyStats((prev) => {
      if (prev.visitedSubjects.includes(key)) return prev;
      return { ...prev, visitedSubjects: [...prev.visitedSubjects, key] };
    });
  }, []);

  const handleMobileSubjectPick = useCallback((key) => {
    setSubjectKey(key);
    setFocusTopicIndex(null);
    setMode("notes");
    setSelectingDifficulty(false);
    markSubjectVisited(key);
  }, [markSubjectVisited]);

  const appendMistakes = useCallback((wrongQuestions = []) => {
    if (!wrongQuestions.length) return;
    const stamped = wrongQuestions.map((m) => ({
      ...m,
      at: new Date().toISOString(),
      id: `${m.subjectKey || m.subject}-${m.question}`,
    }));
    setMistakeNotebook((prev) => {
      const merged = [...stamped, ...prev];
      return merged.slice(0, 200);
    });
  }, []);

  const handlePracticeComplete = useCallback(({ score, total, subjectKey, wrongQuestions }) => {
    const pct = Math.round((score / total) * 100);
    setStudyStats((prev) => ({
      ...prev,
      practiceBest: Math.max(prev.practiceBest || 0, pct),
      visitedSubjects: prev.visitedSubjects.includes(subjectKey)
        ? prev.visitedSubjects
        : [...prev.visitedSubjects, subjectKey],
    }));
    appendMistakes(wrongQuestions);
  }, [appendMistakes]);

  const handleMockComplete = useCallback(({ score, total, wrongQuestions }) => {
    const pct = Math.round((score / total) * 100);
    setStudyStats((prev) => ({
      ...prev,
      mockBest: Math.max(prev.mockBest || 0, pct),
      mockAttempts: (prev.mockAttempts || 0) + 1,
    }));
    appendMistakes(wrongQuestions);
  }, [appendMistakes]);

  const handleTopicStatusChange = useCallback((subject, topic, status) => {
    setTopicProgress((prev) => ({
      ...prev,
      [subject]: {
        ...(prev[subject] || {}),
        [topic]: status,
      },
    }));
  }, []);

  const mobileStats = useMemo(() => {
    const totalSubjects = Math.max(1, subjectEntries.length);
    return {
      syllabusCompletion: Math.round(((studyStats.visitedSubjects?.length || 0) / totalSubjects) * 100),
      mockScore: studyStats.mockBest || 0,
      practiceScore: studyStats.practiceBest || 0,
      mockAttempts: studyStats.mockAttempts || 0,
    };
  }, [studyStats, subjectEntries.length]);

  const handleStartMathPractice = useCallback(() => {
    setSubjectKey("mathematics");
    setFocusTopicIndex(null);
    setMode("mcqs");
    setSelectingDifficulty(false);
    setQuickDrillCount(12);
    setRefreshKey((k) => k + 1);
  }, []);

  const todayPlan = useMemo(() => {
    const weak = [];
    const inProgress = [];
    subjectEntries.forEach(([key, subject]) => {
      subject.notes.forEach((n, idx) => {
        const status = topicProgress?.[key]?.[n.topic] || "not-started";
        const record = { subjectKey: key, subjectLabel: subject.label, topic: n.topic, idx, status };
        if (status === "weak") weak.push(record);
        else if (status === "in-progress") inProgress.push(record);
      });
    });
    const firstNotStarted = subjectEntries
      .flatMap(([key, subject]) => subject.notes.map((n, idx) => ({ subjectKey: key, subjectLabel: subject.label, topic: n.topic, idx })))
      .find((r) => !topicProgress?.[r.subjectKey]?.[r.topic]);
    return weak[0] || inProgress[0] || firstNotStarted || null;
  }, [subjectEntries, topicProgress]);

  const startTodayTopic = useCallback(() => {
    if (!todayPlan) return;
    setSubjectKey(todayPlan.subjectKey);
    setFocusTopicIndex(todayPlan.idx);
    setMode("notes");
    setSelectingDifficulty(false);
    markSubjectVisited(todayPlan.subjectKey);
  }, [todayPlan, markSubjectVisited]);

  const startQuickDrill = useCallback(() => {
    const targetSubject = todayPlan?.subjectKey || "mathematics";
    setSubjectKey(targetSubject);
    setFocusTopicIndex(null);
    setMode("mcqs");
    setQuickDrillCount(10);
    setSelectingDifficulty(false);
    setRefreshKey((k) => k + 1);
  }, [todayPlan]);

  const startMiniMock = useCallback(() => {
    setMockPart("full");
    setMode("mock");
    setMockDifficulty("mini");
    setSelectingDifficulty(false);
    setRefreshKey((k) => k + 1);
  }, []);

  const retryLatestMistake = useCallback(() => {
    if (!mistakeNotebook.length) return;
    const target = mistakeNotebook[0];
    setSubjectKey(target.subjectKey || "mathematics");
    setFocusTopicIndex(null);
    setMode("mcqs");
    setQuickDrillCount(10);
    setSelectingDifficulty(false);
    setRefreshKey((k) => k + 1);
  }, [mistakeNotebook]);

  const appContent = (
    <div className="learning-stage">
      {!studentMode && (
        <section className="panel source-config-panel">
          <div className="panel-head">
            <h2>Content Sources</h2>
            <p>Configure GitHub JSON, API, or CMS endpoints. The app will try them in order and fall back safely.</p>
          </div>

          <button className="switch-btn" onClick={() => setSourcePanelOpen((prev) => !prev)}>
            {sourcePanelOpen ? "Hide source settings" : "Show source settings"}
          </button>

          {sourcePanelOpen && (
            <div className="source-config-grid">
              <label>
                <span>GitHub JSON URL</span>
                <input
                  type="url"
                  placeholder="https://raw.githubusercontent.com/.../content.json"
                  value={sourceForm.githubUrl}
                  onChange={(e) => setSourceForm((prev) => ({ ...prev, githubUrl: e.target.value }))}
                />
              </label>
              <label>
                <span>API URL</span>
                <input
                  type="url"
                  placeholder="https://api.example.com/content"
                  value={sourceForm.apiUrl}
                  onChange={(e) => setSourceForm((prev) => ({ ...prev, apiUrl: e.target.value }))}
                />
              </label>
              <label>
                <span>CMS URL</span>
                <input
                  type="url"
                  placeholder="https://cms.example.com/api/content"
                  value={sourceForm.cmsUrl}
                  onChange={(e) => setSourceForm((prev) => ({ ...prev, cmsUrl: e.target.value }))}
                />
              </label>
              <label>
                <span>Legacy URL</span>
                <input
                  type="url"
                  placeholder="https://example.com/content.json"
                  value={sourceForm.legacyUrl}
                  onChange={(e) => setSourceForm((prev) => ({ ...prev, legacyUrl: e.target.value }))}
                />
              </label>
            </div>
          )}

          <div className="source-config-actions">
            <button className="cta-btn" onClick={handleSaveSourceConfig} disabled={reloadingContent}>
              {reloadingContent ? "Reloading..." : "Save and Reload"}
            </button>
            <button className="switch-btn" onClick={handleClearSourceConfig} disabled={reloadingContent}>
              Reset to environment defaults
            </button>
          </div>
        </section>
      )}

      <section className="content-toolbar panel">
        <div>
          <h2>Dynamic Learning Feed</h2>
          <p>
            Content source: {contentStatus.message}. Simple English is {simpleMode ? "on" : "off"}.
          </p>
        </div>
        <div className="toolbar-actions">
          <button className={`switch-btn ${simpleMode ? "active" : ""}`} onClick={() => setSimpleMode((prev) => !prev)}>
            {simpleMode ? "Simple English On" : "Simple English Off"}
          </button>
          <button className={`switch-btn ${easyNotesMode ? "active" : ""}`} onClick={() => setEasyNotesMode((prev) => !prev)}>
            {easyNotesMode ? "Easy Notes On" : "Easy Notes Off"}
          </button>
          <button className={`switch-btn ${studentMode ? "active" : ""}`} onClick={() => setStudentMode((prev) => !prev)}>
            {studentMode ? "Student Mode" : "Advanced Mode"}
          </button>
          <button className="switch-btn" onClick={() => setShowTodayPlan((prev) => !prev)}>
            {showTodayPlan ? "Hide Today Plan" : "Today Plan"}
          </button>
        </div>
      </section>

      {showTodayPlan && (
        <section className="panel">
          <div className="panel-head">
            <h2>Today's Plan</h2>
            <p>Follow this order: weakest concept to quick drill to mini mock.</p>
          </div>
          <div className="today-plan-grid">
            <article>
              <h4>1. Start Weakest Topic</h4>
              <p>{todayPlan ? `${todayPlan.subjectLabel}: ${todayPlan.topic}` : "All topics are fresh. Start any subject."}</p>
              <button className="switch-btn" onClick={startTodayTopic}>Open Topic</button>
            </article>
            <article>
              <h4>2. 10-MCQ Quick Drill</h4>
              <p>Timed micro-practice for retention and speed.</p>
              <button className="switch-btn" onClick={startQuickDrill}>Start Drill</button>
            </article>
            <article>
              <h4>3. Mini Mock</h4>
              <p>30 mixed questions in 25 minutes with no negative marking.</p>
              <button className="switch-btn" onClick={startMiniMock}>Start Mini Mock</button>
            </article>
          </div>
        </section>
      )}

      <MobileRuntimeHub
        coverage={coverage}
        stats={mobileStats}
        onQuickStart={handleQuickStart}
        onPickSubject={handleMobileSubjectPick}
        onStartPractice={handleStartMathPractice}
      />

      <section className="flow-banner">
        <article>
          <span>01</span>
          <h4>Learn</h4>
          <p>Understand the method through structured topic notes.</p>
        </article>
        <article>
          <span>02</span>
          <h4>Practice</h4>
          <p>Apply knowledge with quick MCQ drills and feedback.</p>
        </article>
        <article>
          <span>03</span>
          <h4>Test</h4>
          <p>Measure performance in time-bound mixed mocks.</p>
        </article>
      </section>

      <section className="dashboard-metrics">
        <div>
          <p>Total Subjects</p>
          <strong>{coverage.subjects}</strong>
        </div>
        <div>
          <p>Learning Modules</p>
          <strong>{coverage.topics}</strong>
        </div>
        <div>
          <p>Practice Questions</p>
          <strong>{coverage.mcqs}+</strong>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Mistake Notebook</h2>
          <p>Your recent wrong attempts are saved here for focused revision.</p>
        </div>
        <div className="mistake-actions">
          <button className="switch-btn" onClick={retryLatestMistake} disabled={!mistakeNotebook.length}>Retry Latest Weak Area</button>
          <button className="switch-btn" onClick={() => setMistakeNotebook([])} disabled={!mistakeNotebook.length}>Clear Notebook</button>
        </div>
        <div className="mistake-list">
          {mistakeNotebook.slice(0, 8).map((item, idx) => (
            <article className="mistake-item" key={`${item.id}-${idx}-${item.at}`}>
              <h4>{item.subject}</h4>
              <p>{item.question}</p>
              <p><strong>Your answer:</strong> {item.chosen}</p>
              <p><strong>Correct:</strong> {item.correct}</p>
            </article>
          ))}
          {!mistakeNotebook.length && <p className="muted-text">No mistakes yet. Attempt quizzes to build your revision notebook.</p>}
        </div>
      </section>

      <div className="content-grid">
        <SubjectRail
          subjectEntries={subjectEntries}
          subjectKey={subjectKey}
          setSubjectKey={(k) => {
            setSubjectKey(k);
            setFocusTopicIndex(null);
            markSubjectVisited(k);
            if (mode !== "notes") setRefreshKey((x) => x + 1);
          }}
          locked={mode === "mock" || selectingDifficulty}
        />

        <main className="content-zone">
          {selectingDifficulty && (
            <section className="panel">
              <div className="panel-head">
                <h2>Select Test Difficulty</h2>
                <p>Pick paper type first, then choose your pace. No negative marking is applied.</p>
              </div>
              <div className="part-selector-grid">
                <button className={`part-btn ${mockPart === "full" ? "active" : ""}`} onClick={() => setMockPart("full")}>Full Paper<br /><span>100 MCQs</span></button>
                <button className={`part-btn ${mockPart === "general" ? "active" : ""}`} onClick={() => setMockPart("general")}>General Part<br /><span>40 MCQs</span></button>
                <button className={`part-btn ${mockPart === "science" ? "active" : ""}`} onClick={() => setMockPart("science")}>Science Part<br /><span>60 MCQs</span></button>
              </div>
              <div className="difficulty-grid">
                <button className="difficulty easy" onClick={() => startMock("easy", mockPart)}>Easy<br /><span>{distributionTotal(MOCK_PART_DISTRIBUTIONS[mockPart])} Qs / {Math.round(distributionTotal(MOCK_PART_DISTRIBUTIONS[mockPart]) * 1.1)} min</span></button>
                <button className="difficulty medium" onClick={() => startMock("medium", mockPart)}>Medium<br /><span>{distributionTotal(MOCK_PART_DISTRIBUTIONS[mockPart])} Qs / {distributionTotal(MOCK_PART_DISTRIBUTIONS[mockPart])} min</span></button>
                <button className="difficulty hard" onClick={() => startMock("hard", mockPart)}>Hard<br /><span>{distributionTotal(MOCK_PART_DISTRIBUTIONS[mockPart])} Qs / {Math.max(20, Math.round(distributionTotal(MOCK_PART_DISTRIBUTIONS[mockPart]) * 0.9))} min</span></button>
              </div>
            </section>
          )}

          {!selectingDifficulty && mode === "notes" && (
            <NotesView
              subjectKey={subjectKey}
              syllabus={syllabus}
              simpleMode={simpleMode}
              easyNotesMode={easyNotesMode}
              topicProgress={topicProgress}
              onTopicStatusChange={handleTopicStatusChange}
              focusTopicIndex={focusTopicIndex}
            />
          )}
          {!selectingDifficulty && mode === "mcqs" && (
            <MCQView
              key={`${subjectKey}-${refreshKey}-${quickDrillCount}`}
              subjectKey={subjectKey}
              syllabus={syllabus}
              onComplete={handlePracticeComplete}
              questionCount={quickDrillCount}
            />
          )}
          {!selectingDifficulty && mode === "mock" && (
            <MockTest
              key={refreshKey}
              difficulty={mockDifficulty}
              part={mockPart}
              syllabus={syllabus}
              onComplete={handleMockComplete}
            />
          )}
        </main>
      </div>
    </div>
  );

  return (
    <Layout
      mode={mode}
      onModeChange={(nextMode) => {
        setMode(nextMode);
        setSelectingDifficulty(false);
        if (nextMode === "mcqs") setQuickDrillCount(12);
        if (nextMode !== "notes") setFocusTopicIndex(null);
        if (nextMode !== "notes") setRefreshKey((k) => k + 1);
      }}
      onMockClick={handleMockClick}
      onQuickStart={handleQuickStart}
    >
      {appContent}
    </Layout>
  );
}
