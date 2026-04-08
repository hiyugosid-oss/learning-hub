export default function Header({ mode, onModeChange, onMockClick }) {
  const modes = [
    { id: "notes", label: "Learn" },
    { id: "mcqs", label: "Practice" },
    { id: "mock", label: "Test" },
  ];

  return (
    <header className="hero-header">
      <div className="hero-overlay" />
      <div className="hero-inner">
        <div className="hero-top">
          <div>
            <p className="hero-kicker">JST Master Studio</p>
            <h1>Build Skill. Solve Fast. Score High.</h1>
            <p className="hero-subtitle">
              A complete prep cockpit designed for concept clarity, intense practice, and exam-ready performance.
            </p>
          </div>
          <div className="hero-chip">Adaptive Learning Flow Active</div>
        </div>

        <nav className="hero-nav" aria-label="Primary navigation">
          {modes.map((m) => (
            <button
              key={m.id}
              className={`hero-nav-btn ${mode === m.id ? "active" : ""}`}
              onClick={() => {
                if (m.id === "mock") {
                  onMockClick();
                  return;
                }
                onModeChange(m.id);
              }}
            >
              {m.label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}
