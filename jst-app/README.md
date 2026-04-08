
# JST - Exam Preparation Learning Platform

A comprehensive exam preparation learning platform built with React and Vite, featuring dynamic content loading, interactive practice modes, and a complete learning flow from notes to mock tests.

## Features

- **Three Learning Modes:**
  - **Learn**: Study mode with expandable topic notes and Wikipedia-enriched explanations
  - **Practice**: 12-question drills with instant feedback on MCQs
  - **Test**: Full-length mock exams with difficulty selection (Easy/Medium/Hard)

- **Dynamic Content System:**
  - Multi-source content loading (GitHub, REST API, CMS, Legacy endpoints)
  - Automatic fallback to cached content if remote sources fail
  - Runtime configuration panel to switch content sources without redeployment
  - localStorage-based caching for offline access

- **Advanced Features:**
  - Simple English mode: Automatically simplifies complex terminology for better comprehension
  - Wikipedia integration: Fetch topic explanations directly from Wikipedia
  - Responsive design: Fully optimized for desktop, tablet, and mobile (4+ breakpoints)
  - Persistent progress: Saves topic summaries and answers locally
  - No backend required: Runs entirely in the browser

## Technology Stack

- **Frontend:** React 19.2.4
- **Build Tool:** Vite 8.0.4
- **Styling:** Custom CSS with responsive design system
- **Fonts:** Google Fonts (Outfit, Sora)
- **API Integration:** Wikipedia API for topic explanations
- **Storage:** Browser localStorage for caching and persistence
- **Environment:** Node.js 16+ and npm 7+

## Project Structure

```
jst-app/
├── public/                 # Static assets
├── src/
│   ├── components/
│   │   ├── Header.jsx     # Hero header with navigation
│   │   ├── Layout.jsx     # Shell layout wrapper
│   │   └── Footer.jsx     # Footer section
│   ├── data/
│   │   ├── contentService.js    # Content loader, caching, text simplification
│   │   └── jstSyllabus.js       # Hard-coded fallback syllabus
│   ├── App.jsx            # Main app component with state management
│   ├── App.css            # App-specific styles
│   ├── index.css          # Design system and responsive layout
│   ├── main.jsx           # React entry point
│   ├── tailwind.config.js # Tailwind configuration
│   └── assets/            # Images and media
├── index.html             # HTML entry point
├── package.json           # Dependencies and scripts
├── vite.config.js         # Vite configuration
├── eslint.config.js       # ESLint configuration
└── README.md              # This file
```

## Subjects Covered

The platform includes comprehensive exam preparation for:

- **Biology** - Cell structure, genetics, photosynthesis, ecosystems
- **Chemistry** - Periodic table, chemical reactions, organic chemistry, atomic structure
- **Physics** - Mechanics, thermodynamics, waves, electricity, modern physics
- **General Science** - Interdisciplinary science topics, discoveries, health, nutrition, space
- **English** - Grammar, parts of speech, sentence structure, reading comprehension, tenses
- **Mathematics** - Algebra, geometry, trigonometry, statistics, calculus
- **Pakistan Studies** - History, geography, constitution, economy, independence movement

## Installation

### Prerequisites
- Node.js 16.0.0 or higher
- npm 7.0.0 or higher (or yarn/pnpm)

### Setup Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/jst-app.git
   cd jst-app
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start development server:**
   ```bash
   npm run dev
   ```
   The app will be available at `http://localhost:5173`

4. **(Optional) Configure remote content sources:**
   - Open the app in your browser
   - Scroll to the bottom and click "⚙️ Source Config"
   - Enter URLs for your content sources (see Configuration section below)
   - Click "Save Configuration" to persist settings

## Configuration

### Environment Variables

Create a `.env` file in the project root to configure content sources:

```env
# GitHub raw content URL (JSON file)
VITE_GITHUB_CONTENT_URL=https://raw.githubusercontent.com/yourusername/repo/main/syllabus.json

# REST API endpoint (should return subject data)
VITE_API_CONTENT_URL=https://api.example.com/syllabus

# CMS endpoint (should return array of subject records)
VITE_CMS_CONTENT_URL=https://cms.example.com/api/subjects

# Legacy fallback endpoint
VITE_CONTENT_URL=https://example.com/content/syllabus.json
```

### Content Format

Remote sources should return data in one of these formats:

**Format 1: Object with subject keys**
```json
{
  "Biology": {
    "label": "Biology",
    "emoji": "🧬",
    "notes": [
      {
        "topic": "Cell Structure",
        "points": ["Nucleus contains DNA", "Mitochondria produces ATP"]
      }
    ],
    "mcqs": [
      {
        "q": "What is the powerhouse of the cell?",
        "opts": ["Nucleus", "Mitochondria", "Ribosome", "Golgi"],
        "ans": 1
      }
    ]
  }
}
```

**Format 2: Array with subject objects**
```json
[
  {
    "label": "Biology",
    "emoji": "🧬",
    "notes": [...],
    "mcqs": [...]
  }
]
```

**Format 3: Wrapped in data/payload/content**
```json
{
  "data": {
    "Biology": {...}
  }
}
```

### Content Source Priority

The app automatically tries content sources in this order:
1. GitHub raw content URL (fastest, ideal for public repos)
2. REST API endpoint (good for dynamic content)
3. CMS endpoint (best for admin-managed content)
4. Legacy fallback URL
5. Cached content from previous sessions
6. Hard-coded local syllabus (always available)

## Building for Deployment

### Production Build

```bash
npm run build
```

This creates an optimized build in the `dist/` folder:
- JavaScript: ~255KB (gzipped 83.61KB)
- CSS: ~18.5KB (gzipped 4.88KB)

### Preview Production Build

```bash
npm run preview
```

## Deployment on Lovable

### Step 1: Prepare Your Repository

1. Create a GitHub repository for your project
2. Push your code to the main branch:
   ```bash
   git add .
   git commit -m "Initial commit: JST exam prep app"
   git push origin main
   ```

### Step 2: Configure Environment Variables

Before deployment, set up your content sources:

1. In your GitHub repository, create a public JSON file with your syllabus content
2. Or, set up a REST API endpoint that returns subject data
3. Note these URLs for the next step

### Step 3: Deploy to Lovable

1. **Visit Lovable Platform:**
   - Go to [lovable.dev](https://lovable.dev)
   - Sign in or create an account

2. **Create New Project:**
   - Click "New Project" or "Import from GitHub"
   - If importing from GitHub:
     - Select your jst-app repository
     - Choose the `main` branch
     - Click "Import"

3. **Configure Environment Variables:**
   - In Lovable dashboard, go to Settings → Environment Variables
   - Add the following variables:
     ```
     VITE_GITHUB_CONTENT_URL=https://raw.githubusercontent.com/yourusername/repo/main/syllabus.json
     VITE_API_CONTENT_URL=https://api.example.com/syllabus
     VITE_CMS_CONTENT_URL=https://cms.example.com/api/subjects
     VITE_CONTENT_URL=https://example.com/content/syllabus.json
     ```

4. **Deploy:**
   - Lovable will automatically detect package.json and Vite configuration
   - Click "Deploy" to build and deploy your app
   - You'll receive a live URL like `https://yourapp.lovable.app`

### Step 4: Post-Deployment Configuration

Once your app is live:

1. **Update Content Sources:**
   - If you haven't set environment variables, use the in-app Settings panel
   - Click "⚙️ Source Config" at the bottom of the app
   - Enter your content source URLs
   - Click "Save Configuration"

2. **Monitor Performance:**
   - Check Lovable's analytics dashboard
   - Monitor content load times and error rates
   - Adjust timeout values if needed for slow endpoints

3. **Scale Content:**
   - Add more subjects to your JSON/API
   - The app will automatically load and cache new content
   - No redeployment needed for content updates

## Usage Guide

### Learn Mode

1. Select a subject from the sidebar
2. Expandable topic cards appear with key points
3. Click "Explain" to see Wikipedia-powered topic explanation
4. Toggle "Simple English" for easier terminology on explanations

### Practice Mode

1. Select a subject to practice
2. Answer 12 MCQs with instant feedback
3. See which questions you got right/wrong
4. Topics are highlighted for review

### Test Mode

1. Choose exam difficulty (Easy/Medium/Hard)
2. Answer questions within the time limit
3. See results with correct answers highlighted
4. Review all questions at the end

### Offline Access

- Content and progress are saved to browser storage
- Once loaded, the app works without internet
- Previous sessions' content is available even if sources are offline

## Troubleshooting

### App loads but shows "No subjects found"

**Solution 1:** Check that at least one content source is accessible
- Open browser DevTools (F12)
- Go to Console tab
- Look for fetch errors
- Verify URLs in Settings panel

**Solution 2:** Add fallback content to Settings
- Click "⚙️ Source Config"
- Ensure at least one URL is configured
- Click "Save Configuration"
- Refresh the page

### Performance issues on mobile

**Solution:** Check localStorage usage
- Open Settings → Source Config
- If content is cached but app is slow, clear browser cache:
  - Settings → Privacy → Clear Site Data
  - Refresh the app

### Wikipedia explanations not loading

**Solution:** Wikipedia may be rate-limiting
- The app retries failed requests automatically
- If issues persist, check your internet connection
- Wikipedia API requires no authentication

### Content not updating after source URL change

**Solution:** Clear the content cache
- Open DevTools Console
- Run: `localStorage.removeItem('jst-content-cache-v2')`
- Refresh the page

## Performance Metrics

- **Initial Load:** ~2-4 seconds (depends on content source)
- **Content Cache Size:** ~50-200KB (subject to available storage)
- **Time to Interactive:** <3 seconds on modern connections
- **Bundle Size:** 255KB JS + 18.5KB CSS (uncompressed)
- **Supported Devices:** iOS 12+, Android 8+, all modern browsers

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers (iOS Safari 12+, Chrome Mobile 90+)

## Contributing

To improve content or add new features:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes
4. Test locally: `npm run dev`
5. Build for production: `npm run build`
6. Commit and push to your fork
7. Create a Pull Request

## License

MIT License - See LICENSE file for details

## Support

Having issues? Try these steps:

1. Check the Troubleshooting section above
2. Review browser console for error messages (F12)
3. Clear browser cache and localStorage
4. Ensure your content source URLs are publicly accessible
5. Verify internet connection
6. Test with the default hard-coded content first

## Roadmap

- [ ] User authentication for progress tracking
- [ ] Spaced repetition algorithm for MCQ review
- [ ] Custom question creation and sharing
- [ ] Mobile native apps (iOS/Android)
- [ ] Collaborative study groups
- [ ] AI-powered personalized learning paths
- [ ] Video lessons integration
- [ ] PDF export of notes and results

## Credits

- **Framework:** React 19
- **Build Tool:** Vite 8
- **Design:** Custom responsive CSS system
- **Content API:** Wikipedia API
- **Fonts:** Google Fonts

---

**Last Updated:** April 2026
**Version:** 1.0.0
**Status:** Production Ready
