(function () {
  'use strict';

  const LESSONS = window.LESSONS || [];
  const CURATED_DEEP_DIVE = window.CURATED_DEEP_DIVE || {};
  const ALL_WORDS = LESSONS.flatMap((l) => l.words);
  const WORD_BY_NO = new Map(ALL_WORDS.map((w) => [w.no, w]));
  const CATEGORIES = [
    'All',
    'Questions & Actions',
    'People, Food & Travel',
    'Opinions & Routines',
    'Changes & Society',
    'Rules & Comparisons',
    'Reading & Discussion',
    'Decisions & Work'
  ];

  const STORAGE_KEY = 'shobdoflow_state_v1';

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function defaultState() {
    return {
      mastered: [],
      starred: [],
      lastLessonId: 1,
      streak: 0,
      lastStudyDate: '',
      todayDate: todayStr(),
      todayCount: 0,
      dailyGoal: 20,
      speechRate: 0.9,
      showPron: true,
      darkMode: false,
      quizCorrectTotal: 0,
      quizAttemptTotal: 0,
      userSentences: {}
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const s = Object.assign(defaultState(), JSON.parse(raw));
      if (s.todayDate !== todayStr()) {
        // Check streak continuity
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
        if (s.lastStudyDate !== yStr && s.lastStudyDate !== todayStr()) {
          s.streak = 0;
        }
        s.todayDate = todayStr();
        s.todayCount = 0;
      }
      return s;
    } catch {
      return defaultState();
    }
  }

  let state = loadState();
  const masteredSet = new Set(state.mastered);
  const starredSet = new Set(state.starred);

  function saveState() {
    state.mastered = Array.from(masteredSet);
    state.starred = Array.from(starredSet);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  function recordStudyIncrement() {
    const t = todayStr();
    if (state.todayDate !== t) {
      state.todayDate = t;
      state.todayCount = 0;
    }
    state.todayCount += 1;
    if (state.lastStudyDate !== t) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
      state.streak = state.lastStudyDate === yStr ? state.streak + 1 : 1;
      state.lastStudyDate = t;
    }
    saveState();
  }

  // UI state
  let currentTab = 'home';
  let activeLessonId = null;
  let activeCategory = 'All';
  let hideBangla = false;
  let revealedNos = new Set();
  let expandedSentNos = new Set();
  let searchQuery = '';
  let searchFilter = 'all'; // all | starred | mastered | unmastered

  // Flashcards state
  let fcSource = 'lesson'; // lesson | unmastered | starred | random
  let fcLessonId = state.lastLessonId || 1;
  let fcDeck = [];
  let fcIndex = 0;
  let fcFlipped = false;

  // Quiz state
  let quizMode = 'en-bn'; // en-bn | bn-en | listen | syn
  let quizScope = 'lesson'; // lesson | all | starred
  let quizLessonId = state.lastLessonId || 1;
  let quizLength = 10;
  let quizQuestions = [];
  let quizIndex = 0;
  let quizScore = 0;
  let quizAnswered = false;
  let quizWrongWords = [];
  let quizPhase = 'setup'; // setup | active | result

  // DOM refs
  const mainEl = document.getElementById('mainContent');
  const headerTitle = document.getElementById('headerTitle');
  const backBtn = document.getElementById('backBtn');
  const navItems = document.querySelectorAll('.nav-item');
  const toastEl = document.getElementById('toast');
  const settingsModal = document.getElementById('settingsModal');
  const deepDiveModal = document.getElementById('deepDiveModal');
  const ddTitle = document.getElementById('ddTitle');
  const ddSub = document.getElementById('ddSub');
  const ddContent = document.getElementById('ddContent');
  const installBtn = document.getElementById('installBtn');
  let deferredInstallPrompt = null;

  // Helpers
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2000);
  }

  function speak(text) {
    if (!('speechSynthesis' in window)) {
      showToast('Speech not supported on this browser');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = Number(state.speechRate) || 0.9;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /en-US/i.test(v.lang) && /google|samantha|aria|natural/i.test(v.name)) ||
        voices.find((v) => /en-(US|GB)/i.test(v.lang));
      if (preferred) u.voice = preferred;
      window.speechSynthesis.speak(u);
    } catch {
      showToast('Could not play audio');
    }
  }

  function toggleMastered(no) {
    if (masteredSet.has(no)) {
      masteredSet.delete(no);
      saveState();
      showToast('Removed from mastered');
    } else {
      masteredSet.add(no);
      recordStudyIncrement();
      showToast('Marked as mastered! ✓');
    }
  }

  function toggleStar(no) {
    if (starredSet.has(no)) {
      starredSet.delete(no);
      saveState();
      showToast('Removed from saved');
    } else {
      starredSet.add(no);
      saveState();
      showToast('Saved for revision ★');
    }
  }

  function getLessonProgress(lesson) {
    const done = lesson.words.filter((w) => masteredSet.has(w.no)).length;
    return { done, total: lesson.words.length, pct: Math.round((done / lesson.words.length) * 100) };
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Theme
  function applyTheme() {
    document.body.classList.toggle('dark', !!state.darkMode);
    document.getElementById('themeIconSun').classList.toggle('hidden', !!state.darkMode);
    document.getElementById('themeIconMoon').classList.toggle('hidden', !state.darkMode);
    document.getElementById('darkModeToggle').checked = !!state.darkMode;
    document.getElementById('showPronToggle').checked = !!state.showPron;
    document.getElementById('dailyGoalSelect').value = String(state.dailyGoal);
    document.getElementById('speechRateSelect').value = String(state.speechRate);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', state.darkMode ? '#0B1120' : '#4F46E5');
  }

  // Icons SVG
  const SPEAKER_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/><path d="M19.07 4.93a10 10 0 010 14.14"/></svg>`;
  const STAR_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  const STAR_FILLED_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  const CHECK_SVG = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

  // Navigation
  function goTab(tab, opts = {}) {
    currentTab = tab;
    if (tab !== 'lessons') activeLessonId = null;
    if (opts.lessonId) {
      activeLessonId = opts.lessonId;
      state.lastLessonId = opts.lessonId;
      saveState();
    }
    if (tab === 'search' && !opts.keepFilter) {
      searchFilter = 'all';
    }
    // Hide global dropdown when changing tabs
    const gsRes = document.getElementById('globalSearchResults');
    if (gsRes) gsRes.classList.add('hidden');
    navItems.forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (tab === 'search') {
      const sInp = document.getElementById('searchInput');
      if (sInp) setTimeout(() => sInp.focus(), 60);
    }
  }

  function render() {
    backBtn.classList.add('hidden');
    if (currentTab === 'home') {
      headerTitle.textContent = 'ShobdoFlow';
      renderHome();
    } else if (currentTab === 'lessons') {
      if (activeLessonId) {
        const l = LESSONS.find((x) => x.id === activeLessonId);
        headerTitle.textContent = l ? `Lesson ${String(l.id).padStart(2, '0')}` : 'Lesson';
        backBtn.classList.remove('hidden');
        renderLessonDetail(l);
      } else {
        headerTitle.textContent = '100 Lessons';
        renderLessonsList();
      }
    } else if (currentTab === 'cards') {
      headerTitle.textContent = 'Flashcards';
      renderFlashcards();
    } else if (currentTab === 'quiz') {
      headerTitle.textContent = 'Quiz';
      renderQuiz();
    } else if (currentTab === 'write') {
      headerTitle.textContent = 'Writing Practice';
      if (typeof window.renderWritingSection === 'function') {
        window.renderWritingSection(mainEl, { esc, speak, showToast });
      }
    } else if (currentTab === 'news') {
      headerTitle.textContent = 'World Newspapers';
      if (typeof window.renderNewsSection === 'function') {
        window.renderNewsSection(mainEl, { esc, speak, openDeepDive, ALL_WORDS, showToast });
      }
    } else if (currentTab === 'search') {
      headerTitle.textContent = 'Dictionary';
      renderSearch();
    }
  }

  function getNuance(w) {
    if (typeof window.getWordNuance === 'function') return window.getWordNuance(w);
    return { bn: w.bn, en: w.syn ? `Similar to “${w.syn}”.` : '', curated: false };
  }

  function renderNuanceBoxHTML(w, showCompare = true) {
    const nu = getNuance(w);
    let compareHtml = '';
    if (showCompare && w.syn) {
      const synWord = ALL_WORDS.find((x) => x.word.toLowerCase() === w.syn.toLowerCase());
      if (synWord && window.WORD_NUANCES && window.WORD_NUANCES[synWord.word.toLowerCase()]) {
        const snu = window.WORD_NUANCES[synWord.word.toLowerCase()];
        compareHtml = `
          <div class="nuance-compare">
            <div><strong>${esc(w.word)}</strong> — ${esc(nu.bn)}</div>
            <div style="margin-top:4px;"><strong>${esc(synWord.word)}</strong> — ${esc(snu.bn)}</div>
          </div>
        `;
      }
    }
    return `
      <div class="nuance-box">
        <div class="nuance-box-title">💡 Easy Meaning Details (সহজ ব্যাখ্যা)</div>
        <div class="nu-bn">${esc(nu.bn)}</div>
        <div class="nu-en">${esc(nu.en)}</div>
        ${compareHtml}
      </div>
    `;
  }

  // ===== HOME VIEW =====
  function getDueRevisionCount() {
    const srs = state.srs || {};
    const now = Date.now();
    return Object.values(srs).filter((item) => item && item.nextReview && item.nextReview <= now).length;
  }

  function renderHome() {
    const masteredCount = masteredSet.size;
    const goal = state.dailyGoal || 20;
    const todayPct = Math.min(100, Math.round((state.todayCount / goal) * 100));
    const r = 34;
    const circ = 2 * Math.PI * r;
    const offset = circ - (todayPct / 100) * circ;
    const accuracy = state.quizAttemptTotal > 0 ? Math.round((state.quizCorrectTotal / state.quizAttemptTotal) * 100) : 0;
    const dueCount = getDueRevisionCount();

    // Word of the Day — rotates automatically EVERY 24h at exactly 12:00 AM Bangladesh Time (UTC+6)
    const bdOffsetMs = 6 * 3600 * 1000;
    const bdDayIndex = Math.floor((Date.now() + bdOffsetMs) / 86400000);
    const curatedWotdPool = ['abolish', 'ancient', 'unless', 'if', 'because', 'although', 'however', 'therefore', 'hoard', 'stockpile']
      .map((k) => ALL_WORDS.find((x) => x.word.toLowerCase() === k))
      .filter(Boolean);
    const wotdPool = curatedWotdPool.length ? [...curatedWotdPool, ...ALL_WORDS.filter((x) => !curatedWotdPool.includes(x))] : ALL_WORDS;
    const wotd = wotdPool[((bdDayIndex % wotdPool.length) + wotdPool.length) % wotdPool.length] || ALL_WORDS[0];
    const wdd = (CURATED_DEEP_DIVE && CURATED_DEEP_DIVE[wotd.word.toLowerCase()]) || null;
    const lastLesson = LESSONS.find((l) => l.id === state.lastLessonId) || LESSONS[0];
    const lp = getLessonProgress(lastLesson);

    const synList = wdd && wdd.synonyms ? wdd.synonyms : (wotd.syn ? [wotd.syn] : ['—']);
    const antList = wdd && wdd.antonyms ? wdd.antonyms : (wotd.ant ? [wotd.ant] : ['—']);
    const wotdExamples = wdd && wdd.examplesOfDay ? wdd.examplesOfDay : [];
    const easyBn = wdd && wdd.easyMeaning ? wdd.easyMeaning.bn : getNuance(wotd).bn;
    const easyEn = wdd && wdd.easyMeaning ? wdd.easyMeaning.en : getNuance(wotd).en;

    mainEl.innerHTML = `
      <div class="hero-card">
        <div>
          <div class="hero-eyebrow">DAILY PROGRESS</div>
          <div class="hero-title">${state.todayCount} / ${goal} words</div>
          <div class="hero-sub">${state.todayCount >= goal ? 'Goal completed! Keep going! 🎉' : `Learn ${goal - state.todayCount} more to hit today's goal`}</div>
          <div class="hero-badges">
            <span class="hero-badge">🔥 ${state.streak} day streak</span>
            <span class="hero-badge">📚 ${masteredCount}/2,000</span>
          </div>
        </div>
        <div class="ring-wrap">
          <svg width="82" height="82" viewBox="0 0 82 82">
            <circle cx="41" cy="41" r="${r}" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="8"/>
            <circle cx="41" cy="41" r="${r}" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round"
              stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
          </svg>
          <div class="ring-text">${todayPct}%<small>today</small></div>
        </div>
      </div>

      <div class="dash-grid">
        <div class="dash-stat"><span>🔄</span><div><div class="ds-val">${dueCount}</div><div class="ds-lbl">Today's Revision</div></div></div>
        <div class="dash-stat"><span>🏆</span><div><div class="ds-val">${accuracy}%</div><div class="ds-lbl">Quiz Accuracy</div></div></div>
        <div class="dash-stat"><span>🔖</span><div><div class="ds-val">${starredSet.size}</div><div class="ds-lbl">Saved Words</div></div></div>
        <div class="dash-stat"><span>🎯</span><div><div class="ds-val">${state.todayCount}/${goal}</div><div class="ds-lbl">Daily Target</div></div></div>
      </div>

      <div class="section-header">
        <span class="section-title">🌟 Word of the Day</span>
        <span style="font-size:0.72rem;color:var(--text-muted);font-weight:700;">Changes 12:00 AM BD</span>
      </div>
      <div class="wotd-card">
        <div class="wotd-header-row">
          <span class="wotd-badge">Word #${wotd.no} • Lesson ${String(wotd.lesson).padStart(2, '0')}</span>
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="star-btn ${starredSet.has(wotd.no) ? 'starred' : ''}" id="wotdStar" aria-label="Save word">
              ${starredSet.has(wotd.no) ? STAR_FILLED_SVG : STAR_SVG}
            </button>
            <button class="speak-btn" id="wotdSpeak" aria-label="Pronounce word">${SPEAKER_SVG}</button>
          </div>
        </div>

        <div class="wotd-main-word">${esc(wotd.word)}</div>
        <div class="wotd-ipa">${esc(wotd.pron)}${wdd && wdd.ipa ? ` • ${esc(wdd.ipa)}` : ''}</div>
        <div class="wotd-pills">
          <span class="wotd-pill pos">${esc((wdd && wdd.pos) || 'Word')}</span>
          <span class="wotd-pill">${esc((wdd && wdd.register) || 'Everyday')}</span>
          <span class="wotd-pill lvl">${esc((wdd && wdd.level) || 'A2–B2')}</span>
        </div>
        <div class="wotd-bn-big">${esc((wdd && wdd.bnFull) || wotd.bn)}</div>

        <div class="syn-ant-grid">
          <div class="sa-col syn">
            <div class="sa-col-title">🟢 Synonyms</div>
            <ul>${synList.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
          </div>
          <div class="sa-col ant">
            <div class="sa-col-title">🔴 Antonyms</div>
            <ul>${antList.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
          </div>
        </div>

        <div class="nuance-box">
          <div class="nuance-box-title">💡 Easy Meaning</div>
          <div class="nu-bn">${esc(easyBn)}</div>
          <div class="nu-en">${esc(easyEn)}</div>
        </div>

        ${wotdExamples.length ? `
          <div class="wotd-example-box">
            <div class="nuance-box-title" style="margin-bottom:2px;">💬 Examples of the Day</div>
            ${wotdExamples.map((ex) => `
              <div class="wotd-ex-item">
                <div>
                  <div class="wotd-ex-tag">${esc(ex.tag)}</div>
                  <div class="wotd-ex-en">${esc(ex.en)}</div>
                  <div class="wotd-ex-bn">${esc(ex.bn)}</div>
                </div>
                <button class="sent-speak-mini" data-wotd-speak="${esc(ex.en)}" aria-label="Listen">${SPEAKER_SVG}</button>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <button class="btn btn-primary btn-full" data-deep="${wotd.no}" style="margin-top:12px;">📖 Open Full Lesson</button>
        <div class="wotd-actions">
          <button class="btn btn-outline btn-sm" id="wotdSaveBtn">${starredSet.has(wotd.no) ? '🔖 Saved' : '🔖 Save Word'}</button>
          <button class="btn btn-emerald btn-sm" id="wotdKnowBtn">${masteredSet.has(wotd.no) ? '✓ Mastered' : '✓ I Know This'}</button>
        </div>
      </div>

      <div class="section-header">
        <span class="section-title">Continue Learning</span>
        <button class="section-link" id="homeAllLessons">All 100 lessons →</button>
      </div>
      <div class="lesson-card" id="homeContinueCard">
        <div class="lesson-num ${lp.done === lp.total ? 'done' : ''}">${String(lastLesson.id).padStart(2, '0')}</div>
        <div class="lesson-body">
          <div class="lesson-title">${esc(lastLesson.title)}</div>
          <div class="lesson-meta">${esc(lastLesson.range)} • ${lp.done}/${lp.total} mastered</div>
          <div class="progress-bar"><div class="progress-fill" style="width:${lp.pct}%"></div></div>
        </div>
      </div>

      <div class="actions-grid">
        <button class="action-tile" id="qaCards">
          <div class="action-emoji" style="background:var(--primary-soft);color:var(--primary);">🗂️</div>
          <strong>Flashcards</strong>
          <span>Flip & memorize fast</span>
        </button>
        <button class="action-tile" id="qaQuiz">
          <div class="action-emoji" style="background:var(--emerald-soft);color:var(--emerald);">✅</div>
          <strong>Quick Quiz</strong>
          <span>Test your memory</span>
        </button>
        <button class="action-tile" id="qaSaved">
          <div class="action-emoji" style="background:var(--amber-soft);color:var(--amber);">⭐</div>
          <strong>Saved Words</strong>
          <span>${starredSet.size} starred for review</span>
        </button>
        <button class="action-tile" id="qaSearch">
          <div class="action-emoji" style="background:var(--rose-soft);color:var(--rose);">🔎</div>
          <strong>Search 2,000</strong>
          <span>English or Bangla</span>
        </button>
        <button class="action-tile" id="qaWrite">
          <div class="action-emoji" style="background:var(--primary-soft);color:var(--primary);">✍️</div>
          <strong>Writing Lab</strong>
          <span>Find grammar mistakes</span>
        </button>
        <button class="action-tile" id="qaNews">
          <div class="action-emoji" style="background:var(--emerald-soft);color:var(--emerald);">📰</div>
          <strong>Newspapers</strong>
          <span>Headlines &amp; vocab</span>
        </button>
      </div>
    `;

    mainEl.querySelectorAll('[data-wotd-speak]').forEach((b) => {
      b.onclick = () => speak(b.dataset.wotdSpeak);
    });
    const saveBtn = document.getElementById('wotdSaveBtn');
    if (saveBtn) saveBtn.onclick = () => { toggleStar(wotd.no); renderHome(); };
    const knowBtn = document.getElementById('wotdKnowBtn');
    if (knowBtn) knowBtn.onclick = () => { toggleMastered(wotd.no); renderHome(); };

    document.getElementById('homeAllLessons').onclick = () => goTab('lessons');
    document.getElementById('homeContinueCard').onclick = () => goTab('lessons', { lessonId: lastLesson.id });
    document.getElementById('qaCards').onclick = () => {
      fcSource = 'lesson';
      fcLessonId = lastLesson.id;
      buildFlashcardDeck();
      goTab('cards');
    };
    document.getElementById('qaQuiz').onclick = () => {
      quizLessonId = lastLesson.id;
      quizPhase = 'setup';
      goTab('quiz');
    };
    document.getElementById('qaSaved').onclick = () => {
      searchFilter = 'starred';
      searchQuery = '';
      goTab('search', { keepFilter: true });
    };
    document.getElementById('qaSearch').onclick = () => {
      searchFilter = 'all';
      goTab('search');
    };
    const qaWrite = document.getElementById('qaWrite');
    if (qaWrite) qaWrite.onclick = () => goTab('write');
    const qaNews = document.getElementById('qaNews');
    if (qaNews) qaNews.onclick = () => goTab('news');
    document.getElementById('wotdSpeak').onclick = () => speak(wotd.word);
    document.getElementById('wotdStar').onclick = () => {
      toggleStar(wotd.no);
      renderHome();
    };
    bindSentenceEvents(() => renderHome());
  }

  // ===== LESSONS LIST =====
  function renderLessonsList() {
    const filtered = activeCategory === 'All' ? LESSONS : LESSONS.filter((l) => l.category === activeCategory);
    mainEl.innerHTML = `
      <div class="chips-scroll">
        ${CATEGORIES.map((c) => `<button class="chip ${c === activeCategory ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
      <div>
        ${filtered.map((l) => {
          const p = getLessonProgress(l);
          return `
            <div class="lesson-card" data-lesson="${l.id}">
              <div class="lesson-num ${p.done === p.total ? 'done' : ''}">${p.done === p.total ? '✓' : String(l.id).padStart(2, '0')}</div>
              <div class="lesson-body">
                <div class="lesson-title">${esc(l.title)}</div>
                <div class="lesson-meta">${esc(l.category)} • ${esc(l.range)} • ${p.done}/${p.total}</div>
                <div class="progress-bar"><div class="progress-fill" style="width:${p.pct}%"></div></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    mainEl.querySelectorAll('.chip').forEach((ch) => {
      ch.onclick = () => {
        activeCategory = ch.dataset.cat;
        renderLessonsList();
      };
    });
    mainEl.querySelectorAll('.lesson-card').forEach((card) => {
      card.onclick = () => {
        activeLessonId = Number(card.dataset.lesson);
        state.lastLessonId = activeLessonId;
        revealedNos.clear();
        saveState();
        render();
        window.scrollTo({ top: 0, behavior: 'instant' });
      };
    });
  }

  // ===== LESSON DETAIL =====
  function renderLessonDetail(lesson) {
    if (!lesson) return renderLessonsList();
    const p = getLessonProgress(lesson);
    mainEl.innerHTML = `
      <div class="card" style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:0.76rem;color:var(--text-muted);font-weight:700;">${esc(lesson.category)} • ${esc(lesson.range)}</div>
            <h2 style="font-size:1.25rem;font-weight:800;margin-top:2px;">${esc(lesson.title)}</h2>
          </div>
          <span class="tag tag-pri">${p.done}/${p.total}</span>
        </div>
        <div class="progress-bar" style="margin-top:10px;"><div class="progress-fill" style="width:${p.pct}%"></div></div>
      </div>

      ${lesson.context ? `
        <div class="context-box">
          <div>
            <small>In context</small>
            <p>${esc(lesson.context)}</p>
          </div>
          <button class="speak-btn" id="ctxSpeak" aria-label="Read sentence">${SPEAKER_SVG}</button>
        </div>
      ` : ''}

      <div class="lesson-toolbar">
        <button class="btn btn-sm ${hideBangla ? 'btn-primary' : 'btn-outline'}" id="toggleHideBn">
          ${hideBangla ? '👁️ Show Bangla' : '🙈 Hide Bangla'}
        </button>
        <button class="btn btn-sm btn-primary" id="lessonCardsBtn">🗂️ Flashcards</button>
        <button class="btn btn-sm btn-emerald" id="lessonQuizBtn">✅ Quiz</button>
      </div>

      <div id="wordList">
        ${lesson.words.map((w) => wordRowHTML(w)).join('')}
      </div>

      <div style="display:flex;gap:10px;margin-top:18px;">
        ${lesson.id > 1 ? `<button class="btn btn-secondary btn-full" id="prevLessonBtn">← Lesson ${String(lesson.id - 1).padStart(2, '0')}</button>` : ''}
        ${lesson.id < LESSONS.length ? `<button class="btn btn-primary btn-full" id="nextLessonBtn">Lesson ${String(lesson.id + 1).padStart(2, '0')} →</button>` : ''}
      </div>
    `;

    const ctxBtn = document.getElementById('ctxSpeak');
    if (ctxBtn) ctxBtn.onclick = () => speak(lesson.context);

    document.getElementById('toggleHideBn').onclick = () => {
      hideBangla = !hideBangla;
      revealedNos.clear();
      renderLessonDetail(lesson);
    };
    document.getElementById('lessonCardsBtn').onclick = () => {
      fcSource = 'lesson';
      fcLessonId = lesson.id;
      buildFlashcardDeck();
      goTab('cards');
    };
    document.getElementById('lessonQuizBtn').onclick = () => {
      quizScope = 'lesson';
      quizLessonId = lesson.id;
      quizPhase = 'setup';
      startQuiz();
      goTab('quiz');
    };
    const prevBtn = document.getElementById('prevLessonBtn');
    if (prevBtn) prevBtn.onclick = () => {
      activeLessonId = lesson.id - 1;
      state.lastLessonId = activeLessonId;
      revealedNos.clear();
      saveState();
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    const nextBtn = document.getElementById('nextLessonBtn');
    if (nextBtn) nextBtn.onclick = () => {
      activeLessonId = lesson.id + 1;
      state.lastLessonId = activeLessonId;
      revealedNos.clear();
      saveState();
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    };

    bindWordRowEvents(() => renderLessonDetail(lesson));
  }

  function bindSentenceEvents() {
    mainEl.querySelectorAll('[data-deep]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        openDeepDive(Number(b.dataset.deep));
      };
    });
  }

  function wordRowHTML(w, showLessonTag = false) {
    const mastered = masteredSet.has(w.no);
    const starred = starredSet.has(w.no);
    const blur = hideBangla && !revealedNos.has(w.no);
    return `
      <div class="word-row ${mastered ? 'mastered' : ''}" data-no="${w.no}">
        <div class="word-row-wrap">
          <div class="word-row-top">
            <div class="word-main" data-reveal="${w.no}">
              <div class="word-head">
                <span class="word-no">#${w.no}</span>
                <span class="word-en">${esc(w.word)}</span>
                ${state.showPron ? `<span class="word-pron">(${esc(w.pron)})</span>` : ''}
                ${showLessonTag ? `<span class="tag tag-pri" style="font-size:0.68rem;padding:2px 7px;">L${String(w.lesson).padStart(2, '0')}</span>` : ''}
              </div>
              <div class="word-bn ${blur ? 'blurred' : ''}">${esc(w.bn)}</div>
              ${!blur ? `<div class="nuance-inline"><span>${esc(getNuance(w).bn)}</span><span class="nuance-en">${esc(getNuance(w).en)}</span></div>` : ''}
              ${(w.syn || w.ant) ? `
                <div class="syn-ant-row" style="margin-top:6px;">
                  ${w.syn ? `<span class="tag tag-syn">Syn: ${esc(w.syn)}</span>` : ''}
                  ${w.ant ? `<span class="tag tag-ant">Ant: ${esc(w.ant)}</span>` : ''}
                </div>
              ` : ''}
              <button class="deep-btn" data-deep="${w.no}">📖 Full Lesson</button>
            </div>
            <div class="word-actions">
              <button class="speak-btn" style="width:34px;height:34px;" data-speak="${esc(w.word)}" aria-label="Pronounce ${esc(w.word)}">${SPEAKER_SVG}</button>
              <button class="star-btn ${starred ? 'starred' : ''}" data-star="${w.no}" aria-label="Save word">
                ${starred ? STAR_FILLED_SVG : STAR_SVG}
              </button>
              <button class="check-btn ${mastered ? 'done' : ''}" data-master="${w.no}" aria-label="Mark mastered">
                ${CHECK_SVG}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindWordRowEvents(rerender) {
    bindSentenceEvents(rerender);
    mainEl.querySelectorAll('[data-speak]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        speak(b.dataset.speak);
      };
    });
    mainEl.querySelectorAll('[data-star]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        toggleStar(Number(b.dataset.star));
        rerender();
      };
    });
    mainEl.querySelectorAll('[data-master]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        toggleMastered(Number(b.dataset.master));
        rerender();
      };
    });
    mainEl.querySelectorAll('[data-reveal]').forEach((el) => {
      el.onclick = () => {
        const no = Number(el.dataset.reveal);
        if (hideBangla) {
          if (revealedNos.has(no)) revealedNos.delete(no);
          else revealedNos.add(no);
          rerender();
        } else {
          const w = WORD_BY_NO.get(no);
          if (w) speak(w.word);
        }
      };
    });
  }

  // ===== FLASHCARDS =====
  function buildFlashcardDeck() {
    let pool = [];
    if (fcSource === 'lesson') {
      const l = LESSONS.find((x) => x.id === fcLessonId) || LESSONS[0];
      pool = l.words.slice();
    } else if (fcSource === 'unmastered') {
      pool = ALL_WORDS.filter((w) => !masteredSet.has(w.no)).slice(0, 30);
    } else if (fcSource === 'starred') {
      pool = ALL_WORDS.filter((w) => starredSet.has(w.no));
    } else {
      pool = shuffle(ALL_WORDS).slice(0, 25);
    }
    fcDeck = pool;
    fcIndex = 0;
    fcFlipped = false;
  }

  function renderFlashcards() {
    if (fcDeck.length === 0 && fcSource !== 'starred') {
      buildFlashcardDeck();
    }
    const word = fcDeck[fcIndex];

    mainEl.innerHTML = `
      <div class="chips-scroll">
        <button class="chip ${fcSource === 'lesson' ? 'active' : ''}" data-fcsrc="lesson">Lesson ${String(fcLessonId).padStart(2, '0')}</button>
        <button class="chip ${fcSource === 'unmastered' ? 'active' : ''}" data-fcsrc="unmastered">To Learn</button>
        <button class="chip ${fcSource === 'starred' ? 'active' : ''}" data-fcsrc="starred">Saved (${starredSet.size})</button>
        <button class="chip ${fcSource === 'random' ? 'active' : ''}" data-fcsrc="random">Random 25</button>
      </div>

      ${fcSource === 'lesson' ? `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
          <select id="fcLessonSelect" class="select-input" style="flex:1;">
            ${LESSONS.map((l) => `<option value="${l.id}" ${l.id === fcLessonId ? 'selected' : ''}>Lesson ${String(l.id).padStart(2, '0')}: ${esc(l.title)}</option>`).join('')}
          </select>
          <button class="btn btn-sm btn-secondary" id="fcShuffleBtn">Shuffle</button>
        </div>
      ` : ''}

      ${!word ? `
        <div class="empty-state card">
          <div class="big-emoji">${fcSource === 'starred' ? '⭐' : '🎉'}</div>
          <h3>${fcSource === 'starred' ? 'No saved words yet' : 'Deck complete!'}</h3>
          <p style="font-size:0.86rem;margin-top:6px;">
            ${fcSource === 'starred' ? 'Tap the star icon on any word to save it here for revision.' : 'Switch source or shuffle to keep practicing.'}
          </p>
        </div>
      ` : `
        <div class="progress-bar" style="margin-bottom:8px;">
          <div class="progress-fill" style="width:${Math.round(((fcIndex + 1) / fcDeck.length) * 100)}%"></div>
        </div>

        <div class="flashcard-scene">
          <div class="flashcard ${fcFlipped ? 'flipped' : ''}" id="flashcardEl">
            <div class="card-face card-front">
              <div class="fc-top-meta">
                <span>${fcIndex + 1} / ${fcDeck.length} • #${word.no}</span>
                <button class="star-btn ${starredSet.has(word.no) ? 'starred' : ''}" id="fcStarBtn" aria-label="Save word">
                  ${starredSet.has(word.no) ? STAR_FILLED_SVG : STAR_SVG}
                </button>
              </div>
              <div class="fc-word">${esc(word.word)}</div>
              ${state.showPron ? `<div class="fc-pron">${esc(word.pron)}</div>` : ''}
              <button class="speak-btn" id="fcSpeakFront" style="margin-top:18px;width:48px;height:48px;" aria-label="Listen">${SPEAKER_SVG}</button>
              <div class="fc-hint">Tap card to reveal Bangla meaning</div>
            </div>
            <div class="card-face card-back">
              <div class="fc-top-meta">
                <span>Lesson ${String(word.lesson).padStart(2, '0')}</span>
                <button class="speak-btn" id="fcSpeakBack" style="width:34px;height:34px;" aria-label="Listen">${SPEAKER_SVG}</button>
              </div>
              <div style="font-size:1.1rem;font-weight:700;color:var(--text-muted);">${esc(word.word)}</div>
              <div class="fc-bn">${esc(word.bn)}</div>
              ${state.showPron ? `<div class="fc-pron" style="margin-top:0;">${esc(word.pron)}</div>` : ''}
              <div class="syn-ant-row" style="justify-content:center;margin-top:14px;">
                ${word.syn ? `<span class="tag tag-syn">Syn: ${esc(word.syn)}</span>` : ''}
                ${word.ant ? `<span class="tag tag-ant">Ant: ${esc(word.ant)}</span>` : ''}
              </div>
              <div class="fc-hint">Tap card to flip back</div>
            </div>
          </div>
        </div>

        <div class="fc-controls">
          <button class="fc-btn fc-again" id="fcAgainBtn">Again<small>See later</small></button>
          <button class="fc-btn fc-good" id="fcGoodBtn">Next<small>Keep learning</small></button>
          <button class="fc-btn fc-easy" id="fcEasyBtn">Mastered ✓<small>I know this</small></button>
        </div>

        <div style="text-align:center;margin-top:14px;">
          <button class="btn btn-outline btn-full" data-deep="${word.no}">📖 Open Full Lesson for “${esc(word.word)}”</button>
        </div>
      `}
    `;

    mainEl.querySelectorAll('[data-fcsrc]').forEach((b) => {
      b.onclick = () => {
        fcSource = b.dataset.fcsrc;
        buildFlashcardDeck();
        renderFlashcards();
      };
    });

    const sel = document.getElementById('fcLessonSelect');
    if (sel) sel.onchange = () => {
      fcLessonId = Number(sel.value);
      state.lastLessonId = fcLessonId;
      saveState();
      buildFlashcardDeck();
      renderFlashcards();
    };
    const shuf = document.getElementById('fcShuffleBtn');
    if (shuf) shuf.onclick = () => {
      fcDeck = shuffle(fcDeck);
      fcIndex = 0;
      fcFlipped = false;
      renderFlashcards();
      showToast('Deck shuffled');
    };

    if (!word) return;

    document.getElementById('flashcardEl').onclick = () => {
      fcFlipped = !fcFlipped;
      document.getElementById('flashcardEl').classList.toggle('flipped', fcFlipped);
    };
    document.getElementById('fcSpeakFront').onclick = (e) => {
      e.stopPropagation();
      speak(word.word);
    };
    document.getElementById('fcSpeakBack').onclick = (e) => {
      e.stopPropagation();
      speak(word.word);
    };
    document.getElementById('fcStarBtn').onclick = (e) => {
      e.stopPropagation();
      toggleStar(word.no);
      renderFlashcards();
    };

    document.getElementById('fcAgainBtn').onclick = () => {
      // Move current card to end of deck
      fcDeck.push(word);
      fcIndex = (fcIndex + 1) % fcDeck.length;
      fcFlipped = false;
      renderFlashcards();
    };
    document.getElementById('fcGoodBtn').onclick = () => {
      fcIndex = (fcIndex + 1) % fcDeck.length;
      fcFlipped = false;
      renderFlashcards();
    };
    document.getElementById('fcEasyBtn').onclick = () => {
      if (!masteredSet.has(word.no)) {
        masteredSet.add(word.no);
        recordStudyIncrement();
      }
      showToast('Mastered! ✓');
      fcIndex += 1;
      if (fcIndex >= fcDeck.length) {
        fcIndex = 0;
        showToast('Great job! You finished this deck! 🎉');
      }
      fcFlipped = false;
      renderFlashcards();
    };
    bindSentenceEvents(() => renderFlashcards());
  }

  // ===== QUIZ =====
  function startQuiz(customWords = null) {
    let pool = customWords;
    if (!pool) {
      if (quizScope === 'lesson') {
        const l = LESSONS.find((x) => x.id === quizLessonId) || LESSONS[0];
        pool = l.words.slice();
      } else if (quizScope === 'starred') {
        pool = ALL_WORDS.filter((w) => starredSet.has(w.no));
      } else {
        pool = ALL_WORDS.slice();
      }
    }
    if (quizMode === 'syn') {
      pool = pool.filter((w) => w.syn);
    }
    if (pool.length < 4) {
      showToast('Need at least 4 words for this quiz');
      return;
    }

    const picked = shuffle(pool).slice(0, Math.min(quizLength, pool.length));
    quizQuestions = picked.map((target) => {
      const distractors = shuffle(
        ALL_WORDS.filter((w) => w.no !== target.no && (quizMode !== 'syn' || (w.syn && w.syn !== target.syn)))
      ).slice(0, 3);
      return {
        target,
        options: shuffle([target, ...distractors])
      };
    });
    quizIndex = 0;
    quizScore = 0;
    quizWrongWords = [];
    quizAnswered = false;
    quizPhase = 'active';
  }

  function renderQuiz() {
    if (quizPhase === 'setup') {
      mainEl.innerHTML = `
        <div class="card">
          <h2 style="font-size:1.2rem;font-weight:800;margin-bottom:4px;">Start a Quiz</h2>
          <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:16px;">Practice with instant feedback and pronunciation.</p>

          <div class="setting-label" style="margin-bottom:8px;">Quiz Mode</div>
          <div class="actions-grid" style="margin-top:0;margin-bottom:16px;">
            <button class="btn ${quizMode === 'en-bn' ? 'btn-primary' : 'btn-outline'}" data-qmode="en-bn">English → বাংলা</button>
            <button class="btn ${quizMode === 'bn-en' ? 'btn-primary' : 'btn-outline'}" data-qmode="bn-en">বাংলা → English</button>
            <button class="btn ${quizMode === 'listen' ? 'btn-primary' : 'btn-outline'}" data-qmode="listen">🎧 Listen → বাংলা</button>
            <button class="btn ${quizMode === 'syn' ? 'btn-primary' : 'btn-outline'}" data-qmode="syn">Synonym Match</button>
          </div>

          <div class="setting-label" style="margin-bottom:8px;">Word Scope</div>
          <div class="chips-scroll">
            <button class="chip ${quizScope === 'lesson' ? 'active' : ''}" data-qscope="lesson">Single Lesson</button>
            <button class="chip ${quizScope === 'all' ? 'active' : ''}" data-qscope="all">All 2,000 Words</button>
            <button class="chip ${quizScope === 'starred' ? 'active' : ''}" data-qscope="starred">Saved (${starredSet.size})</button>
          </div>

          ${quizScope === 'lesson' ? `
            <select id="quizLessonSelect" class="select-input" style="width:100%;margin-bottom:14px;">
              ${LESSONS.map((l) => `<option value="${l.id}" ${l.id === quizLessonId ? 'selected' : ''}>Lesson ${String(l.id).padStart(2, '0')}: ${esc(l.title)}</option>`).join('')}
            </select>
          ` : ''}

          <div class="setting-row" style="margin-bottom:16px;">
            <span class="setting-label">Questions</span>
            <select id="quizLenSelect" class="select-input">
              <option value="10" ${quizLength === 10 ? 'selected' : ''}>10 questions</option>
              <option value="15" ${quizLength === 15 ? 'selected' : ''}>15 questions</option>
              <option value="20" ${quizLength === 20 ? 'selected' : ''}>20 questions</option>
            </select>
          </div>

          <button class="btn btn-emerald btn-full" id="startQuizBtn">Start Quiz →</button>
        </div>

        ${state.quizAttemptTotal > 0 ? `
          <div class="card" style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:0.76rem;color:var(--text-muted);font-weight:700;">ALL-TIME ACCURACY</div>
              <div style="font-size:1.3rem;font-weight:800;color:var(--emerald);">${Math.round((state.quizCorrectTotal / state.quizAttemptTotal) * 100)}%</div>
            </div>
            <div style="font-size:0.84rem;color:var(--text-muted);font-weight:600;">${state.quizCorrectTotal} / ${state.quizAttemptTotal} correct</div>
          </div>
        ` : ''}
      `;

      mainEl.querySelectorAll('[data-qmode]').forEach((b) => {
        b.onclick = () => {
          quizMode = b.dataset.qmode;
          renderQuiz();
        };
      });
      mainEl.querySelectorAll('[data-qscope]').forEach((b) => {
        b.onclick = () => {
          quizScope = b.dataset.qscope;
          renderQuiz();
        };
      });
      const qls = document.getElementById('quizLessonSelect');
      if (qls) qls.onchange = () => { quizLessonId = Number(qls.value); };
      document.getElementById('quizLenSelect').onchange = (e) => { quizLength = Number(e.target.value); };
      document.getElementById('startQuizBtn').onclick = () => {
        startQuiz();
        renderQuiz();
      };
      return;
    }

    if (quizPhase === 'result') {
      const pct = Math.round((quizScore / quizQuestions.length) * 100);
      mainEl.innerHTML = `
        <div class="card" style="text-align:center;padding:28px 20px;">
          <div style="font-size:3rem;">${pct >= 80 ? '🏆' : pct >= 50 ? '👏' : '💪'}</div>
          <h2 style="font-size:1.6rem;font-weight:800;margin:8px 0;">${quizScore} / ${quizQuestions.length}</h2>
          <div style="font-size:0.95rem;color:var(--text-muted);margin-bottom:20px;">
            Accuracy: <strong>${pct}%</strong> • ${pct >= 80 ? 'Awesome job!' : 'Keep practicing — you got this!'}
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${quizWrongWords.length >= 4 ? `<button class="btn btn-primary btn-full" id="retryWrongBtn">Practice ${quizWrongWords.length} Missed Words</button>` : ''}
            <button class="btn btn-emerald btn-full" id="playAgainBtn">Take Another Quiz</button>
            <button class="btn btn-secondary btn-full" id="quizSetupBtn">Back to Quiz Setup</button>
          </div>
        </div>
        ${quizWrongWords.length > 0 ? `
          <div class="section-header"><span class="section-title">Review Missed Words</span></div>
          <div>${quizWrongWords.map((w) => wordRowHTML(w, true)).join('')}</div>
        ` : ''}
      `;
      const rw = document.getElementById('retryWrongBtn');
      if (rw) rw.onclick = () => {
        startQuiz(quizWrongWords);
        renderQuiz();
      };
      document.getElementById('playAgainBtn').onclick = () => {
        startQuiz();
        renderQuiz();
      };
      document.getElementById('quizSetupBtn').onclick = () => {
        quizPhase = 'setup';
        renderQuiz();
      };
      bindWordRowEvents(() => {});
      return;
    }

    // Active question
    const q = quizQuestions[quizIndex];
    const t = q.target;
    const promptLabel =
      quizMode === 'en-bn' ? 'What is the Bangla meaning?' :
      quizMode === 'bn-en' ? 'Which English word means:' :
      quizMode === 'listen' ? 'Listen and choose the meaning' :
      'Choose the Synonym of:';

    const optText = (w) => {
      if (quizMode === 'en-bn' || quizMode === 'listen') return w.bn;
      if (quizMode === 'bn-en') return w.word;
      return w.syn || w.word;
    };

    mainEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.82rem;font-weight:700;color:var(--text-muted);margin-bottom:6px;">
        <span>Question ${quizIndex + 1} of ${quizQuestions.length}</span>
        <span>Score: ${quizScore}</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" style="width:${Math.round(((quizIndex + 1) / quizQuestions.length) * 100)}%"></div></div>

      <div class="card quiz-q-card">
        <div class="quiz-prompt-label">${promptLabel}</div>
        ${quizMode === 'listen'
          ? `<button class="speak-btn" id="quizListenBtn" style="width:68px;height:68px;margin:10px auto;">${SPEAKER_SVG}</button>
             <div style="font-size:0.82rem;color:var(--text-muted);">Tap speaker to hear the word</div>`
          : `<div class="quiz-prompt">${esc(quizMode === 'bn-en' ? t.bn : t.word)}</div>
             ${quizMode !== 'bn-en' && state.showPron ? `<div class="wotd-pron">${esc(t.pron)}</div>` : ''}
             ${quizMode !== 'bn-en' ? `<button class="speak-btn" id="quizSpeakBtn" style="margin:12px auto 0;">${SPEAKER_SVG}</button>` : ''}`
        }
      </div>

      <div class="quiz-options">
        ${q.options.map((opt, idx) => `
          <button class="quiz-opt" data-idx="${idx}">${esc(optText(opt))}</button>
        `).join('')}
      </div>

      <div id="quizNextWrap" style="margin-top:16px;"></div>
    `;

    if (quizMode === 'listen') {
      document.getElementById('quizListenBtn').onclick = () => speak(t.word);
      setTimeout(() => speak(t.word), 180);
    } else if (document.getElementById('quizSpeakBtn')) {
      document.getElementById('quizSpeakBtn').onclick = () => speak(t.word);
    }

    mainEl.querySelectorAll('.quiz-opt').forEach((btn) => {
      btn.onclick = () => {
        if (quizAnswered) return;
        quizAnswered = true;
        const idx = Number(btn.dataset.idx);
        const chosen = q.options[idx];
        const isCorrect = chosen.no === t.no;

        state.quizAttemptTotal += 1;
        if (isCorrect) {
          quizScore += 1;
          state.quizCorrectTotal += 1;
          btn.classList.add('correct');
          btn.innerHTML += `<span>✓</span>`;
          if (!masteredSet.has(t.no)) {
            masteredSet.add(t.no);
            recordStudyIncrement();
          } else {
            saveState();
          }
        } else {
          quizWrongWords.push(t);
          btn.classList.add('wrong');
          btn.innerHTML += `<span>✗</span>`;
          mainEl.querySelectorAll('.quiz-opt').forEach((ob) => {
            if (q.options[Number(ob.dataset.idx)].no === t.no) {
              ob.classList.add('correct');
            }
          });
          saveState();
        }
        mainEl.querySelectorAll('.quiz-opt').forEach((ob) => (ob.disabled = true));
        speak(t.word);

        const nextWrap = document.getElementById('quizNextWrap');
        nextWrap.innerHTML = `
          <button class="btn btn-primary btn-full" id="quizNextBtn">
            ${quizIndex + 1 < quizQuestions.length ? 'Next Question →' : 'See Results →'}
          </button>
        `;
        document.getElementById('quizNextBtn').onclick = () => {
          if (quizIndex + 1 < quizQuestions.length) {
            quizIndex += 1;
            quizAnswered = false;
            renderQuiz();
          } else {
            quizPhase = 'result';
            renderQuiz();
          }
        };
      };
    });
  }

  // ===== SEARCH / DICTIONARY =====
  function renderSearch() {
    mainEl.innerHTML = `
      <div class="search-bar">
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="color:var(--text-muted);flex-shrink:0;"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
        <input id="searchInput" type="search" placeholder="Search English, বাংলা, synonym..." value="${esc(searchQuery)}" />
      </div>
      <div class="chips-scroll">
        <button class="chip ${searchFilter === 'all' ? 'active' : ''}" data-sf="all">All (2,000)</button>
        <button class="chip ${searchFilter === 'starred' ? 'active' : ''}" data-sf="starred">Saved (${starredSet.size})</button>
        <button class="chip ${searchFilter === 'mastered' ? 'active' : ''}" data-sf="mastered">Mastered (${masteredSet.size})</button>
        <button class="chip ${searchFilter === 'unmastered' ? 'active' : ''}" data-sf="unmastered">To Learn</button>
      </div>
      <div id="searchResults"></div>
    `;

    const input = document.getElementById('searchInput');
    const resultsEl = document.getElementById('searchResults');

    function updateResults() {
      const q = searchQuery.trim().toLowerCase();
      let list = ALL_WORDS;
      if (searchFilter === 'starred') list = list.filter((w) => starredSet.has(w.no));
      else if (searchFilter === 'mastered') list = list.filter((w) => masteredSet.has(w.no));
      else if (searchFilter === 'unmastered') list = list.filter((w) => !masteredSet.has(w.no));

      if (q) {
        list = list.filter(
          (w) =>
            w.word.toLowerCase().includes(q) ||
            w.bn.toLowerCase().includes(q) ||
            w.pron.toLowerCase().includes(q) ||
            (w.syn && w.syn.toLowerCase().includes(q)) ||
            (w.ant && w.ant.toLowerCase().includes(q)) ||
            String(w.no) === q
        );
      }

      if (list.length === 0) {
        resultsEl.innerHTML = `<div class="empty-state"><div class="big-emoji">🔍</div><p>No words found.</p></div>`;
        return;
      }

      const shown = list.slice(0, 80);
      resultsEl.innerHTML =
        `<div style="font-size:0.76rem;color:var(--text-muted);font-weight:700;margin-bottom:8px;">Showing ${shown.length} of ${list.length} words</div>` +
        shown.map((w) => wordRowHTML(w, true)).join('');

      bindWordRowEvents(updateResults);
    }

    input.oninput = (e) => {
      searchQuery = e.target.value;
      updateResults();
    };
    mainEl.querySelectorAll('[data-sf]').forEach((b) => {
      b.onclick = () => {
        searchFilter = b.dataset.sf;
        renderSearch();
      };
    });
    updateResults();
  }

  // ===== WORD DEEP DIVE MASTERCLASS (UNLESS STYLE) =====
  function buildAutoDeepDive(w) {
    const lesson = LESSONS.find((l) => l.id === w.lesson) || { title: 'Everyday English', context: '' };
    const synPart = w.syn ? `similar to “${w.syn}”` : 'an everyday English word';
    const antPart = w.ant ? `Its opposite is “${w.ant}”.` : '';

    // Pick distractors for the 5-question interactive quiz
    const dists = shuffle(ALL_WORDS.filter((x) => x.no !== w.no)).slice(0, 6);
    const d0 = dists[0], d1 = dists[1], d2 = dists[2];

    const curatedExamples = {
      hoard: [
        { en: '[Statement] Some shoppers started to hoard rice and oil during the storm.', bn: 'ঝড়ের সময় কিছু ক্রেতা চাল ও তেল মজুত করতে শুরু করেছিল।' },
        { en: '[Question] Why do people sometimes hoard old clothes they never wear?', bn: 'মানুষ কখনো কখনো পুরোনো কাপড় না পরেও জমিয়ে রাখে কেন?' },
        { en: '[Contrast] It is smart to save money for emergencies, not hoard cash under your bed.', bn: 'জরুরি প্রয়োজনে টাকা সঞ্চয় করা ভালো, বিছানার নিচে লুকিয়ে জমিয়ে রাখা নয়।' }
      ]
    };

    const newsSent = (window.WORD_SENTENCES && window.WORD_SENTENCES[String(w.no)] && window.WORD_SENTENCES[String(w.no)][0])
      ? window.WORD_SENTENCES[String(w.no)][0].text
      : '';

    const examples = curatedExamples[w.word.toLowerCase()] || [
      {
        en: `[Everyday] I learned the word “${w.word}” (${w.bn}) and used it in a real conversation today.`,
        bn: `আজকের কথোপকথনে আমি “${w.word}” (অর্থ: ${w.bn}) শব্দটি ব্যবহার করেছি।`
      },
      {
        en: `[Question] Can you explain how to use “${w.word}” in a simple daily sentence?`,
        bn: `প্রতিদিনের একটি সহজ বাক্যে “${w.word}” (${w.bn}) কীভাবে ব্যবহার করব বলবে?`
      },
      newsSent
        ? { en: `[Formal / News] ${newsSent}`, bn: `ফরমাল/সংবাদ ব্যবহারে “${w.word}” (অর্থ: ${w.bn})।` }
        : { en: w.syn ? `[Synonym Contrast] Instead of “${w.syn}”, you can write “${w.word}” for variety.` : `[Writing] Remember to review “${w.word}” (${w.bn}) before writing your paragraph.`, bn: w.syn ? `“${w.syn}”-এর পরিবর্তে বৈচিত্র্যের জন্য “${w.word}” (${w.bn}) ব্যবহার করা যায়।` : `প্যারাগ্রাফ লেখার আগে “${w.word}” (${w.bn}) মনে রাখুন।` }
    ];

    const quiz = [
      {
        q: `What does “${w.word}” mean in Bangla?`,
        opts: shuffle([w.bn, d0.bn, d1.bn]),
        ansText: w.bn
      },
      {
        q: `Which English word means “${w.bn}”?`,
        opts: shuffle([w.word, d0.word, d2.word]),
        ansText: w.word
      },
      w.syn
        ? {
            q: `Choose the synonym (কাছাকাছি অর্থ) of “${w.word}”:`,
            opts: shuffle([w.syn, d1.syn || d1.word, d2.syn || d2.word]),
            ansText: w.syn
          }
        : {
            q: `Which pronunciation matches “${w.word}”?`,
            opts: shuffle([w.pron, d0.pron, d1.pron]),
            ansText: w.pron
          },
      w.ant
        ? {
            q: `Choose the antonym (বিপরীত অর্থ) of “${w.word}”:`,
            opts: shuffle([w.ant, w.syn || d0.word, d1.word]),
            ansText: w.ant
          }
        : {
            q: `Choose the correct word for “${w.bn}”:`,
            opts: shuffle([w.word, d1.word, d2.word]),
            ansText: w.word
          },
      {
        q: `Complete the idea: ${w.word} = ___`,
        opts: shuffle([w.syn ? `${w.bn} (${w.syn})` : w.bn, d0.bn, d2.bn]),
        ansText: w.syn ? `${w.bn} (${w.syn})` : w.bn
      }
    ].map((item) => ({
      q: item.q,
      opts: item.opts,
      ans: Math.max(0, item.opts.indexOf(item.ansText))
    }));

    return {
      formula: `${w.word} = ${w.bn}${w.syn ? ` (${w.syn})` : ''}`,
      intro: `“${w.word}” (${w.pron}) means “${w.bn}” — ${synPart}. ${antPart}`,
      bnMeaning: `বাংলায়: ${w.bn}${w.syn ? ` / ${w.syn}` : ''}`,
      logic: {
        title: 'Understand the basic logic',
        exampleEn: lesson.context || `I want to learn how to use “${w.word}” properly.`,
        exampleBn: `“${w.word}” মানে: ${w.bn}`,
        sameAs: w.syn ? `“${w.word}” = “${w.syn}”${w.ant ? `   (বিপরীত: ${w.ant})` : ''}` : `উচ্চারণ: ${w.pron}`,
        takeaway: `So, remember: ${w.word} = ${w.bn}`
      },
      examples,
      structure: {
        pattern: `${w.word} (${w.pron}) → ${w.bn}`,
        items: [
          w.syn ? `Synonym (একই অর্থ): ${w.syn}` : `Pronunciation: ${w.pron}`,
          w.ant ? `Antonym (বিপরীত অর্থ): ${w.ant}` : `Lesson: ${lesson.title}`
        ],
        note: 'Say the word aloud with its Bangla meaning 3 times.'
      },
      mistakes: [
        {
          wrong: w.ant ? `Mixing up “${w.word}” with its opposite “${w.ant}”.` : `Skipping pronunciation practice for “${w.word}”.`,
          right: `${w.word} (${w.pron}) = ${w.bn}`,
          why: w.syn ? `Link “${w.word}” directly with “${w.syn}” so you never confuse them.` : `Repeat “${w.word}” slowly using the Bangla pronunciation “${w.pron}”.`
        }
      ],
      quizInstruction: `Practice “${w.word}” with 5 quick questions.`,
      quiz,
      trick: `Whenever you want to say “${w.bn}”, immediately think of “${w.word}” (${w.pron}).`,
      trickExample: `Remember: ${w.word} = ${w.bn}${w.syn ? ` ≈ ${w.syn}` : ''}.`
    };
  }

  let ddCurrentWord = null;
  let ddAnswers = {};
  let ddSubmitted = false;
  let ddReviewOnly = false;

  function setSrsLevel(no, level, days) {
    if (!state.srs) state.srs = {};
    state.srs[String(no)] = {
      level,
      nextReview: Date.now() + days * 86400000,
      updatedAt: Date.now()
    };
    if (level === 'mastered') masteredSet.add(no);
    saveState();
  }

  function openDeepDive(no) {
    const w = WORD_BY_NO.get(no);
    if (!w) return;
    ddCurrentWord = w;
    ddAnswers = {};
    ddSubmitted = false;
    ddReviewOnly = false;
    const curated = CURATED_DEEP_DIVE[w.word.toLowerCase()];
    const dd = curated || buildAutoDeepDive(w);
    renderDeepDive(w, dd, !!curated);
    deepDiveModal.classList.remove('hidden');
  }

  // Accurate Part-of-Speech detector so we NEVER generate broken verb sentences for adjectives/nouns!
  const KNOWN_ADJ = new Set([
    'ancient','old','new','big','large','small','little','huge','enormous','tiny','wide','broad','narrow','tight','loose','thick','thin',
    'sparse','straight','direct','tasty','delicious','tasteless','bland','fresh','hot','cold','chilly','warm','mild','cool','wet','damp','dry',
    'hungry','full','soft','hard','tough','clean','spotless','dirty','filthy','neat','tidy','messy','quiet','silent','noisy','loud','bright',
    'sunny','dark','dim','comfortable','cosy','uncomfortable','unpleasant','cheap','inexpensive','expensive','costly','genuine','real','fake','false',
    'available','obtainable','unavailable','near','close','far','distant','fast','quick','slow','sluggish','safe','secure','dangerous','risky',
    'crowded','packed','empty','vacant','early','late','fit','sick','ill','strong','powerful','weak','feeble','awake','alert','asleep',
    'energetic','active','tired','exhausted','well','fine','unwell','poorly','happy','glad','sad','unhappy','excited','thrilled','bored',
    'calm','relaxed','nervous','anxious','hopeful','optimistic','pessimistic','hopeless','pleased','satisfied','disappointed','kind','caring',
    'heartless','polite','courteous','rude','impolite','friendly','welcoming','hostile','unfriendly','honest','truthful','dishonest','deceitful',
    'generous','brave','bold','timid','fearful','clever','smart','silly','foolish','patient','tolerant','impatient','intolerant','humble','modest',
    'proud','arrogant','cheerful','lively','gloomy','miserable','clear','cloudless','cloudy','overcast','gentle','light','fierce','violent',
    'pleasant','lovely','awful','terrible','busy','occupied','free','ready','prepared','unprepared','possible','feasible','impossible','certain',
    'sure','uncertain','unsure','simple','easy','difficult','beautiful','pretty','ugly','unattractive','interesting','fascinating','boring','dull',
    'important','significant','unimportant','minor','major','right','correct','wrong','incorrect','usual','normal','unusual','strange','lucky',
    'unlucky','unfortunate','exciting','thrilling','disappointing','frustrating','sweet','bitter','harsh','dear','daily','everyday','regular',
    'irregular','gradual','sudden','abrupt','steady','stable','unstable','rapid','swift','substantial','considerable','slight','constant','fixed',
    'variable','abundant','plentiful','scarce','limited','sufficient','adequate','insufficient','numerous','many','few','accurate','precise',
    'inaccurate','reliable','dependable','unreliable','valid','sound','invalid','flawed','objective','impartial','biased','logical','rational',
    'illogical','irrational','relevant','related','irrelevant','unrelated','obvious','evident','obscure','unclear','likely','probable','unlikely',
    'improbable','educated','literate','uneducated','compulsory','mandatory','optional','practical','advanced','higher','basic','elementary',
    'natural','artificial','sustainable','unsustainable','urban','rural','domestic','internal','foreign','external','local','regional','global',
    'worldwide','inhabited','deserted','central','inner','outer','equal','equivalent','unequal','uneven','fair','just','unfair','unjust',
    'wealthy','affluent','poor','beneficial','helpful','harmful','damaging','mental','psychological','physical','bodily','temporary','permanent',
    'lasting','modern','contemporary','outdated','obsolete','manual','innovative','original','conventional','traditional','complex','complicated',
    'straightforward','uncomplicated','legal','lawful','illegal','unlawful','innocent','guilty','recent','diverse','varied','uniform','familiar',
    'known','unfamiliar','unknown','common','widespread','rare','uncommon','native','imported','intentional','deliberate','accidental','unintended',
    'immediate','indirect','secondary','positive','favourable','negative','similar','alike','different','distinct','identical','same','dissimilar',
    'superior','better','inferior','worse','comparable','parallel','contrary','general','specific','particular','restricted','occasional',
    'continuous','brief','fertile','productive','visible','noticeable','invisible','hidden','shallow','deep','profound','solid','firm','liquid',
    'fluid','wild','tame','living','harmless','public','private','independent','accessible','reachable','inaccessible','unreachable','voluntary',
    'willing','forced','strict','rigid','flexible','adaptable','essential','vital','unnecessary','needless','effective','successful','ineffective',
    'unsuccessful','valuable','useful','useless','worthless','severe','serious','desirable','wanted','undesirable','unwanted','previous','earlier',
    'initial','first','final','last','past','former','future','forthcoming','partial','confident','assured','hesitant','fluent','smooth','broken',
    'expressive','flat','formal','official','informal','casual','passive','inactive','entertaining','amusing','tedious','tiresome','convincing',
    'unconvincing','credible','believable','incredible','unbelievable','consistent','sharp','crisp','blurry','fuzzy','horizontal','level','vertical',
    'upright','constructive','destructive','prompt','delayed','memorable','unforgettable','ordinary','intelligent','stupid','respectful',
    'disrespectful','insulting','appropriate','suitable','inappropriate','unsuitable','agreeable','acceptable','unacceptable','qualified','eligible',
    'experienced','inexperienced','senior','junior','skilled','diligent','hardworking','lazy','idle','punctual','timely','careful','cautious',
    'careless','reckless','responsible','accountable','irresponsible','efficient','inefficient','wasteful','decisive','absent','missing',
    'affordable','reasonable','unaffordable','loyal','faithful','disloyal','standard','perfect','flawless','defective','faulty','ethical','moral',
    'immoral','transparent','secretive','guarded','professional','competent','capable','incapable','profitable','lucrative','unprofitable',
    'realistic','impractical','unrealistic','ambitious','driven','authorised','approved','forbidden'
  ]);

  function detectPOS(w) {
    const wl = w.word.toLowerCase();
    if (CURATED_DEEP_DIVE && CURATED_DEEP_DIVE[wl] && CURATED_DEEP_DIVE[wl].pos) {
      return CURATED_DEEP_DIVE[wl].pos.toLowerCase();
    }
    if (KNOWN_ADJ.has(wl)) return 'adjective';
    if (wl.endsWith('ly') && wl.length > 4 && !KNOWN_ADJ.has(wl)) return 'adverb';
    if (/(tion|sion|ment|ness|ity|ance|ence|ship|ism|ist|hood|logy|ture)$/.test(wl)) return 'noun';
    if (/(ise|ize|ify|ate)$/.test(wl)) return 'verb';
    if (/(able|ible|ful|less|ous|ive|ical|ant|ent)$/.test(wl)) return 'adjective';
    if (/(ing|ed)$/.test(wl) && wl.length > 4) return 'participle';
    return 'general';
  }

  // Dictionary-style Extra Examples (5 fresh sentences) + Usage Patterns for ALL 2,000 words
  function buildUsageAndPatterns(w) {
    const word = w.word;
    const wl = word.toLowerCase();
    const curatedDD = CURATED_DEEP_DIVE && CURATED_DEEP_DIVE[wl];
    if (curatedDD && curatedDD.extraExamples && curatedDD.usagePatterns) {
      return {
        examples: curatedDD.extraExamples,
        adverbs: curatedDD.usagePatterns.adverbs || [],
        verbs: curatedDD.usagePatterns.verbs || [],
        phrases: curatedDD.usagePatterns.phrases || []
      };
    }

    const CURATED_PATTERNS = {
      implement: {
        examples: [
          'The office hopes to implement the updated schedule before Monday.',
          'Our team worked hard to implement a smoother booking process.',
          'Some rules sound great on paper but prove tricky to implement.',
          'Schools have widely implemented digital attendance tools this year.',
          'If we implement this change properly, everyone will save time.'
        ],
        adverbs: ['properly', 'fully', 'correctly', 'widely', 'effectively'],
        verbs: ['decide to', 'agree to', 'plan to', 'try to', 'fail to'],
        phrases: ['easily implemented', 'poorly implemented', 'successfully implemented']
      },
      abolish: {
        examples: [
          'Students asked the council to abolish the late-arrival penalty.',
          'The board voted to abolish outdated paperwork across departments.',
          'Many countries took decades to abolish unfair trade barriers.',
          'Critics argue the fee should be abolished rather than reduced.',
          'Will the new committee actually abolish that rule this summer?'
        ],
        adverbs: ['completely', 'officially', 'gradually', 'formally'],
        verbs: ['vote to', 'decide to', 'refuse to', 'demand to'],
        phrases: ['completely abolished', 'officially abolished', 'long abolished']
      }
    };

    if (CURATED_PATTERNS[wl]) return CURATED_PATTERNS[wl];

    const pos = detectPOS(w);
    const synHint = w.syn ? ` (similar to “${w.syn}”)` : '';

    if (pos === 'adjective' || pos === 'participle') {
      return {
        examples: [
          `This example shows a very ${wl} situation in everyday life.`,
          `People often describe that place or idea as ${wl}.`,
          `The report pointed out a ${wl} detail that many readers noticed.`,
          `Is it really ${wl}, or is it just the opposite${w.ant ? ` (${w.ant})` : ''}?`,
          `Using the adjective “${word}” before a noun makes your description clearer.`
        ],
        adverbs: [`very ${wl}`, `quite ${wl}`, `fairly ${wl}`, `truly ${wl}`],
        verbs: [`is ${wl}`, `looks ${wl}`, `seems ${wl}`, `becomes ${wl}`],
        phrases: [`a ${wl} example`, `a ${wl} place`, `${wl} condition`]
      };
    }
    if (pos === 'adverb') {
      return {
        examples: [
          `She explained the final step ${wl} so everyone could follow.`,
          `The project progressed ${wl} once the schedule was clear.`,
          `Please review each answer ${wl} before submitting your work.`,
          `Local teams responded ${wl} to the sudden change in weather.`,
          `Speaking ${wl} helps listeners trust your message.`
        ],
        adverbs: ['very', 'quite', 'more', 'too'],
        verbs: [`act ${wl}`, `speak ${wl}`, `work ${wl}`, `respond ${wl}`],
        phrases: [`${wl} done`, `${wl} managed`, `used ${wl}`]
      };
    }
    if (pos === 'noun') {
      return {
        examples: [
          `Strong ${wl} makes everyday teamwork much easier.`,
          `The teacher highlighted the value of ${wl}${synHint}.`,
          `Good ${wl} often takes steady practice and patience.`,
          `Without clear ${wl}, even simple plans can slow down.`,
          `They measured how ${wl} improved results over six months.`
        ],
        adverbs: ['strong', 'clear', 'real', 'steady', 'full'],
        verbs: [`build ${wl}`, `show ${wl}`, `improve ${wl}`, `require ${wl}`],
        phrases: [`lack of ${wl}`, `sense of ${wl}`, `level of ${wl}`]
      };
    }
    if (pos === 'verb') {
      return {
        examples: [
          `Try to ${wl} carefully when handling an important task.`,
          `Good habits make it easier to ${wl}${synHint} every day.`,
          `The manager explained how to ${wl} without wasting time.`,
          `We need to ${wl} properly before the final deadline arrives.`,
          `How would you ${wl} this in a simple real-life situation?`
        ],
        adverbs: ['properly', 'clearly', 'quickly', 'carefully', 'easily'],
        verbs: [`decide to ${wl}`, `try to ${wl}`, `learn to ${wl}`, `need to ${wl}`],
        phrases: [`easy to ${wl}`, `hard to ${wl}`, `ready to ${wl}`]
      };
    }
    // Safe fallback for uncertain POS — NEVER force broken "try to <word>" grammar!
    return {
      examples: [
        `Meaning check: “${word}” means “${w.bn}”${synHint}.`,
        w.syn ? `Compare “${word}” with its close synonym “${w.syn}”.` : `Say “${word}” aloud with its pronunciation (${w.pron}).`,
        w.ant ? `Contrast “${word}” with its opposite “${w.ant}”.` : `Look up how “${word}” is used in your current lesson.`,
        `Practice writing your own sentence below using “${word}” naturally.`,
        `Double-check the part of speech of “${word}” before using it in a sentence.`
      ],
      adverbs: w.syn ? [`≈ ${w.syn}`] : ['everyday use'],
      verbs: w.ant ? [`≠ ${w.ant}`] : [`${w.bn}`],
      phrases: [`${word} (${w.bn})`]
    };
  }

  function renderUsagePatternsHTML(w) {
    const up = buildUsageAndPatterns(w);
    const pos = detectPOS(w);
    const secondLabel = pos === 'adjective' || pos === 'participle'
      ? `Linking Verb + ${w.word}`
      : pos === 'verb'
        ? `Verb + ${w.word}`
        : `Key Associations`;
    return `
      <div class="dd-sec">
        <div class="dd-sec-title">➕ Extra Examples (5)</div>
        <div class="ex-extra-list">
          ${up.examples.map((ex, i) => `
            <div class="ex-extra-item">
              <span><strong>${i + 1}.</strong> ${esc(ex)}</span>
              <button class="sent-speak-mini" data-ddspeak="${esc(ex)}" aria-label="Listen">${SPEAKER_SVG}</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="dd-sec">
        <div class="dd-sec-title">🧩 Usage Patterns &amp; Collocations</div>
        <div class="coll-group">
          <div class="coll-label">${pos === 'adjective' ? 'Adverb + Adjective' : 'Adverb / Modifier'}</div>
          <div class="coll-chips">${up.adverbs.map((x) => `<span class="coll-chip">${esc(x)}</span>`).join('')}</div>
        </div>
        <div class="coll-group">
          <div class="coll-label">${esc(secondLabel)}</div>
          <div class="coll-chips">${up.verbs.map((x) => `<span class="coll-chip">${esc(x)}</span>`).join('')}</div>
        </div>
        <div class="coll-group">
          <div class="coll-label">Common Phrases</div>
          <div class="coll-chips">${up.phrases.map((x) => `<span class="coll-chip">${esc(x)}</span>`).join('')}</div>
        </div>
      </div>
    `;
  }

  function renderDeepDive(w, dd, isCurated) {
    ddTitle.textContent = w.word;
    ddSub.textContent = `#${w.no} • ${w.pron}${dd.ipa ? ` • ${dd.ipa}` : ''} • ${isCurated ? 'Full 10-Section Lesson' : 'Quick Deep Dive'}`;
    const totalQ = dd.quiz.length;
    const score = ddSubmitted ? dd.quiz.reduce((acc, q, idx) => acc + (ddAnswers[idx] === q.ans ? 1 : 0), 0) : 0;
    const pct = ddSubmitted ? Math.round((score / totalQ) * 100) : 0;
    const userSent = (state.userSentences && state.userSentences[String(w.no)]) || '';
    const srsEntry = (state.srs && state.srs[String(w.no)]) || null;

    const everydayRows = dd.everydayExamples || (dd.examples || []).map((ex) => ({ type: '💬', en: ex.en, bn: ex.bn }));
    const visibleQuiz = ddReviewOnly && ddSubmitted
      ? dd.quiz.map((q, qi) => ({ q, qi })).filter(({ q, qi }) => ddAnswers[qi] !== q.ans)
      : dd.quiz.map((q, qi) => ({ q, qi }));

    ddContent.innerHTML = `
      <div class="dd-hero">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <span class="dd-formula">${esc(dd.formula)}</span>
          <button class="speak-btn" id="ddSpeakWord" style="width:36px;height:36px;" aria-label="Pronounce">${SPEAKER_SVG}</button>
        </div>
        <div class="dd-intro">${esc(dd.intro)}</div>
        <div class="dd-bn-big">${esc(dd.bnMeaning)}</div>
      </div>

      ${renderNuanceBoxHTML(w, true)}

      <div class="dd-sec">
        <div class="dd-sec-title"><span class="dd-num">01</span>${esc(dd.logic.title)}</div>
        <div class="dd-logic-box">
          ${dd.logic.story ? `<p style="margin-bottom:6px;">${esc(dd.logic.story)}</p>` : ''}
          ${dd.logic.flow ? `<div class="dd-flow-pill">${esc(dd.logic.flow)}</div>` : ''}
          <div><strong>${esc(dd.logic.exampleEn)}</strong></div>
          <div class="bn">${esc(dd.logic.exampleBn)}</div>
          <div style="margin-top:6px;font-weight:800;color:var(--primary);">${esc(dd.logic.takeaway)}</div>
        </div>
      </div>

      ${dd.wordForms ? `
        <div class="dd-sec">
          <div class="dd-sec-title"><span class="dd-num">02</span>Word Forms</div>
          <table class="dd-table">
            <thead><tr><th>Form</th><th>Word</th><th>বাংলা অর্থ</th></tr></thead>
            <tbody>
              ${dd.wordForms.map((f) => `<tr><td>${esc(f.form)}</td><td><strong>${esc(f.word)}</strong></td><td>${esc(f.bn)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      ${dd.collocations ? `
        <div class="dd-sec">
          <div class="dd-sec-title"><span class="dd-num">03</span>Common Collocations</div>
          <table class="dd-table">
            <thead><tr><th>English</th><th>বাংলা</th></tr></thead>
            <tbody>
              ${dd.collocations.map((c) => `<tr><td><strong>${esc(c.en)}</strong></td><td>${esc(c.bn)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      <div class="dd-sec">
        <div class="dd-sec-title"><span class="dd-num">${dd.wordForms ? '04' : '02'}</span>Everyday Examples</div>
        <table class="dd-table">
          <thead><tr><th>Type</th><th>English &amp; Bengali</th></tr></thead>
          <tbody>
            ${everydayRows.map((ex) => `
              <tr>
                <td style="white-space:nowrap;font-weight:700;font-size:0.76rem;">${esc(ex.type)}</td>
                <td>
                  <div style="display:flex;gap:6px;align-items:flex-start;">
                    <button class="sent-speak-mini" data-ddspeak="${esc(ex.en)}" aria-label="Listen">${SPEAKER_SVG}</button>
                    <div>
                      <div style="font-weight:700;">${esc(ex.en)}</div>
                      <div style="color:var(--text-muted);font-size:0.8rem;margin-top:2px;">${esc(ex.bn)}</div>
                    </div>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="dd-sec">
        <div class="dd-sec-title"><span class="dd-num">${dd.wordForms ? '05' : '03'}</span>Sentence Structure</div>
        ${dd.structures ? dd.structures.map((st) => `
          <div class="dd-struct-card">
            <div class="st-lbl">${esc(st.label)}</div>
            <div class="st-fml">${esc(st.formula)}</div>
            <div class="st-ex">${esc(st.example)}</div>
          </div>
        `).join('') : `
          <div class="dd-pattern">${esc(dd.structure.pattern)}</div>
          <ul style="padding-left:18px;font-size:0.84rem;line-height:1.55;">
            ${dd.structure.items.map((it) => `<li>${esc(it)}</li>`).join('')}
          </ul>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:6px;">${esc(dd.structure.note)}</div>
        `}
      </div>

      ${dd.similarWords ? `
        <div class="dd-sec">
          <div class="dd-sec-title"><span class="dd-num">06</span>Similar Words &amp; Differences ⭐</div>
          <table class="dd-table">
            <thead><tr><th>Word</th><th>Meaning</th><th>Usage</th></tr></thead>
            <tbody>
              ${dd.similarWords.map((sw) => `<tr><td><strong>${esc(sw.word)}</strong></td><td>${esc(sw.bn)}</td><td>${esc(sw.usage)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      <div class="dd-sec">
        <div class="dd-sec-title"><span class="dd-num">${dd.wordForms ? '07' : '04'}</span>Common Mistakes</div>
        ${dd.mistakes.map((m) => `
          <div class="dd-mistake">
            <div class="dd-wrong">✗ ${esc(m.wrong)}</div>
            <div class="dd-right">✓ ${esc(m.right)}</div>
            <div class="dd-why">${esc(m.why)}</div>
          </div>
        `).join('')}
      </div>

      <div class="dd-trick-yellow">
        <strong>${dd.wordForms ? '08. ' : ''}💡 Memory Trick:</strong> ${esc(dd.trick)}<br/>
        <div style="margin-top:5px;"><em>${esc(dd.trickExample)}</em></div>
      </div>

      ${renderUsagePatternsHTML(w)}

      <div class="dd-sec">
        <div class="dd-sec-title"><span class="dd-num">${dd.wordForms ? '09' : '05'}</span>Practice Yourself</div>
        <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px;">${esc(dd.quizInstruction)}</div>
        ${visibleQuiz.length === 0 ? `<div class="own-sent-saved">🎉 সব প্রশ্নের উত্তর সঠিক হয়েছে! কোনো ভুল নেই।</div>` : visibleQuiz.map(({ q, qi }) => {
          const chosen = ddAnswers[qi];
          const isWrong = ddSubmitted && chosen !== q.ans;
          return `
            <div class="dd-q-item">
              ${q.type ? `<div style="font-size:0.7rem;font-weight:800;color:var(--primary);text-transform:uppercase;margin-bottom:2px;">Q${qi + 1}. ${esc(q.type)}</div>` : ''}
              <div class="dd-q-text">${esc(q.q)}</div>
              <div style="display:flex;flex-direction:column;gap:6px;">
                ${q.opts.map((opt, oi) => {
                  let cls = '';
                  if (ddSubmitted) {
                    if (oi === q.ans) cls = 'correct';
                    else if (chosen === oi) cls = 'wrong';
                  } else if (chosen === oi) {
                    cls = 'selected';
                  }
                  const dot = ddSubmitted ? (oi === q.ans ? '✓' : (chosen === oi ? '✗' : '○')) : (chosen === oi ? '●' : '○');
                  return `<button type="button" class="dd-radio-opt ${cls}" data-ddq="${qi}" data-ddo="${oi}" ${ddSubmitted ? 'disabled' : ''}><span>${dot}</span><span>${esc(opt)}</span></button>`;
                }).join('')}
              </div>
              ${isWrong && q.why ? `<div class="dd-q-why">💡 ${esc(q.why)}</div>` : ''}
            </div>
          `;
        }).join('')}

        ${!ddSubmitted
          ? `<button class="btn btn-primary btn-full" id="ddSubmitQuiz" style="margin-top:8px;">Submit Answer</button>`
          : `<div class="dd-score-bar" style="flex-direction:column;align-items:stretch;gap:8px;">
               <div style="display:flex;justify-content:space-between;align-items:center;">
                 <span>🏆 Your Score — ${score}/${totalQ}</span>
                 <span style="color:var(--primary);">Progress ${pct}%</span>
               </div>
               <div class="progress-bar" style="margin:0;"><div class="progress-fill" style="width:${pct}%"></div></div>
               <div style="display:flex;gap:8px;">
                 <button class="btn btn-sm btn-outline btn-full" id="ddRetryQuiz">Try Again</button>
                 <button class="btn btn-sm btn-primary btn-full" id="ddReviewMistakes">${ddReviewOnly ? 'Show All' : 'Review Mistakes'}</button>
               </div>
             </div>`
        }
      </div>

      <div class="dd-sec">
        <div class="dd-sec-title"><span class="dd-num">${dd.wordForms ? '10' : '06'}</span>✍️ Write Your Own Sentence</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px;">Use <strong>${esc(w.word)}</strong> in your own sentence.</div>
        ${userSent ? `<div class="own-sent-saved" style="margin-bottom:6px;">✅ Saved: ${esc(userSent)}</div>` : ''}
        <div class="own-sent-box">
          <input type="text" id="ddOwnInput" placeholder="Type your sentence here..." value="${esc(userSent)}" />
          <button class="btn btn-sm btn-primary" id="ddOwnSave">Check My Sentence</button>
        </div>
        <div id="ddOwnFeedback" style="margin-top:8px;"></div>
      </div>

      <div class="dd-sec">
        <div class="dd-sec-title">🔄 Save Learning Progress (Spaced Repetition)</div>
        <div class="srs-grid">
          <button type="button" class="srs-btn diff ${srsEntry && srsEntry.level === 'difficult' ? 'active' : ''}" data-srs="difficult" data-days="1">🔴 Difficult<small>আগামীকাল</small></button>
          <button type="button" class="srs-btn learn ${srsEntry && srsEntry.level === 'learning' ? 'active' : ''}" data-srs="learning" data-days="3">🟡 Learning<small>৩ দিন পর</small></button>
          <button type="button" class="srs-btn mast ${srsEntry && srsEntry.level === 'mastered' ? 'active' : ''}" data-srs="mastered" data-days="7">🟢 Mastered<small>৭ দিন পর</small></button>
        </div>
      </div>
    `;

    document.getElementById('ddSpeakWord').onclick = () => speak(w.word);
    ddContent.querySelectorAll('[data-ddspeak]').forEach((b) => {
      b.onclick = () => speak(b.dataset.ddspeak);
    });
    ddContent.querySelectorAll('[data-ddq]').forEach((b) => {
      b.onclick = () => {
        if (ddSubmitted) return;
        ddAnswers[Number(b.dataset.ddq)] = Number(b.dataset.ddo);
        renderDeepDive(w, dd, isCurated);
      };
    });
    const subBtn = document.getElementById('ddSubmitQuiz');
    if (subBtn) subBtn.onclick = () => {
      ddSubmitted = true;
      const sc = dd.quiz.reduce((acc, q, idx) => acc + (ddAnswers[idx] === q.ans ? 1 : 0), 0);
      state.quizAttemptTotal += dd.quiz.length;
      state.quizCorrectTotal += sc;
      saveState();
      renderDeepDive(w, dd, isCurated);
    };
    const retryBtn = document.getElementById('ddRetryQuiz');
    if (retryBtn) retryBtn.onclick = () => {
      ddAnswers = {};
      ddSubmitted = false;
      ddReviewOnly = false;
      renderDeepDive(w, dd, isCurated);
    };
    const revBtn = document.getElementById('ddReviewMistakes');
    if (revBtn) revBtn.onclick = () => {
      ddReviewOnly = !ddReviewOnly;
      renderDeepDive(w, dd, isCurated);
    };
    ddContent.querySelectorAll('[data-srs]').forEach((b) => {
      b.onclick = () => {
        const lvl = b.dataset.srs;
        const days = Number(b.dataset.days);
        setSrsLevel(w.no, lvl, days);
        showToast(lvl === 'difficult' ? 'Marked Difficult — আগামীকাল রিভিশন!' : lvl === 'learning' ? 'Marked Learning — ৩ দিন পর রিভিশন!' : 'Marked Mastered — ৭ দিন পর রিভিশন! 🎉');
        renderDeepDive(w, dd, isCurated);
      };
    });

    function checkOwnSentence(raw, targetWord) {
      const issues = [];
      let fixed = raw.trim().replace(/\s{2,}/g, ' ');
      if (raw !== fixed && raw.trim() !== fixed) {
        issues.push('Removed extra spaces (অতিরিক্ত স্পেস সরানো হয়েছে)।');
      }
      const words = fixed.split(/\s+/).filter(Boolean);
      if (words.length < 3) {
        return { blocking: true, original: raw, corrected: '', issues: [`Write a full sentence with at least 3 words using “${targetWord}” (কমপক্ষে ৩টি শব্দের একটি পূর্ণ বাক্য লিখুন)।`] };
      }

      // Check typo like "horad" -> "hoard"
      if (/\bhorad\b/i.test(fixed)) {
        fixed = fixed.replace(/\bhorad\b/gi, 'hoard');
        issues.push('Spelling fixed: “horad” → “hoard” (বানান ঠিক করা হয়েছে)।');
      }

      // Check target word usage
      const lower = fixed.toLowerCase();
      const tw = targetWord.toLowerCase();
      const stem = tw.length > 4 ? tw.slice(0, -1) : tw;
      const usesWord = lower.includes(tw) || lower.includes(stem);
      if (!usesWord) {
        issues.push(`Please include the word “${targetWord}” in your sentence (বাক্যে “${targetWord}” শব্দটি ব্যবহার করুন)।`);
      }

      // Nuance & phrasing checks (including "hoard your money" + "at least something per month")
      if (/\bhoard\s+(your|my|his|her|their|our)\s+money\b/i.test(fixed)) {
        fixed = fixed.replace(/\bhoard(\s+(?:your|my|his|her|their|our)\s+money)\b/gi, 'save$1');
        issues.push('Word choice: “hoard money” sounds negative (কৃপণভাবে/লুকিয়ে জমানো)। For healthy saving, use “save”.');
      }
      if (/\bat least something per month\b/i.test(fixed)) {
        fixed = fixed.replace(/\bat least something per month\b/gi, 'at least a little every month');
        issues.push('More natural phrasing: “at least something per month” → “at least a little every month”.');
      }
      if (/\bper month\b/i.test(fixed) && /\b(try to|save|hoard)\b/i.test(fixed)) {
        fixed = fixed.replace(/\bper month\b/gi, 'every month');
        issues.push('More natural in everyday English: “per month” → “every month”.');
      }

      // Common learner grammar fixes
      const rules = [
        [/\bi\b/g, 'I', 'Capitalized pronoun “I”.'],
        [/\bdont\b/gi, "don't", 'Added apostrophe in “don\'t”.'],
        [/\bcant\b/gi, "can't", 'Added apostrophe in “can\'t”.'],
        [/\bwont\b/gi, "won't", 'Added apostrophe in “won\'t”.'],
        [/\bim\b/gi, "I'm", 'Corrected “im” → “I\'m”.'],
        [/\bthere is many\b/i, 'there are many', 'Use “there are many” for plural nouns.'],
        [/\bi have garden\b/i, 'I have a garden', 'Add article “a” before countable noun “garden”.'],
        [/\bsitting on the garden\b/i, 'sitting in the garden', 'Use “in the garden”, not “on the garden”.']
      ];
      for (const [re, rep, note] of rules) {
        if (re.test(fixed)) {
          fixed = fixed.replace(re, rep);
          issues.push(note);
        }
      }

      // Capitalize first letter
      if (/^[a-z]/.test(fixed)) {
        fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1);
        issues.push('Capitalized the first letter (বাক্যের প্রথম অক্ষর বড় হাতের হবে)।');
      }
      // Ending punctuation
      if (!/[.!?]$/.test(fixed)) {
        fixed += '.';
        issues.push('Added a full stop (.) at the end (শেষে ফুলস্টপ যোগ করা হয়েছে)।');
      }

      return { blocking: !usesWord && !/\bhoard\b/i.test(raw), original: raw.trim(), corrected: fixed, issues };
    }

    document.getElementById('ddOwnSave').onclick = () => {
      const val = document.getElementById('ddOwnInput').value.trim();
      const fb = document.getElementById('ddOwnFeedback');
      if (!state.userSentences) state.userSentences = {};
      if (!val) {
        delete state.userSentences[String(w.no)];
        saveState();
        renderDeepDive(w, dd, isCurated);
        return;
      }

      const check = checkOwnSentence(val, w.word);
      if (check.issues.length === 0) {
        state.userSentences[String(w.no)] = check.corrected;
        saveState();
        showToast('Great sentence! Saved ✓');
        renderDeepDive(w, dd, isCurated);
        return;
      }

      if (check.blocking) {
        fb.innerHTML = `<div style="background:#fff1f2;border:1.5px solid #fda4af;border-radius:10px;padding:10px 12px;font-size:13px;color:#9f1239;">
          <strong>⚠️ Not saved yet — please fix:</strong>
          <ul style="margin:6px 0 0 18px;">${check.issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
        </div>`;
        showToast('Please fix your sentence first');
        return;
      }

      fb.innerHTML = `<div style="background:#fffbeb;border:1.5px solid #fcd34d;border-radius:10px;padding:10px 12px;font-size:13px;color:#78350f;">
        <strong>✏️ Suggestion found — not saved yet:</strong>
        <div style="margin:5px 0 2px;color:#b91c1c;">❌ Yours: ${esc(check.original)}</div>
        <div style="margin:0 0 6px;color:#047857;"><strong>✅ Better: ${esc(check.corrected)}</strong></div>
        <ul style="margin:0 0 8px 18px;">${check.issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" id="ddAcceptFix">Use &amp; Save Corrected</button>
          <button class="btn btn-sm" id="ddEditAgain" style="border:1px solid #d1d5db;background:#fff;color:#111827;">Edit Again</button>
        </div>
      </div>`;
      document.getElementById('ddAcceptFix').onclick = () => {
        state.userSentences[String(w.no)] = check.corrected;
        saveState();
        showToast('Corrected sentence saved! ✓');
        renderDeepDive(w, dd, isCurated);
      };
      document.getElementById('ddEditAgain').onclick = () => {
        document.getElementById('ddOwnInput').focus();
      };
    };
  }

  document.getElementById('closeDdBtn').onclick = () => deepDiveModal.classList.add('hidden');
  document.getElementById('ddBackdrop').onclick = () => deepDiveModal.classList.add('hidden');

  // ===== GLOBAL TOP SEARCH BAR =====
  const gsInput = document.getElementById('globalSearchInput');
  const gsClear = document.getElementById('globalSearchClear');
  const gsResults = document.getElementById('globalSearchResults');

  function matchWord(w, q) {
    return (
      w.word.toLowerCase().includes(q) ||
      w.bn.toLowerCase().includes(q) ||
      w.pron.toLowerCase().includes(q) ||
      (w.syn && w.syn.toLowerCase().includes(q)) ||
      (w.ant && w.ant.toLowerCase().includes(q)) ||
      String(w.no) === q.replace(/^#/, '')
    );
  }

  function renderGlobalSearch() {
    const q = gsInput.value.trim().toLowerCase();
    gsClear.classList.toggle('hidden', !q);
    if (!q) {
      gsResults.classList.add('hidden');
      gsResults.innerHTML = '';
      return;
    }
    const matches = ALL_WORDS.filter((w) => matchWord(w, q));
    if (matches.length === 0) {
      gsResults.innerHTML = `<div class="gs-empty">No matching word found for “${esc(gsInput.value.trim())}”.</div>`;
      gsResults.classList.remove('hidden');
      return;
    }
    const shown = matches.slice(0, 25);
    gsResults.innerHTML =
      `<div style="font-size:0.72rem;color:var(--text-muted);font-weight:700;padding:2px 8px 6px;">Found ${matches.length} word${matches.length === 1 ? '' : 's'} across all 100 lessons</div>` +
      shown.map((w) => `
        <div class="gs-item" data-gs-open="${w.no}">
          <div style="min-width:0;flex:1;">
            <div class="gs-word">${esc(w.word)} <span class="gs-meta">(#${w.no} • ${esc(w.pron)})</span></div>
            <div class="gs-bn">${esc(w.bn)}</div>
          </div>
          <div class="gs-actions">
            <button class="sent-speak-mini" data-gs-speak="${esc(w.word)}" aria-label="Listen">${SPEAKER_SVG}</button>
            <button class="gs-jump" data-gs-lesson="${w.lesson}">L${String(w.lesson).padStart(2, '0')}</button>
          </div>
        </div>
      `).join('');
    gsResults.classList.remove('hidden');

    gsResults.querySelectorAll('[data-gs-speak]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        speak(b.dataset.gsSpeak);
      };
    });
    gsResults.querySelectorAll('[data-gs-lesson]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const lid = Number(b.dataset.gsLesson);
        gsResults.classList.add('hidden');
        goTab('lessons', { lessonId: lid });
      };
    });
    gsResults.querySelectorAll('[data-gs-open]').forEach((row) => {
      row.onclick = () => {
        const no = Number(row.dataset.gsOpen);
        gsResults.classList.add('hidden');
        openDeepDive(no);
      };
    });
  }

  if (gsInput) {
    gsInput.addEventListener('input', renderGlobalSearch);
    gsInput.addEventListener('focus', () => {
      if (gsInput.value.trim()) renderGlobalSearch();
    });
    gsInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        gsResults.classList.add('hidden');
        gsInput.blur();
      } else if (e.key === 'Enter') {
        const q = gsInput.value.trim().toLowerCase();
        if (q) {
          const first = ALL_WORDS.find((w) => matchWord(w, q));
          if (first) {
            gsResults.classList.add('hidden');
            openDeepDive(first.no);
          }
        }
      }
    });
  }
  if (gsClear) {
    gsClear.onclick = () => {
      gsInput.value = '';
      renderGlobalSearch();
      gsInput.focus();
    };
  }
  document.addEventListener('click', (e) => {
    const wrap = document.getElementById('globalSearchWrap');
    if (wrap && gsResults && !wrap.contains(e.target)) {
      gsResults.classList.add('hidden');
    }
  });

  // ===== EVENT LISTENERS =====
  navItems.forEach((btn) => {
    btn.onclick = () => goTab(btn.dataset.tab);
  });
  backBtn.onclick = () => {
    activeLessonId = null;
    render();
  };

  document.getElementById('themeBtn').onclick = () => {
    state.darkMode = !state.darkMode;
    applyTheme();
    saveState();
  };
  document.getElementById('settingsBtn').onclick = () => {
    settingsModal.classList.remove('hidden');
  };
  document.getElementById('closeSettingsBtn').onclick = () => {
    settingsModal.classList.add('hidden');
  };
  settingsModal.querySelector('.modal-backdrop').onclick = () => {
    settingsModal.classList.add('hidden');
  };
  document.getElementById('dailyGoalSelect').onchange = (e) => {
    state.dailyGoal = Number(e.target.value);
    saveState();
    render();
  };
  document.getElementById('speechRateSelect').onchange = (e) => {
    state.speechRate = Number(e.target.value);
    saveState();
  };
  document.getElementById('showPronToggle').onchange = (e) => {
    state.showPron = e.target.checked;
    saveState();
    render();
  };
  document.getElementById('darkModeToggle').onchange = (e) => {
    state.darkMode = e.target.checked;
    applyTheme();
    saveState();
  };
  document.getElementById('testVoiceBtn').onclick = () => speak('Welcome to ShobdoFlow. Keep learning English every day!');
  document.getElementById('resetProgressBtn').onclick = () => {
    if (confirm('Reset all mastered words, saved words, and streak?')) {
      masteredSet.clear();
      starredSet.clear();
      state = defaultState();
      saveState();
      applyTheme();
      settingsModal.classList.add('hidden');
      render();
      showToast('Progress reset');
    }
  };

  window.addEventListener('scroll', () => {
    document.querySelector('.top-bar').classList.toggle('scrolled', window.scrollY > 8);
  });

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.classList.remove('hidden');
  });
  installBtn.onclick = async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const res = await deferredInstallPrompt.userChoice;
    if (res.outcome === 'accepted') {
      installBtn.classList.add('hidden');
      showToast('App installed! Check your home screen 🎉');
    }
    deferredInstallPrompt = null;
  };

  // Service worker registration
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Boot
  applyTheme();
  buildFlashcardDeck();
  render();
})();
