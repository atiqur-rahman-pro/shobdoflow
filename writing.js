// ShobdoFlow — Writing Practice & Detailed Mistake Checker (Offline + Smart Rules)
window.renderWritingSection = function renderWritingSection(mainEl, { esc, speak, showToast }) {
  const PROMPTS = [
    { title: 'My Daily Routine', hint: 'Write 4–6 sentences about what you do from morning to night.' },
    { title: 'Why English Matters', hint: 'Explain how learning English helps your study, career, or travel.' },
    { title: 'A Memorable Day', hint: 'Describe a happy or unforgettable day in your life (use past tense).' },
    { title: 'My Future Goal', hint: 'Write about your dream career and the steps you will take.' }
  ];

  const SAVED_KEY = 'shobdoflow_writing_drafts_v1';
  let drafts = [];
  try { drafts = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch {}

  const RULES = [
    { re: /\bi\b/g, fix: 'I', type: 'Capitalization', why: 'ইংরেজিতে "I" (আমি) সবসময় বড় হাতের অক্ষরে লিখতে হয়।', en: 'Always capitalize the pronoun "I".' },
    { re: /\bI am agree\b/gi, fix: 'I agree', type: 'Grammar', why: '"agree" একটি verb — এর আগে "am" বসে না।', en: 'Use "I agree", not "I am agree".' },
    { re: /\bI am disagree\b/gi, fix: 'I disagree', type: 'Grammar', why: '"disagree" এর আগে "am" বসে না।', en: 'Use "I disagree", not "I am disagree".' },
    { re: /\bmore better\b/gi, fix: 'better', type: 'Grammar', why: '"better" নিজেই comparative — এর আগে "more" লাগে না।', en: 'Do not use "more" before "better".' },
    { re: /\bmore easier\b/gi, fix: 'easier', type: 'Grammar', why: '"easier" এর আগে "more" বসে না।', en: 'Use "easier", not "more easier".' },
    { re: /\bdiscuss about\b/gi, fix: 'discuss', type: 'Preposition', why: '"discuss" এর পর সরাসরি বিষয় বসে, "about" বসে না।', en: 'Say "discuss the topic", not "discuss about".' },
    { re: /\breturn back\b/gi, fix: 'return', type: 'Redundancy', why: '"return" মানেই ফিরে আসা — আলাদা করে "back" দরকার নেই।', en: '"Return" already means "go back".' },
    { re: /\brepeat again\b/gi, fix: 'repeat', type: 'Redundancy', why: '"repeat" মানেই আবার বলা — "again" অতিরিক্ত।', en: '"Repeat" already means "do again".' },
    { re: /\binformations\b/gi, fix: 'information', type: 'Uncountable Noun', why: '"information" এর বহুবচন হয় না (s যোগ হয় না)।', en: '"Information" is uncountable.' },
    { re: /\badvices\b/gi, fix: 'advice', type: 'Uncountable Noun', why: '"advice" এর বহুবচন হয় না — বলুন "some advice" বা "pieces of advice"।', en: '"Advice" is uncountable.' },
    { re: /\bpeoples\b/gi, fix: 'people', type: 'Plural', why: '"people" নিজেই বহুবচন।', en: '"People" is already plural.' },
    { re: /\bchilds\b/gi, fix: 'children', type: 'Plural', why: '"child" এর সঠিক বহুবচন "children"।', en: 'The plural of "child" is "children".' },
    { re: /\bvery much good\b/gi, fix: 'very good', type: 'Expression', why: 'স্বাভাবিক ইংরেজিতে "very good" বলা হয়।', en: 'Use "very good", not "very much good".' },
    { re: /\bdid went\b/gi, fix: 'went', type: 'Tense', why: '"did" এর পর verb এর base form বসে।', en: 'Use "went" or "did go".' },
    { re: /\bdidn't went\b/gi, fix: "didn't go", type: 'Tense', why: '"didn\'t" এর পর verb এর base form (go) বসে।', en: 'Use base verb after "didn\'t".' },
    { re: /\b(he|she|it)\s+go\b/gi, fix: (m, p) => `${p} goes`, type: 'Subject-Verb', why: 'He/She/It এর পর Present Simple এ verb এর সাথে s/es যোগ হয়।', en: 'Add -es after he/she/it.' },
    { re: /\b(he|she|it)\s+don't\b/gi, fix: (m, p) => `${p} doesn't`, type: 'Subject-Verb', why: 'He/She/It এর সাথে "doesn\'t" বসে, "don\'t" নয়।', en: 'Use "doesn\'t" with he/she/it.' },
    { re: /\b(he|she|it)\s+have\b/gi, fix: (m, p) => `${p} has`, type: 'Subject-Verb', why: 'He/She/It এর সাথে "has" বসে।', en: 'Use "has" with he/she/it.' },
    { re: /\ba\s+([aeiou]\w*)/gi, fix: (m, w) => /^(uni|use|eur|one)/i.test(w) ? m : `an ${w}`, type: 'Article', why: 'Vowel sound (a, e, i, o, u) দিয়ে শুরু শব্দের আগে "an" বসে।', en: 'Use "an" before vowel sounds.' },
    { re: /\bdont\b/gi, fix: "don't", type: 'Spelling', why: 'সঠিক contraction হলো "don\'t"।', en: 'Use an apostrophe: "don\'t".' },
    { re: /\bcant\b/gi, fix: "can't", type: 'Spelling', why: 'সঠিক contraction হলো "can\'t"।', en: 'Use an apostrophe: "can\'t".' },
    { re: /\bwont\b/gi, fix: "won't", type: 'Spelling', why: 'সঠিক contraction হলো "won\'t"।', en: 'Use an apostrophe: "won\'t".' },
    { re: /\bdidnt\b/gi, fix: "didn't", type: 'Spelling', why: 'সঠিক contraction হলো "didn\'t"।', en: 'Use an apostrophe: "didn\'t".' },
    { re: /\bim\b/g, fix: "I'm", type: 'Spelling', why: 'সঠিক রূপ হলো "I\'m"।', en: 'Use "I\'m".' },
    { re: /\brecieve\b/gi, fix: 'receive', type: 'Spelling', why: 'সঠিক বানান: r-e-c-e-i-v-e।', en: 'Correct spelling is "receive".' },
    { re: /\bseperate\b/gi, fix: 'separate', type: 'Spelling', why: 'সঠিক বানান: s-e-p-a-r-a-t-e।', en: 'Correct spelling is "separate".' },
    { re: /\bdefinately\b/gi, fix: 'definitely', type: 'Spelling', why: 'সঠিক বানান: d-e-f-i-n-i-t-e-l-y।', en: 'Correct spelling is "definitely".' },
    { re: /\bbeacuse\b|\bbecouse\b|\bbecasue\b/gi, fix: 'because', type: 'Spelling', why: 'সঠিক বানান: b-e-c-a-u-s-e।', en: 'Correct spelling is "because".' },
    { re: /\btommorow\b|\btomorow\b/gi, fix: 'tomorrow', type: 'Spelling', why: 'সঠিক বানান: tomorrow (১টি m, ২টি r)।', en: 'Correct spelling is "tomorrow".' },
    { re: /\benviroment\b/gi, fix: 'environment', type: 'Spelling', why: 'সঠিক বানান: environment (n বাদ পড়েছে)।', en: 'Correct spelling is "environment".' },
    { re: /\balthough\b([^.!?]{0,60}),\s*but\b/gi, fix: 'although$1,', type: 'Connector', why: '"although" এবং "but" একসাথে একই বাক্যে বসে না।', en: 'Never use "although" and "but" together.' },
    { re: /\bbecause\b([^.!?]{0,60}),\s*so\b/gi, fix: 'because$1,', type: 'Connector', why: '"because" এবং "so" একসাথে একই বাক্যে বসে না।', en: 'Never use "because" and "so" together.' },
    { re: /\b(\w+)\s+\1\b/gi, fix: '$1', type: 'Repeated Word', why: 'একই শব্দ পরপর দুবার লেখা হয়েছে।', en: 'Remove the repeated word.' }
  ];

  function analyze(text) {
    const issues = [];
    let corrected = text.trim();

    if (/\s{2,}/.test(corrected)) {
      issues.push({ type: 'Spacing', found: 'Double spaces', suggest: 'Single space', why: 'শব্দের মাঝে অতিরিক্ত স্পেস ছিল।', en: 'Use only one space between words.' });
      corrected = corrected.replace(/\s{2,}/g, ' ');
    }

    RULES.forEach((rule) => {
      const rx = new RegExp(rule.re.source, rule.re.flags);
      let m;
      while ((m = rx.exec(text)) !== null) {
        const found = m[0];
        const sug = typeof rule.fix === 'function' ? rule.fix(...m) : found.replace(new RegExp(rule.re.source, 'i'), rule.fix);
        if (found !== sug) {
          issues.push({ type: rule.type, found, suggest: sug, why: rule.why, en: rule.en });
        }
      }
      corrected = corrected.replace(new RegExp(rule.re.source, rule.re.flags), rule.fix);
    });

    if (corrected && /^[a-z]/.test(corrected)) {
      issues.push({ type: 'Capitalization', found: corrected[0], suggest: corrected[0].toUpperCase(), why: 'বাক্যের প্রথম অক্ষর বড় হাতের হতে হবে।', en: 'Start every sentence with a capital letter.' });
      corrected = corrected[0].toUpperCase() + corrected.slice(1);
    }
    corrected = corrected.replace(/([.!?]\s+)([a-z])/g, (m, p1, p2) => {
      issues.push({ type: 'Capitalization', found: p2, suggest: p2.toUpperCase(), why: 'নতুন বাক্যের প্রথম অক্ষর বড় হাতের হবে।', en: 'Capitalize after a period.' });
      return p1 + p2.toUpperCase();
    });
    if (corrected && !/[.!?]$/.test(corrected)) {
      issues.push({ type: 'Punctuation', found: '(missing)', suggest: '.', why: 'বাক্যের শেষে full stop (.), ? বা ! দিন।', en: 'End your paragraph with proper punctuation.' });
      corrected += '.';
    }

    const words = corrected.split(/\s+/).filter(Boolean).length;
    const sentences = corrected.split(/[.!?]+/).filter((s) => s.trim()).length || 1;
    const score = Math.max(40, Math.min(100, 100 - issues.length * 6));
    const level = score >= 90 ? 'Excellent (A+)' : score >= 75 ? 'Good (B+)' : score >= 60 ? 'Keep Going (B)' : 'Needs Review (C)';
    return { issues, corrected, words, sentences, score, level };
  }

  mainEl.innerHTML = `
    <div class="wide-grid">
      <div class="card">
        <h2 style="font-size:1.25rem;font-weight:800;margin-bottom:4px;">✍️ Writing Practice &amp; Mistake Checker</h2>
        <p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:12px;">Write any paragraph or short article. We'll find grammar, spelling, article, tense &amp; punctuation mistakes with detailed Bangla + English explanations.</p>
        <div class="chips-scroll" style="margin-bottom:10px;">
          ${PROMPTS.map((p, i) => `<button class="chip" data-wprompt="${i}">${esc(p.title)}</button>`).join('')}
        </div>
        <div id="wPromptHint" style="font-size:0.78rem;color:var(--primary);margin-bottom:8px;font-weight:600;"></div>
        <textarea id="writingInput" class="writing-textarea" rows="7" placeholder="Example: yesterday i am agree with my friend because he dont have enough informations about the exam..."></textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button class="btn btn-primary" id="wCheckBtn">🔍 Check Mistakes</button>
          <button class="btn btn-emerald" id="wApplyBtn">✨ Apply Fixes</button>
          <button class="btn btn-secondary" id="wSpeakBtn">🔊 Listen</button>
          <button class="btn btn-outline" id="wSaveBtn">💾 Save Draft</button>
        </div>
      </div>

      <div id="writingReport" class="card">
        <div class="empty-state" style="padding:26px 12px;">
          <div class="big-emoji">📝</div>
          <p>Write a paragraph and tap <strong>Check Mistakes</strong> to see your detailed score, every error, and how to fix it!</p>
        </div>
      </div>
    </div>

    ${drafts.length ? `
      <div class="section-header"><span class="section-title">Saved Drafts (${drafts.length})</span></div>
      <div class="card">
        ${drafts.slice(0, 5).map((d, idx) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px;align-items:center;">
            <div style="min-width:0;flex:1;">
              <div style="font-size:0.84rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(d.text)}</div>
              <div style="font-size:0.72rem;color:var(--text-muted);">${esc(d.date)} • Score ${d.score}/100</div>
            </div>
            <button class="btn btn-sm btn-outline" data-wload="${idx}">Open</button>
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;

  const inp = document.getElementById('writingInput');
  const rep = document.getElementById('writingReport');
  const hint = document.getElementById('wPromptHint');

  function showReport(res) {
    rep.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div>
          <div style="font-size:0.72rem;font-weight:800;color:var(--primary);text-transform:uppercase;">Writing Score</div>
          <div style="font-size:1.7rem;font-weight:800;color:${res.score >= 80 ? 'var(--emerald)' : 'var(--amber)'};">${res.score} / 100</div>
          <div style="font-size:0.78rem;color:var(--text-muted);font-weight:600;">${esc(res.level)}</div>
        </div>
        <div class="dash-grid" style="margin:0;min-width:190px;">
          <div class="dash-stat" style="padding:6px 10px;"><div><div class="ds-val">${res.words}</div><div class="ds-lbl">Words</div></div></div>
          <div class="dash-stat" style="padding:6px 10px;"><div><div class="ds-val">${res.sentences}</div><div class="ds-lbl">Sentences</div></div></div>
        </div>
      </div>
      ${res.issues.length === 0
        ? `<div class="own-sent-saved">🎉 Excellent! No common grammar, spelling, or punctuation mistakes found!</div>`
        : `<div style="font-size:0.84rem;font-weight:800;margin-bottom:8px;">Found ${res.issues.length} suggestion${res.issues.length === 1 ? '' : 's'}:</div>
           <div style="display:flex;flex-direction:column;gap:8px;max-height:360px;overflow-y:auto;">
             ${res.issues.map((it) => `
               <div class="dd-mistake" style="border:1px solid var(--border);">
                 <div style="font-size:0.68rem;font-weight:800;color:var(--primary);text-transform:uppercase;margin-bottom:2px;">${esc(it.type)}</div>
                 <div class="dd-wrong">✗ ${esc(it.found)}</div>
                 <div class="dd-right">✓ ${esc(it.suggest)}</div>
                 <div class="dd-why">${esc(it.why)}<br/><em>${esc(it.en)}</em></div>
               </div>
             `).join('')}
           </div>`
      }
      <div class="nuance-box" style="margin-top:12px;">
        <div class="nuance-box-title">✅ Improved Version</div>
        <div style="font-size:0.88rem;line-height:1.55;">${esc(res.corrected)}</div>
      </div>
    `;
  }

  mainEl.querySelectorAll('[data-wprompt]').forEach((b) => {
    b.onclick = () => {
      const p = PROMPTS[Number(b.dataset.wprompt)];
      hint.textContent = `Topic: ${p.title} — ${p.hint}`;
      inp.focus();
    };
  });
  document.getElementById('wCheckBtn').onclick = () => {
    if (!inp.value.trim()) { showToast('Write a sentence or paragraph first'); return; }
    showReport(analyze(inp.value));
  };
  document.getElementById('wApplyBtn').onclick = () => {
    if (!inp.value.trim()) return;
    const res = analyze(inp.value);
    inp.value = res.corrected;
    showReport(res);
    showToast('Fixes applied! ✨');
  };
  document.getElementById('wSpeakBtn').onclick = () => {
    if (inp.value.trim()) speak(inp.value.trim());
  };
  document.getElementById('wSaveBtn').onclick = () => {
    const t = inp.value.trim();
    if (!t) return;
    const res = analyze(t);
    drafts.unshift({ text: t, score: res.score, date: new Date().toLocaleDateString() });
    drafts = drafts.slice(0, 15);
    localStorage.setItem(SAVED_KEY, JSON.stringify(drafts));
    showToast('Draft saved! 💾');
    window.renderWritingSection(mainEl, { esc, speak, showToast });
  };
  mainEl.querySelectorAll('[data-wload]').forEach((b) => {
    b.onclick = () => {
      const d = drafts[Number(b.dataset.wload)];
      if (d) { inp.value = d.text; showReport(analyze(d.text)); }
    };
  });
};
