// BrightPath frontend. The Worker URL lives in config.js.
const $ = (id) => document.getElementById(id);
const make = (tag, text = '', className = '') => {
  const el = document.createElement(tag);
  el.textContent = text; // textContent never runs HTML, which prevents XSS
  if (className) el.className = className;
  return el;
};
const settings = () => ({ language: $('languageSelect').value, level: $('levelSelect').value });
const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const load = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 3000);
}

/* ---------- API ---------- */
async function callApi(path, payload) {
  if (!/^https?:\/\//.test(API_BASE)) throw new Error('BrightPath is not connected yet. Ask the site owner to set the Worker URL in config.js.');
  let response;
  try {
    response = await fetch(API_BASE.replace(/\/$/, '') + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000)
    });
  } catch (error) {
    throw new Error(error.name === 'TimeoutError' ? 'That took too long. Please try again.' : 'Could not reach BrightPath. Check your internet and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Something went wrong (error ${response.status}).`);
  return data;
}

function errorBox(message, retry) {
  const box = make('div', message, 'error');
  const button = make('button', 'Try again');
  button.type = 'button';
  button.addEventListener('click', () => { box.remove(); retry(); });
  box.append(document.createElement('br'), button);
  return box;
}

// Shows simple headings, bullets and **bold** from the AI without using innerHTML.
function formatText(target, text) {
  target.textContent = '';
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const heading = line.match(/^#{1,4}\s+(.*)/);
    const bullet = line.match(/^\s*[*-]\s+(.*)/);
    const el = make(heading ? 'h3' : 'p');
    const content = heading ? heading[1] : bullet ? '• ' + bullet[1] : line;
    content.split(/\*\*(.+?)\*\*/).forEach((part, i) => el.append(i % 2 ? make('strong', part) : part));
    target.append(el);
  }
}

/* ---------- Navigation and theme ---------- */
const views = ['home', 'learn', 'quiz', 'notes'];
function showView() {
  const name = location.hash.slice(1);
  if (name === 'main') return;
  const view = views.includes(name) ? name : 'home';
  views.forEach((v) => { $(v).hidden = v !== view; });
  $('settings').hidden = view === 'home';
  document.querySelectorAll('nav a').forEach((a) => a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  window.scrollTo(0, 0);
}
addEventListener('hashchange', showView);

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('themeButton').textContent = theme === 'dark' ? '☀️ Light' : '🌙 Dark';
}
$('themeButton').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  save('bp-theme', theme);
});

['languageSelect', 'levelSelect'].forEach((id) => {
  const saved = load('bp-' + id);
  if (saved) $(id).value = saved;
  $(id).addEventListener('change', () => save('bp-' + id, $(id).value));
});

/* ---------- Chat ---------- */
let busy = false;
let chatId = 0; // changes on "New chat" so late answers are ignored

function addMessage(text, kind = '') {
  const el = make('div', text, 'msg ' + kind);
  $('chatMessages').append(el);
  el.scrollIntoView({ block: 'nearest' });
  return el;
}
function setBusy(value) {
  busy = value;
  $('sendButton').disabled = value;
  $('sendButton').textContent = value ? 'Thinking…' : 'Send';
}
async function askApi(question, options) {
  const id = chatId;
  setBusy(true);
  const reply = addMessage('Thinking', 'loading');
  try {
    const data = await callApi('/api/chat', { question, ...options });
    if (id !== chatId) return;
    if (!data.answer) throw new Error('No answer came back. Please try again.');
    reply.className = 'msg';
    reply.style.whiteSpace = 'normal';
    formatText(reply, data.answer);
    reply.scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (id !== chatId) return;
    reply.remove();
    $('chatMessages').append(errorBox(error.message, () => { if (!busy) askApi(question, options); }));
  } finally {
    if (id === chatId) setBusy(false);
  }
}
function sendQuestion(text) {
  const question = text.trim();
  if (!question) return;
  if (busy) return toast('Please wait for the current answer.');
  addMessage(question, 'user');
  $('questionInput').value = '';
  $('charCount').textContent = '0 / 1200';
  askApi(question, settings());
}
function newChat() {
  chatId += 1;
  setBusy(false);
  $('chatMessages').textContent = '';
  addMessage('Hi! Ask me any school question and I’ll explain it step by step.');
}
$('chatForm').addEventListener('submit', (e) => { e.preventDefault(); sendQuestion($('questionInput').value); });
$('questionInput').addEventListener('input', (e) => { $('charCount').textContent = `${e.target.value.length} / 1200`; });
$('questionInput').addEventListener('keydown', (e) => {
  // isComposing: don't send while a Hindi or Marathi keyboard is still composing
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('chatForm').requestSubmit(); }
});
$('clearChat').addEventListener('click', () => { newChat(); $('questionInput').focus(); });
document.querySelectorAll('[data-prompt]').forEach((button) => button.addEventListener('click', () => {
  location.hash = 'learn';
  sendQuestion(button.dataset.prompt);
}));

/* ---------- Quiz and notes ---------- */
function setupTool(kind, loadingText, render) {
  const form = $(kind + 'Form');
  const area = $(kind + 'Area');
  const button = form.querySelector('button');
  async function run(payload) {
    button.disabled = true;
    area.replaceChildren(make('p', loadingText, 'loading'));
    try {
      const data = await callApi('/api/' + kind, payload);
      area.replaceChildren(render(data));
      toast(kind === 'quiz' ? 'Your quiz is ready!' : 'Your notes are ready!');
    } catch (error) {
      area.replaceChildren(errorBox(error.message, () => run(payload)));
    } finally {
      button.disabled = false;
    }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const topic = $(kind + 'Topic').value.trim();
    if (!topic) return toast('Please type a topic first.');
    if (!button.disabled) run({ topic, ...settings() });
  });
}

function parseQuiz(data) {
  if (Array.isArray(data.quiz)) return data.quiz;
  const raw = (data.content || data.answer || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : parsed.questions; } catch { return null; }
}

function renderQuiz(data) {
  const questions = parseQuiz(data);
  if (!questions?.length || questions.some((q) => !Array.isArray(q.options))) throw new Error('The quiz came back in an unexpected format. Please try again.');
  const panel = make('div', '', 'card result');
  const score = make('p', `0 of ${questions.length} answered`);
  let answered = 0;
  let correct = 0;
  questions.forEach((q, index) => {
    const block = make('fieldset', '', 'q');
    block.append(make('legend', `${index + 1}. ${q.question}`));
    const buttons = q.options.map((option, i) => {
      const button = make('button', `${String.fromCharCode(65 + i)}. ${option}`);
      button.type = 'button';
      button.addEventListener('click', () => {
        const right = i === Number(q.answer);
        answered += 1;
        correct += right ? 1 : 0;
        buttons.forEach((b) => { b.disabled = true; });
        buttons[Number(q.answer)]?.classList.add('correct');
        buttons[Number(q.answer)]?.append(' ✔');
        if (!right) { button.classList.add('wrong'); button.append(' ✘'); }
        block.append(make('p', `${right ? 'Correct!' : 'Not quite.'} ${q.explanation || ''}`));
        score.textContent = answered === questions.length
          ? `Your score: ${correct} / ${questions.length}. ${correct === questions.length ? 'Brilliant!' : 'Read the explanations and keep practising.'}`
          : `${answered} of ${questions.length} answered, ${correct} correct`;
      });
      return button;
    });
    block.append(...buttons);
    panel.append(block);
  });
  const again = make('button', 'Retake this quiz');
  again.type = 'button';
  again.addEventListener('click', () => panel.replaceWith(renderQuiz(data)));
  score.setAttribute('role', 'status');
  panel.append(score, again);
  return panel;
}

function renderNotes(data) {
  const text = data.notes || data.answer;
  if (!text) throw new Error('No notes came back. Please try again.');
  const panel = make('div', '', 'card result');
  const content = make('div', '', 'msg');
  content.style.whiteSpace = 'normal';
  formatText(content, text);
  const copy = make('button', 'Copy notes');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); toast('Notes copied!'); }
    catch { toast('Copying is blocked here. Select the text and copy it.'); }
  });
  panel.append(content, copy);
  return panel;
}

setupTool('quiz', 'Creating your quiz', renderQuiz);
setupTool('notes', 'Writing your notes', renderNotes);
setTheme(document.documentElement.dataset.theme);
newChat();
showView();
