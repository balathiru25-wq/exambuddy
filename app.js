/* ===========================
   ExamBuddy AI — app logic
   =========================== */

let uploadedText = '';
let currentTab = 'paste';
let progressInterval = null;
let progressValue = 0;

const loadingMessages = [
  'Reading your notes...',
  'Finding what actually matters...',
  'Predicting exam questions...',
  'Writing model answers...',
  'Almost done...'
];

/* ---- TAB SWITCHING ---- */

function switchTab(tab) {
  currentTab = tab;
  document.getElementById('tab-paste').classList.toggle('active', tab === 'paste');
  document.getElementById('tab-upload').classList.toggle('active', tab === 'upload');
  document.getElementById('paste-panel').style.display = tab === 'paste' ? 'block' : 'none';
  document.getElementById('upload-panel').style.display = tab === 'upload' ? 'block' : 'none';
  document.getElementById('results').classList.remove('visible');
  document.getElementById('loading-bar').classList.remove('visible');
}

/* ---- FILE UPLOAD ---- */

function handleFile(e) {
  const file = e.target.files[0];
  if (!file) return;

  document.getElementById('file-name-label').textContent = file.name;
  document.getElementById('file-picked').style.display = 'flex';
  document.getElementById('gen-btn-2').disabled = false;

  const reader = new FileReader();
  reader.onload = (ev) => { uploadedText = ev.target.result; };
  reader.readAsText(file);
}

/* ---- PROGRESS BAR ---- */

function startProgress() {
  progressValue = 0;
  const fill = document.getElementById('progress-fill');
  fill.style.width = '0%';

  let msgIdx = 0;
  document.getElementById('loading-text').textContent = loadingMessages[0];

  progressInterval = setInterval(() => {
    progressValue = Math.min(progressValue + Math.random() * 8, 88);
    fill.style.width = progressValue + '%';

    if (Math.random() > 0.7) {
      msgIdx = (msgIdx + 1) % loadingMessages.length;
      document.getElementById('loading-text').textContent = loadingMessages[msgIdx];
    }
  }, 400);
}

function stopProgress() {
  clearInterval(progressInterval);
  document.getElementById('progress-fill').style.width = '100%';
}

/* ---- MAIN GENERATE FUNCTION ---- */

async function generate() {
  const notes = currentTab === 'paste'
    ? document.getElementById('notes-input').value.trim()
    : uploadedText;

  if (!notes) {
    alert('Please add your notes first!');
    return;
  }

  const examType  = document.getElementById(currentTab === 'paste' ? 'exam-type'       : 'exam-type-2').value;
  const difficulty = currentTab === 'paste' ? document.getElementById('difficulty').value : 'medium';
  const numQ      = parseInt(document.getElementById(currentTab === 'paste' ? 'num-questions' : 'num-questions-2').value);

  /* Reset UI */
  document.getElementById('results').classList.remove('visible');
  document.getElementById('loading-bar').classList.add('visible');
  document.getElementById('gen-btn').disabled   = true;
  document.getElementById('gen-btn-2').disabled = true;
  startProgress();

  const prompt = `You are ExamBuddy, a friendly last-minute exam prep AI for students. A student shared their notes below.

Exam type: ${examType}
Question difficulty: ${difficulty}
Number of questions to predict: ${numQ}

Your tasks:
1. Write a CONCISE summary of the most important points (6-8 bullets, plain simple language, no jargon — like a smart friend explaining).
2. Predict exactly ${numQ} exam questions very likely to appear. Give each a short model answer (2-4 sentences, easy to memorise fast). Mark priority: "high", "medium", or "low" based on how likely it is to appear in the exam.

Respond ONLY with valid JSON in this exact format — no markdown, no extra text:
{
  "summary": ["point one", "point two", "point three"],
  "questions": [
    {"q": "Question?", "a": "Model answer.", "priority": "high"},
    {"q": "Question?", "a": "Model answer.", "priority": "medium"}
  ]
}

Student notes:
${notes.slice(0, 4000)}`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1500,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    const data  = await res.json();
    const raw   = data.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const clean = raw.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);

    stopProgress();
    setTimeout(() => {
      document.getElementById('loading-bar').classList.remove('visible');
      renderResults(parsed);
    }, 400);

  } catch (err) {
    stopProgress();
    document.getElementById('loading-bar').classList.remove('visible');
    alert('Something went wrong. Please try again!');
    console.error(err);
  } finally {
    document.getElementById('gen-btn').disabled   = false;
    document.getElementById('gen-btn-2').disabled = false;
  }
}

/* ---- RENDER RESULTS ---- */

function renderResults(data) {
  /* Summary */
  const summaryList = document.getElementById('summary-list');
  summaryList.innerHTML = '';

  const points = Array.isArray(data.summary)
    ? data.summary
    : data.summary.split('\n').filter(l => l.trim());

  points.forEach((point, i) => {
    const li = document.createElement('li');
    li.style.animationDelay = (i * 0.07) + 's';
    li.innerHTML = `<div class="bullet"></div><span>${point.replace(/^[-•]\s*/, '')}</span>`;
    summaryList.appendChild(li);
  });

  /* Questions */
  const qList = document.getElementById('questions-list');
  qList.innerHTML = '';

  data.questions.forEach((q, i) => {
    const p = q.priority || 'medium';
    const badgeClass = p === 'high' ? 'badge-high' : p === 'medium' ? 'badge-med' : 'badge-low';
    const badgeText  = p === 'high' ? '🔴 High chance' : p === 'medium' ? '🟡 Medium' : '🟢 Might appear';

    const card = document.createElement('div');
    card.className = 'q-card';
    card.style.animationDelay = (i * 0.08) + 's';
    card.innerHTML = `
      <div class="q-top">
        <div class="q-num">Q${i + 1}</div>
        <div class="q-text">${q.q}</div>
        <div class="priority-badge ${badgeClass}">${badgeText}</div>
      </div>
      <div class="q-footer">
        <button class="show-ans-btn" onclick="toggleAnswer(this)">Show answer ↓</button>
      </div>
      <div class="q-answer">${q.a}</div>
    `;
    qList.appendChild(card);
  });

  document.getElementById('results').classList.add('visible');
  document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---- TOGGLE ANSWER ---- */

function toggleAnswer(btn) {
  const card = btn.closest('.q-card');
  const ans  = card.querySelector('.q-answer');
  const visible = ans.classList.toggle('visible');
  btn.textContent = visible ? 'Hide answer ↑' : 'Show answer ↓';
}

/* ---- RESET ---- */

function resetApp() {
  document.getElementById('results').classList.remove('visible');
  document.getElementById('notes-input').value = '';
  uploadedText = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
