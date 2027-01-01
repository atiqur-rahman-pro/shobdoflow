// ShobdoFlow — World Famous Newspapers Headlines & Vocabulary Learner
window.renderNewsSection = function renderNewsSection(mainEl, { esc, speak, openDeepDive, ALL_WORDS, showToast }) {
  const NEWS_ITEMS = [
    {
      paper: 'The Daily Star', flag: '🇧🇩', category: 'Bangladesh',
      url: 'https://www.thedailystar.net/',
      headline: 'Bangladesh expands digital skills programmes to help young graduates secure global jobs.',
      summary: 'Industry leaders note that practical English communication and modern tech training strengthen career opportunities.',
      vocab: ['expand', 'practical', 'secure', 'strengthen', 'opportunity']
    },
    {
      paper: 'BBC News', flag: '🇬🇧', category: 'World & Tech',
      url: 'https://www.bbc.com/news',
      headline: 'Global cities expand solar power grids to abolish peak-hour blackouts.',
      summary: 'Municipal planners say cleaner energy storage helps communities stay resilient while lowering household costs.',
      vocab: ['expand', 'abolish', 'resilient', 'household']
    },
    {
      paper: 'Reuters', flag: '🌐', category: 'Economy',
      url: 'https://www.reuters.com/',
      headline: 'Central banks signal steady progress as inflation gradually cools across major markets.',
      summary: 'Economists remain cautious but optimistic that balanced policies can strengthen consumer confidence.',
      vocab: ['steady', 'gradually', 'cautious', 'optimistic', 'strengthen']
    },
    {
      paper: 'The Guardian', flag: '🇬🇧', category: 'Environment',
      url: 'https://www.theguardian.com/international',
      headline: 'Scientists urge nations to preserve coastal forests to protect vulnerable towns.',
      summary: 'Research demonstrates that natural barriers reduce flood damage far more effectively than artificial walls alone.',
      vocab: ['preserve', 'protect', 'demonstrate', 'artificial', 'reduce']
    },
    {
      paper: 'The New York Times', flag: '🇺🇸', category: 'Education',
      url: 'https://www.nytimes.com/',
      headline: 'Universities adopt flexible hybrid learning to make higher education more accessible.',
      summary: 'Educators report that practical digital tools encourage students to collaborate across borders.',
      vocab: ['flexible', 'accessible', 'practical', 'encourage', 'collaborate']
    },
    {
      paper: 'Al Jazeera', flag: '🌍', category: 'Global Affairs',
      url: 'https://www.aljazeera.com/',
      headline: 'Regional leaders meet to resolve trade delays and promote mutual prosperity.',
      summary: 'Delegates agreed to streamline border checks so essential goods reach families promptly.',
      vocab: ['resolve', 'prosperity', 'streamline', 'essential', 'prompt']
    },
    {
      paper: 'The Economist', flag: '🇬🇧', category: 'Business',
      url: 'https://www.economist.com/',
      headline: 'Why ambitious startups now prioritize sustainable growth over rapid expansion.',
      summary: 'Investors favor profitable business models built on reliable customer loyalty rather than excessive spending.',
      vocab: ['ambitious', 'sustainable', 'rapid', 'profitable', 'reliable']
    },
    {
      paper: 'Associated Press (AP)', flag: '🇺🇸', category: 'Health',
      url: 'https://apnews.com/',
      headline: 'Hospitals launch innovative community clinics to improve mental and physical care.',
      summary: 'Early data confirms that regular checkups prevent severe illness and ease financial strain.',
      vocab: ['innovative', 'improve', 'confirm', 'prevent', 'severe']
    },
    {
      paper: 'Financial Times', flag: '🇬🇧', category: 'Markets',
      url: 'https://www.ft.com/',
      headline: 'Global supply chains adapt swiftly as firms stockpile essential raw materials.',
      summary: 'Analysts contrast responsible reserves with panicked hoarding during uncertain periods.',
      vocab: ['adapt', 'swift', 'stockpile', 'hoard', 'uncertain']
    }
  ];

  const RSS_FEEDS = [
    { paper: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', site: 'https://www.bbc.com/news' }
  ];

  const WORD_MAP = new Map(ALL_WORDS.map((w) => [w.word.toLowerCase(), w]));

  function renderCards(items, selectedIdx = 0) {
    const active = items[selectedIdx] || items[0];
    const vocabObjs = (active.vocab || [])
      .map((v) => WORD_MAP.get(v.toLowerCase()))
      .filter(Boolean);

    mainEl.innerHTML = `
      <div class="card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <h2 style="font-size:1.25rem;font-weight:800;">📰 World Newspapers &amp; Vocab</h2>
            <p style="font-size:0.82rem;color:var(--text-muted);">Tap any headline to read 1–2 lines, visit the official newspaper, and learn key vocabulary with Bangla meanings.</p>
          </div>
          <button class="btn btn-sm btn-outline" id="newsLoadLiveBtn">🌐 Refresh Live Headlines</button>
        </div>
      </div>

      <div class="news-layout">
        <div class="news-grid">
          ${items.map((n, i) => `
            <button type="button" class="news-card ${i === selectedIdx ? 'active' : ''}" data-nidx="${i}">
              <div class="news-top">
                <span class="news-paper">${n.flag || '📰'} ${esc(n.paper)}</span>
                <span class="news-cat">${esc(n.category || 'World')}</span>
              </div>
              <div class="news-headline">${esc(n.headline)}</div>
              <div class="news-summary">${esc(n.summary)}</div>
              <div class="news-foot">Tap to learn vocab →</div>
            </button>
          `).join('')}
        </div>

        <aside id="newsVocabPanel" class="card news-vocab-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <span class="wotd-badge">${active.flag || '📰'} ${esc(active.paper)}</span>
            <button class="speak-btn" id="newsSpeakBtn" aria-label="Read headline"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/><path d="M19.07 4.93a10 10 0 010 14.14"/></svg></button>
          </div>
          <h3 style="font-size:1.05rem;font-weight:800;line-height:1.4;margin-bottom:6px;">${esc(active.headline)}</h3>
          <p style="font-size:0.86rem;color:var(--text-muted);line-height:1.5;margin-bottom:10px;">${esc(active.summary)}</p>
          <a href="${esc(active.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm btn-full" style="text-decoration:none;margin-bottom:12px;">
            Read on ${esc(active.paper)} ↗
          </a>
          <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;color:var(--primary);margin-bottom:8px;">Key Vocabulary (${vocabObjs.length})</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${vocabObjs.length ? vocabObjs.map((w) => `
              <div class="news-vocab-item">
                <div>
                  <div style="font-weight:800;font-size:0.95rem;">${esc(w.word)} <span style="font-weight:500;color:var(--text-muted);font-size:0.78rem;">(${esc(w.pron)})</span></div>
                  <div style="color:var(--emerald);font-weight:700;font-size:0.86rem;">${esc(w.bn)}</div>
                </div>
                <button class="btn btn-sm btn-outline" data-ndeep="${w.no}">📖 Lesson</button>
              </div>
            `).join('') : `<div style="font-size:0.82rem;color:var(--text-muted);">Open the official link above to explore more vocabulary.</div>`}
          </div>
        </aside>
      </div>
    `;

    mainEl.querySelectorAll('[data-nidx]').forEach((b) => {
      b.onclick = () => {
        renderCards(items, Number(b.dataset.nidx));
        const panel = document.getElementById('newsVocabPanel');
        if (panel) {
          setTimeout(() => panel.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
        }
      };
    });
    mainEl.querySelectorAll('[data-ndeep]').forEach((b) => {
      b.onclick = () => openDeepDive(Number(b.dataset.ndeep));
    });
    document.getElementById('newsSpeakBtn').onclick = () => speak(`${active.headline} ${active.summary}`);

    const liveBtn = document.getElementById('newsLoadLiveBtn');
    if (liveBtn) liveBtn.onclick = async () => {
      liveBtn.textContent = '⏳ Loading...';
      try {
        const feed = RSS_FEEDS[0];
        const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}`);
        if (!res.ok) throw new Error('offline');
        const data = await res.json();
        if (data.items && data.items.length) {
          const liveItems = data.items.slice(0, 8).map((it) => {
            const plain = String(it.description || '').replace(/<[^>]*>/g, '').trim().slice(0, 140);
            const matched = (it.title + ' ' + plain)
              .toLowerCase()
              .replace(/[^a-z\s]/g, ' ')
              .split(/\s+/)
              .filter((tok) => tok.length >= 5 && WORD_MAP.has(tok));
            return {
              paper: 'BBC News Live',
              flag: '🔴',
              category: 'Latest',
              url: it.link || feed.site,
              headline: it.title,
              summary: plain || 'Open the live article to read the full report.',
              vocab: Array.from(new Set(matched)).slice(0, 5)
            };
          });
          showToast('Live BBC headlines loaded! 🌐');
          renderCards(liveItems, 0);
          return;
        }
      } catch {}
      showToast('Showing curated headlines (live feed unavailable).');
      liveBtn.textContent = '🌐 Refresh Live Headlines';
    };
  }

  renderCards(NEWS_ITEMS, 0);
};
