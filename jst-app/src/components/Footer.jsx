export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-grid">
          <div>
            <h3>JST Exam Prep</h3>
            <p>
              Purpose-built learning experience with a structured pattern: Learn concepts, practice actively, then validate in timed mock environments.
            </p>
          </div>

          <div>
            <h3>Learning Pattern</h3>
            <ul>
              <li>Learn: topic-led guided notes</li>
              <li>Practice: immediate question application</li>
              <li>Test: timed full-length simulation</li>
            </ul>
          </div>

          <div>
            <h3>Coverage</h3>
            <ul>
              <li>10 core subjects</li>
              <li>80+ skill modules</li>
              <li>300+ MCQs and mock tests</li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {currentYear} JST Exam Prep</span>
          <span>Built for consistent score improvement</span>
        </div>
      </div>
    </footer>
  );
}
