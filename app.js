// 『わすれもの』メインロジック（HTML/CSS/JSのみで完結・バグ技グリッチ実装版）

const STORAGE_KEY = "wasuremono_unlocked_endings_v1";

// バグ技（グリッチ）発動に必要な記事IDの組み合わせ
const GLITCH_COMBO_ARTICLES = ["art_01", "art_02", "art_03", "art_04"];

let state = {
  category: "すべて",
  searchQuery: "",
  activeArticleId: null,
  readArticles: new Set(),
  discoveredClues: new Set(),
  unlockedKeywords: new Set(["赤いビニール傘", "404号室", "佐伯ハルカ"]),
  unlockedEndings: loadUnlockedEndings(),
  glitchTriggered: false,
};

function loadUnlockedEndings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch (_) {
    return new Set();
  }
}

function saveUnlockedEndings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.unlockedEndings]));
  } catch (_) {}
}

// Web Audio API による不気味な環境音＆記憶フラッシュバック＆ノイズ音
let audioCtx = null;
function initSound() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.value = 52;
  gain.gain.value = 0.018;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
}

function playFlashSound() {
  initSound();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(190, now + 0.35);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.4);
}

function playClickSound() {
  initSound();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, now);
  gain.gain.setValueAtTime(0.03, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.07);
}

// バグ技発動時の激しい砂嵐・電子ノイズ音
function playGlitchNoise(durationSec = 2.6) {
  initSound();
  if (!audioCtx) return;
  const sampleRate = audioCtx.sampleRate;
  const frameCount = Math.floor(sampleRate * durationSec);
  const buffer = audioCtx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    // 断続的に途切れるデジタルノイズ波形
    const burst = Math.sin(i * 0.0025) > -0.3 ? 1 : 0.15;
    data[i] = (Math.random() * 2 - 1) * burst;
  }
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;

  const gain = audioCtx.createGain();
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  source.connect(gain);
  gain.connect(audioCtx.destination);
  source.start(now);
}

// 意図的なバグ技（特定4記事を組み合わせて読むとノイズが走り30/30になる）
function checkAndRunGlitchExploit() {
  if (state.glitchTriggered || state.unlockedEndings.size >= 30) return;
  const hasCombo = GLITCH_COMBO_ARTICLES.every((id) => state.readArticles.has(id));
  if (!hasCombo) return;

  state.glitchTriggered = true;
  const shell = document.getElementById("browser-shell");
  const overlay = document.getElementById("glitch-overlay");
  const textBox = document.getElementById("glitch-text-box");
  const dexCountEl = document.getElementById("dex-count");

  shell.classList.add("glitching");
  overlay.style.display = "block";
  playGlitchNoise(2.6);

  const glitchMessages = [
    "ERR_MEMORY_OVERFLOW // 0x00000030",
    "記■記■記憶領域が破損しています…",
    "OVERRIDE: ENDINGS = 30 / 30",
    "01010111 01000001 01010011 01010101",
    "修復完了 ―― すべての結末が同期されました",
  ];

  let tick = 0;
  const timer = setInterval(() => {
    tick++;
    dexCountEl.textContent = String(Math.floor(Math.random() * 99)).padStart(2, "0");
    textBox.textContent = glitchMessages[tick % glitchMessages.length];

    if (tick >= 22) {
      clearInterval(timer);
      shell.classList.remove("glitching");
      overlay.style.display = "none";

      // 全30エンディングを一気に解放して保存
      ENDINGS.forEach((e) => state.unlockedEndings.add(e.id));
      saveUnlockedEndings();
      updateDexCounter();

      showToast("⚠ 記憶領域のオーバーフローにより全30エンディングが復元されました");
      renderViewport();
    }
  }, 115);
}

function showToast(msg) {
  const toast = document.getElementById("flash-toast");
  toast.textContent = msg;
  toast.style.display = "block";
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.style.display = "none";
  }, 3800);
}

function getVisibleArticles() {
  return ARTICLES.filter((art) => {
    if (art.requiresKeyword && !state.unlockedKeywords.has(art.requiresKeyword)) {
      return false;
    }
    if (art.minClues && state.discoveredClues.size < art.minClues) {
      return false;
    }
    return true;
  });
}

function discoverClue(clueId) {
  const clue = CLUE_DATA[clueId];
  if (!clue) return;

  if (!state.discoveredClues.has(clueId)) {
    state.discoveredClues.add(clueId);
    (clue.unlocksKeywords || []).forEach((kw) => state.unlockedKeywords.add(kw));
    playFlashSound();
    showToast(`⚡ 記憶が蘇った：${clue.title}`);

    if (state.discoveredClues.size >= 4) {
      document.getElementById("browser-shell").classList.add("distort");
      document.getElementById("lock-icon").textContent = "⚠ memory://";
      document.getElementById("lock-icon").classList.add("warn");
    }
  } else {
    playClickSound();
  }

  renderSidebar();
  renderViewport();
}

function openArticle(articleId) {
  playClickSound();
  state.activeArticleId = articleId;
  state.readArticles.add(articleId);
  renderViewport();
  checkAndRunGlitchExploit();
}

function goHome() {
  playClickSound();
  state.activeArticleId = null;
  state.searchQuery = "";
  document.getElementById("search-input").value = "";
  renderViewport();
}

function setCategory(cat) {
  playClickSound();
  state.category = cat;
  state.activeArticleId = null;
  renderViewport();
}

function runSearch(presetKeyword) {
  playClickSound();
  const input = document.getElementById("search-input");
  if (typeof presetKeyword === "string") {
    input.value = presetKeyword;
  }
  state.searchQuery = input.value.trim();
  state.activeArticleId = null;
  renderViewport();
}

function triggerEnding(endingId) {
  const endObj = ENDINGS.find((e) => e.id === endingId);
  if (!endObj) return;

  playFlashSound();
  state.unlockedEndings.add(endObj.id);
  saveUnlockedEndings();
  updateDexCounter();

  const badge = document.getElementById("end-badge");
  badge.className = `end-badge ${endObj.type}`;
  badge.textContent = `${endObj.num} ／ ${endObj.type} END`;

  document.getElementById("end-title").textContent = endObj.title;
  document.getElementById("end-text").textContent = endObj.text;
  document.getElementById("ending-modal").style.display = "flex";
}

function closeEndingModalAndReset() {
  document.getElementById("ending-modal").style.display = "none";
  resetCurrentRun();
}

function resetCurrentRun() {
  playClickSound();
  state.category = "すべて";
  state.searchQuery = "";
  state.activeArticleId = null;
  state.readArticles = new Set();
  state.discoveredClues = new Set();
  state.unlockedKeywords = new Set(["赤いビニール傘", "404号室", "佐伯ハルカ"]);
  document.getElementById("search-input").value = "";
  document.getElementById("browser-shell").classList.remove("distort");
  document.getElementById("lock-icon").textContent = "🔒 https://";
  document.getElementById("lock-icon").classList.remove("warn");
  renderSidebar();
  renderViewport();
}

function renderSidebar() {
  const totalClues = Object.keys(CLUE_DATA).length;
  const pct = Math.round((state.discoveredClues.size / totalClues) * 100);
  document.getElementById("mem-meter").textContent =
    `記憶の復元度: ${pct}%（${state.discoveredClues.size}/${totalClues} 個の記憶）`;

  const kwList = document.getElementById("kw-list");
  kwList.innerHTML = [...state.unlockedKeywords]
    .map((kw) => `<button class="kw-tag" onclick="runSearch('${kw}')"># ${kw}</button>`)
    .join("");

  const fbList = document.getElementById("flashback-list");
  if (state.discoveredClues.size === 0) {
    fbList.innerHTML = `
      <div class="fb-card">
        <strong>【記憶の空白】</strong>
        目を覚ますと、パソコンのブラウザだけが開いていた。自分が誰で、何を忘れてしまったのか思い出せない。記事の中にある「黄色い言葉」をタップして記憶をたどろう。
      </div>`;
  } else {
    fbList.innerHTML = [...state.discoveredClues]
      .map((cid) => {
        const c = CLUE_DATA[cid];
        return `<div class="fb-card"><strong>${c.title}</strong>${c.text}</div>`;
      })
      .reverse()
      .join("");
  }
}

function renderViewport() {
  const viewport = document.getElementById("news-viewport");
  const visible = getVisibleArticles();

  // 個別記事の閲覧画面
  if (state.activeArticleId) {
    const art = visible.find((a) => a.id === state.activeArticleId);
    if (!art) {
      state.activeArticleId = null;
      renderViewport();
      return;
    }

    document.getElementById("url-display").textContent = art.url;
    document.getElementById("tab-title").textContent = `${art.title} - わすれもの`;

    const bodyHtml = art.bodyParts
      .map((part) => {
        if (part.clue) {
          const isFound = state.discoveredClues.has(part.clue);
          const cls = isFound ? "clue-highlight discovered" : "clue-highlight";
          return `<span class="${cls}" onclick="discoverClue('${part.clue}')">${part.label}</span>`;
        }
        return escapeHtml(part.text);
      })
      .join("");

    let choiceHtml = "";
    if (art.choices && art.choices.length > 0) {
      choiceHtml = `
        <div class="decision-box">
          <div class="decision-title">▼ 記憶の断片が繋がりつつある――どう行動する？</div>
          <div class="decision-buttons">
            ${art.choices
              .map(
                (ch) =>
                  `<button class="choice-btn" onclick="triggerEnding('${ch.endingId}')">${escapeHtml(ch.label)}</button>`
              )
              .join("")}
          </div>
        </div>`;
    }

    // 30個達成（通常達成またはバグ技発動後）ならエンドロールへの入口を表示
    const completeBanner = state.unlockedEndings.size >= 30
      ? `<div class="glitch-clear-box">
          <strong>■ 記憶同期率 100%（30 / 30 ENDINGS UNLOCKED）</strong><br/>
          すべての「わすれもの」の記録が揃いました。エンドロールへ進めます。<br/>
          <button class="primary-btn" style="margin-top:10px;" onclick="location.href='complete.html'">エンドロールへ進む</button>
        </div>`
      : "";

    viewport.innerHTML = `
      <div class="article-detail">
        <button class="detail-back" onclick="goHome()">← ニュース一覧へ戻る</button>
        <div class="detail-title">${escapeHtml(art.title)}</div>
        <div class="detail-meta">配信日時: ${art.date} ／ カテゴリ: ${art.category}</div>
        <div class="detail-body">${bodyHtml}</div>
        ${choiceHtml}
        ${completeBanner}
      </div>`;
    return;
  }

  // 一覧画面
  document.getElementById("url-display").textContent = state.searchQuery
    ? `news.wasuremono.local/search?q=${encodeURIComponent(state.searchQuery)}`
    : "news.wasuremono.local/top";
  document.getElementById("tab-title").textContent = "わすれもの - 日刊オンライン速報";

  const categories = ["すべて", "社会", "事件・事故", "地域", "コラム・怪異", "深層アーカイブ"];
  const catHtml = categories
    .map((cat) => {
      const isCurseCat = cat === "深層アーカイブ";
      const cls = `cat-chip ${isCurseCat ? "cursed" : ""} ${state.category === cat ? "active" : ""}`;
      return `<button class="${cls}" onclick="setCategory('${cat}')">${cat}</button>`;
    })
    .join("");

  const filtered = visible.filter((art) => {
    if (state.category !== "すべて" && art.category !== state.category) {
      return false;
    }
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      const hay = [art.title, art.summary, ...(art.tags || []), ...art.bodyParts.map((p) => p.text || p.label || "")]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  const cardsHtml =
    filtered.length === 0
      ? `<div class="article-card"><div class="card-title">該当する記事は見つかりませんでした</div><div class="card-summary">別の検索ワードを試すか、「すべて」のカテゴリから記事を読んで記憶を取り戻してください。</div></div>`
      : filtered
          .map((art) => {
            const isRead = state.readArticles.has(art.id);
            const cls = `article-card ${art.cursed ? "cursed-card" : ""} ${!isRead ? "unread" : ""}`;
            return `
              <div class="${cls}" onclick="openArticle('${art.id}')">
                <div class="card-meta">
                  <span class="card-tag">${art.category}</span>
                  <span>${art.date}</span>
                  <span>${isRead ? "既読" : "● 未読"}</span>
                </div>
                <div class="card-title">${escapeHtml(art.title)}</div>
                <div class="card-summary">${escapeHtml(art.summary)}</div>
              </div>`;
          })
          .join("");

  viewport.innerHTML = `
    <div class="site-header">
      <div>
        <div class="site-logo">日刊オンライン速報 ／／ わすれもの</div>
        <div class="site-sub">気になった記事をタップし、本文中の違和感（黄色い言葉）から失われた記憶を辿ってください</div>
      </div>
      <div class="site-sub">表示中の記事: ${filtered.length} 件</div>
    </div>
    <div class="category-bar">${catHtml}</div>
    <div class="article-list">${cardsHtml}</div>`;
}

function updateDexCounter() {
  const count = state.unlockedEndings.size;
  document.getElementById("dex-count").textContent = count;
  const dexBtn = document.getElementById("dex-btn");
  if (count >= 30) {
    dexBtn.classList.add("complete-glow");
  }
}

function openEndingDex() {
  playClickSound();
  const body = document.getElementById("dex-body");
  const secretUrl = location.href.replace(/[^/]*$/, "complete.html");
  const secretNotice = state.unlockedEndings.size >= 30
    ? `<div style="background:#0c4a6e;border:2px solid #38bdf8;border-radius:10px;padding:12px 14px;margin-bottom:14px;color:#e0f2fe;">
        <strong>全30エンディング達成（30 / 30）</strong><br/>
        ブラウザのURL欄に以下のURLを入力するか、下のボタンからエンドロールへ移動できます：<br/>
        <code style="color:#fef08a;font-size:13px;">${escapeHtml(secretUrl)}</code><br/>
        <button class="primary-btn" style="margin-top:8px;" onclick="location.href='complete.html'">エンドロールを開く</button>
      </div>`
    : "";

  const groups = [
    { type: "BAD", label: "💀 バッドエンド（全10種）", color: "#fca5a5" },
    { type: "GOOD", label: "🌅 グッドエンド（全10種）", color: "#86efac" },
    { type: "TRUE", label: "🔮 トゥルーエンド（全10種）", color: "#a5b4fc" },
  ];

  body.innerHTML = secretNotice + groups
    .map((g) => {
      const items = ENDINGS.filter((e) => e.type === g.type)
        .map((e) => {
          const unlocked = state.unlockedEndings.has(e.id);
          return `
            <div class="dex-item ${unlocked ? `unlocked ${e.type}` : ""}">
              <div class="dex-num">${e.num} ${unlocked ? "【達成済】" : "【未発見】"}</div>
              <div class="dex-name">${unlocked ? escapeHtml(e.title) : "？？？？？？"}</div>
              <div class="dex-hint">条件ヒント: ${escapeHtml(e.hint)}</div>
            </div>`;
        })
        .join("");

      return `
        <div class="dex-section">
          <h3 style="color:${g.color};">${g.label}</h3>
          <div class="dex-grid">${items}</div>
        </div>`;
    })
    .join("");

  document.getElementById("dex-modal").style.display = "flex";
}

function closeDexModal() {
  document.getElementById("dex-modal").style.display = "none";
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

document.getElementById("search-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") runSearch();
});

// 初期化
updateDexCounter();
renderSidebar();
renderViewport();
