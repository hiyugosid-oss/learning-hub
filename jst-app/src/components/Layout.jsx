import Header from './Header';
import Footer from './Footer';

export default function Layout({ children, mode, onModeChange, onMockClick, onQuickStart }) {
  const mobileTabs = [
    { id: 'notes', label: 'Learn' },
    { id: 'mcqs', label: 'Practice' },
    { id: 'mock', label: 'Test' },
  ];

  return (
    <div className="site-shell">
      <div className="site-bg-orb orb-a" />
      <div className="site-bg-orb orb-b" />
      <Header mode={mode} onModeChange={onModeChange} onMockClick={onMockClick} />

      <main className="site-main">
        <div className="site-main-inner">
          {children}
        </div>
      </main>

      <button className="mobile-quick-fab" onClick={onQuickStart} aria-label="Quick Start">
        Quick Start
      </button>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {mobileTabs.map((tab) => (
          <button
            key={tab.id}
            className={`mobile-bottom-btn ${mode === tab.id ? 'active' : ''}`}
            onClick={() => {
              if (tab.id === 'mock') {
                onMockClick();
                return;
              }
              onModeChange(tab.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <Footer />
    </div>
  );
}
