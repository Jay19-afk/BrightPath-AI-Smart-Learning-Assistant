# BrightPath – AI Smart Learning Assistant

BrightPath is an AI-powered study helper for school students. Students can ask questions, practise with quizzes, and revise topics using short notes.

## 1. Project Overview and SDG 4

BrightPath supports **United Nations Sustainable Development Goal 4: Quality Education**.

Many students need extra explanations and practice outside the classroom. BrightPath helps by providing simple explanations, practice quizzes, and revision notes in English, Hindi, and Marathi.

BrightPath is a learning-support prototype. It is designed to support students and teachers, not replace teachers.

## 2. Features

- **AI Chat:** Students can ask questions and receive explanations in three styles: Simple, Normal, and Detailed.
- **Quiz Generator:** Creates a five-question quiz with multiple-choice answers, feedback, explanations, a score, and an option to retake the quiz.
- **Revision Notes:** Generates short notes about a topic and provides a copy button.
- **Language Options:** Supports AI-generated answers in English, Hindi, and Marathi.
- **Dark and Light Themes:** Students can switch between dark and light appearance.
- **Responsive Design:** The layout is designed for both mobile phones and desktop screens.
- **Error Handling:** The interface provides error handling and a retry option when a request fails.

## 3. Technology Stack

### Frontend

- HTML – page structure
- CSS – styling, themes, and responsive layout
- JavaScript – application logic and communication with the backend
- Google Fonts – Lexend font

### Backend and AI

- Cloudflare Workers – runs the backend API.
- Cloudflare Workers AI – provides the AI model used to generate responses.
- `backend/worker.js` – contains the backend logic for chat, quizzes, and revision notes.
- `wrangler.toml` – contains the Cloudflare Worker configuration.

The frontend is built with HTML, CSS, and JavaScript and does not require a frontend build step.

## 4. How the Application Works

BrightPath has two main parts:

1. **Frontend:** The website where students enter questions or topics, select a language and explanation style, and view the results.
2. **Backend:** A Cloudflare Worker receives requests from the website, sends them to Cloudflare Workers AI, and returns the generated result to the frontend.

The backend uses a Cloudflare Workers AI binding named `AI`. No AI API key is placed in the frontend code.

### Backend API Endpoints

The frontend sends POST requests containing JSON data to the following endpoints:

| Endpoint | Purpose | Request fields | Response |
|---|---|---|---|
| `/api/chat` | Answer a student's question | `question`, `language`, `level` | `answer` |
| `/api/quiz` | Generate a five-question quiz | `topic`, `language`, `level` | `quiz` |
| `/api/notes` | Generate revision notes | `topic`, `language`, `level` | `notes` |

For quizzes, each question includes answer options, the correct answer index, and an explanation. The correct answer index ranges from 0 to 3.

Errors are returned in an `error` field.

## 5. Project Folder Structure

```text
AI-Smart-Learning-Assistant/
│
├── index.html
├── style.css
├── script.js
├── config.js
├── README.md
│
├── backend/
│   └── worker.js
│
└── wrangler.toml
```

## 6. Configuration

The frontend uses `config.js` to identify the deployed Cloudflare Worker.

Set `API_BASE` to your deployed Worker URL. Do not add an API endpoint such as `/api/chat` to the end of this URL.

The Worker URL is public. Do not put passwords, account tokens, or private API keys in frontend files or in this repository.

The backend uses an allowed-origin list in `backend/worker.js`. Add the exact origin of each frontend environment to `ALLOWED_ORIGINS`.

For local VS Code Live Server development, the origin may be:

```text
http://127.0.0.1:5500
```

For a local Python HTTP server, it may be:

```text
http://localhost:8000
```

For GitHub Pages, use the website origin, for example:

```text
https://username.github.io
```

Replace `username` with the actual GitHub username. Do not include the repository path after the domain.

Origins must match exactly, including the protocol, hostname, and port.

## 7. Running the Project Locally

### Option A: VS Code Live Server

1. Open the project folder in Visual Studio Code.
2. Install or enable the Live Server extension.
3. Open `index.html`.
4. Right-click and select **Open with Live Server**.
5. The local website may open at:

```text
http://127.0.0.1:5500/index.html
```

6. Make sure `http://127.0.0.1:5500` is included in the Worker's `ALLOWED_ORIGINS` list.

### Option B: Python HTTP Server

1. Download or clone the project repository.
2. Check that `config.js` contains the correct Worker URL.
3. Make sure `http://localhost:8000` is included in the Worker's `ALLOWED_ORIGINS` list.
4. Open a terminal in the project folder.
5. Run:

```bash
python -m http.server 8000
```

6. Open `http://localhost:8000` in your browser.

Both methods use the deployed Cloudflare Worker as the backend.

## 8. Backend Deployment

The backend can be deployed using the Cloudflare dashboard or Wrangler.

Using Wrangler:

```bash
npx wrangler login
npx wrangler deploy
```

The Worker requires a Cloudflare Workers AI binding named exactly `AI`.

The deployed Worker provides the `/api/chat`, `/api/quiz`, and `/api/notes` endpoints.

Changes committed to GitHub do not automatically update the deployed Worker unless automatic deployment has been configured. Otherwise, deploy the updated Worker separately.

## 9. Frontend Deployment

The frontend can be hosted using GitHub Pages or Cloudflare Pages.

For GitHub Pages:

1. Upload the frontend files to a GitHub repository.
2. Open the repository's **Settings**.
3. Select **Pages**.
4. Under the build and deployment settings, select **Deploy from a branch**.
5. Select the `main` branch and the `/(root)` folder.
6. Save the settings.

After GitHub Pages provides the website address:

- Add the website's origin to `ALLOWED_ORIGINS` in `backend/worker.js`.
- Deploy the updated Worker again.
- Make sure `config.js` contains the correct deployed Worker URL.

## 10. Testing

The following features have been reported as tested with the deployed backend:

- [x] English AI chat
- [x] English quiz generation
- [x] English revision notes
- [x] Hindi output
- [x] Marathi output
- [x] All three explanation styles
- [ ] Testing on different browsers and mobile devices
- [ ] Screen-reader testing
- [ ] Testing the deployed frontend with the configured allowed origin

Only mark additional tests as complete after checking them.

## 11. Known Limitations

- AI-generated answers may sometimes be incorrect, so students should verify important information.
- The website interface text is currently in English; the language setting changes the language of AI-generated answers.
- Each chat question is sent separately, so the AI does not remember earlier questions in the conversation.
- Chat messages, quizzes, and notes are not saved after the page is reloaded.
- The prototype does not currently have student accounts or saved learning progress.
- The backend uses an allowed-origin list to restrict browser-based cross-origin access. Each frontend origin must be included in that list.
- CORS restrictions are not authentication and do not prevent all direct requests from scripts or other non-browser clients.
- Backend rate limiting has not yet been implemented.
- The application supports basic text formatting such as headings, bullet points, and bold text.

## 12. Future Improvements

Future versions of BrightPath could include:

- Student accounts and saved learning progress.
- Conversation history so students can ask follow-up questions.
- More language options and a translated website interface.
- More quiz topics and different difficulty levels.
- A mobile application.
- Backend security improvements, including rate limiting and additional abuse protection.
- Teacher tools for sharing learning materials and monitoring progress.

---

**Project Name:** BrightPath – AI Smart Learning Assistant  
**SDG:** SDG 4 – Quality Education  
**Project Type:** AI-powered educational web application prototype
