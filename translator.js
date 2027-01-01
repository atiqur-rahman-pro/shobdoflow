// ══════════════════════════════════════════════════════════════════
// ShobdoFlow — Live Bangla Voice Translator
// Speak in Bangla (bn-BD) and simultaneously display text in:
//   • English (en)
//   • Chinese (zh-CN)
//   • Japanese (ja)
// Uses browser Web Speech API + free Google GTX / MyMemory translation
// with audio playback (🔊) and one-click Copy (📋).
// ══════════════════════════════════════════════════════════════════
(function () {
  const TARGETS = [
    { code: 'bn',    label: 'Bangla (বাংলা)',    flag: '🇧🇩', speech: 'bn-BD' },
    { code: 'en',    label: 'English',           flag: '🇺🇸', speech: 'en-US' },
    { code: 'zh-CN', label: 'Chinese (中文)',     flag: '🇨🇳', speech: 'zh-CN' },
    { code: 'ja',    label: 'Japanese (日本語)',  flag: '🇯🇵', speech: 'ja-JP' },
    { code: 'ar',    label: 'Arabic (العربية)',  flag: '🇸🇦', speech: 'ar-SA', rtl: true }
  ];

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let isListening = false;
  let selectedCodes = ['bn', 'en', 'zh-CN', 'ja', 'ar'];
  let translateTimer = null;
  let lastQuery = '';

  const modal = () => document.getElementById('liveTransModal');
  const openBtn = () => document.getElementById('openLiveTransBtn');
  const micBtn = () => document.getElementById('ltMicBtn');
  const statusEl = () => document.getElementById('ltStatus');
  const sourceEl = () => document.getElementById('ltSourceText');
  const resultsEl = () => document.getElementById('ltResults');
  const srcLangEl = () => document.getElementById('ltSourceLang');

  function renderLangToggles() {
    const wrap = document.getElementById('ltLangToggles');
    if (!wrap) return;
    wrap.innerHTML = TARGETS.map((t) => `
      <label class="lt-lang-chip ${selectedCodes.includes(t.code) ? 'active' : ''}">
        <input type="checkbox" value="${t.code}" ${selectedCodes.includes(t.code) ? 'checked' : ''} hidden />
        <span>${t.flag} ${t.label}</span>
      </label>
    `).join('');
    wrap.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const code = inp.value;
        if (inp.checked) {
          if (!selectedCodes.includes(code)) selectedCodes.push(code);
        } else {
          if (selectedCodes.length <= 1) { inp.checked = true; return; }
          selectedCodes = selectedCodes.filter((c) => c !== code);
        }
        renderLangToggles();
        const txt = sourceEl()?.value.trim();
        if (txt) translateAll(txt, true);
        else renderEmptyCards();
      });
    });
  }

  function renderEmptyCards() {
    const el = resultsEl();
    if (!el) return;
    el.innerHTML = TARGETS.filter((t) => selectedCodes.includes(t.code)).map((t) => `
      <div class="lt-card" data-code="${t.code}">
        <div class="lt-card-head">
          <span><strong>${t.flag} ${t.label}</strong></span>
          <div class="lt-card-actions">
            <button class="lt-mini-btn" disabled title="Listen">🔊</button>
            <button class="lt-mini-btn" disabled title="Copy">📋</button>
          </div>
        </div>
        <div class="lt-card-text lt-placeholder">Translation will appear here live...</div>
      </div>
    `).join('');
  }

  async function translateOne(text, sl, tl) {
    // 1. Try Google Translate public GTX endpoint (fast, accurate for bn -> en/zh/ja)
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && Array.isArray(data[0])) {
          const out = data[0].map((seg) => seg[0]).join('');
          if (out) return out;
        }
      }
    } catch (_) { /* fall through to MyMemory */ }

    // 2. Fallback: MyMemory free API
    try {
      const mmPair = `${sl}|${tl}`;
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(mmPair)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.responseData?.translatedText) return data.responseData.translatedText;
      }
    } catch (_) {}

    return 'Translation unavailable — check internet connection.';
  }

  async function translateAll(text, force = false) {
    const clean = text.trim();
    if (!clean) { renderEmptyCards(); lastQuery = ''; return; }
    if (!force && clean === lastQuery) return;
    lastQuery = clean;

    const sl = (srcLangEl()?.value || 'bn-BD').split('-')[0];
    const active = TARGETS.filter((t) => selectedCodes.includes(t.code));
    const el = resultsEl();
    if (!el) return;

    // Show loading shimmer cards
    el.innerHTML = active.map((t) => `
      <div class="lt-card" data-code="${t.code}">
        <div class="lt-card-head">
          <span><strong>${t.flag} ${t.label}</strong></span>
          <div class="lt-card-actions">
            <button class="lt-mini-btn" disabled>🔊</button>
            <button class="lt-mini-btn" disabled>📋</button>
          </div>
        </div>
        <div class="lt-card-text lt-placeholder">Translating...</div>
      </div>
    `).join('');

    const results = await Promise.all(active.map(async (t) => ({
      target: t,
      translated: await translateOne(clean, sl, t.code)
    })));

    // Only apply if user hasn't already changed text
    if (sourceEl()?.value.trim() !== clean) return;

    el.innerHTML = results.map(({ target, translated }) => {
      const safe = translated.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const attrSafe = translated.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      return `
        <div class="lt-card" data-code="${target.code}">
          <div class="lt-card-head">
            <span><strong>${target.flag} ${target.label}</strong></span>
            <div class="lt-card-actions">
              <button class="lt-mini-btn" data-ltspeak="${attrSafe}" data-ltlang="${target.speech}" title="Listen">🔊</button>
              <button class="lt-mini-btn" data-ltcopy="${attrSafe}" title="Copy">📋</button>
            </div>
          </div>
          <div class="lt-card-text" ${target.rtl ? 'dir="rtl" style="text-align:right;"' : ''}>${safe}</div>
        </div>
      `;
    }).join('');

    el.querySelectorAll('[data-ltspeak]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(b.dataset.ltspeak);
        u.lang = b.dataset.ltlang;
        u.rate = 0.92;
        window.speechSynthesis.speak(u);
      });
    });

    el.querySelectorAll('[data-ltcopy]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(b.dataset.ltcopy);
          b.textContent = '✓';
          setTimeout(() => { b.textContent = '📋'; }, 1200);
        } catch (_) {}
      });
    });
  }

  function setStatus(msg, listening = false) {
    const el = statusEl();
    if (el) el.textContent = msg;
    const btn = micBtn();
    if (btn) {
      btn.classList.toggle('listening', listening);
      btn.innerHTML = listening
        ? `<span class="lt-pulse"></span> Stop Listening`
        : `🎙️ Start Speaking (বাংলা)`;
    }
  }

  function stopListening() {
    isListening = false;
    if (rec) {
      try { rec.stop(); } catch (_) {}
    }
    setStatus('Stopped. Tap mic to speak again.', false);
  }

  function startListening() {
    if (!SpeechRec) {
      setStatus('Voice input requires Chrome or Edge. You can also type Bangla below!', false);
      return;
    }
    if (isListening) { stopListening(); return; }

    rec = new SpeechRec();
    rec.lang = srcLangEl()?.value || 'bn-BD';
    rec.continuous = true;
    rec.interimResults = true;

    let finalText = sourceEl()?.value.trim() ? sourceEl().value.trim() + ' ' : '';

    rec.onstart = () => {
      isListening = true;
      setStatus('Listening... Speak naturally in Bangla now!', true);
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript + ' ';
        else interim += transcript;
      }
      const combined = (finalText + interim).trim();
      if (sourceEl()) sourceEl().value = combined;
      clearTimeout(translateTimer);
      translateTimer = setTimeout(() => translateAll(combined), 280);
    };

    rec.onerror = (e) => {
      if (e.error === 'not-allowed') {
        setStatus('Microphone permission blocked. Allow mic access in browser settings.', false);
        isListening = false;
      } else {
        setStatus(`Mic notice: ${e.error}`, false);
      }
    };

    rec.onend = () => {
      if (isListening) {
        try { rec.start(); } catch (_) { isListening = false; setStatus('Tap mic to resume.', false); }
      } else {
        setStatus('Ready. Tap mic to speak in Bangla.', false);
      }
    };

    try {
      rec.start();
    } catch (_) {
      setStatus('Could not start microphone. Try refreshing.', false);
    }
  }

  function openModal() {
    modal()?.classList.remove('hidden');
    renderLangToggles();
    if (!sourceEl()?.value.trim()) renderEmptyCards();
  }

  function closeModal() {
    if (isListening) stopListening();
    modal()?.classList.add('hidden');
  }

  document.addEventListener('DOMContentLoaded', () => {
    openBtn()?.addEventListener('click', openModal);
    document.getElementById('closeLtBtn')?.addEventListener('click', closeModal);
    document.getElementById('ltBackdrop')?.addEventListener('click', closeModal);
    micBtn()?.addEventListener('click', startListening);
    document.getElementById('ltClearBtn')?.addEventListener('click', () => {
      if (sourceEl()) sourceEl().value = '';
      lastQuery = '';
      renderEmptyCards();
      setStatus('Cleared. Tap mic or type Bangla below.', false);
    });
    document.getElementById('ltTranslateBtn')?.addEventListener('click', () => {
      translateAll(sourceEl()?.value || '', true);
    });
    sourceEl()?.addEventListener('input', () => {
      clearTimeout(translateTimer);
      translateTimer = setTimeout(() => translateAll(sourceEl().value), 450);
    });
    srcLangEl()?.addEventListener('change', () => {
      if (isListening) { stopListening(); startListening(); }
      const txt = sourceEl()?.value.trim();
      if (txt) translateAll(txt, true);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal() && !modal().classList.contains('hidden')) closeModal();
    });
  });
})();
