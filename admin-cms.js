(function () {
  const API_CONTENT = '/.netlify/functions/content';
  const API_VERIFY = '/.netlify/functions/verify';
  const API_MEDIA = '/.netlify/functions/media';

  let adminPassword = sessionStorage.getItem('nihongo_admin_pw') || '';
  let currentTab = 'theme';
  let selectedLessonIdx = 0;

  // Default CMS state synced with the page's built-in data
  let cmsData = {
    theme: {
      rose: '#D987A8',
      pink: '#F6BFD3',
      pink2: '#FDF0F5',
      cream: '#FFFFFF',
      navy: '#765B68',
      ink: '#5B4B53',
      muted: '#8F8188'
    },
    site: {
      title: 'บทเรียนภาษาญี่ปุ่นเพื่อการสื่อสารเบื้องต้นผ่านเรื่องราวมังงะ (A1)',
      subtitle: 'マンガの物語で学ぶ初級日本語コミュニケーション（A1）',
      footer: 'สื่อการเรียนรู้ภาษาญี่ปุ่น A1 ผ่านเรื่องราวมังงะ'
    },
    customPages: [],
    lessons: null,
    words: null
  };

  // Keep reference to original speak
  const originalSpeak = window.speak;
  let activeAudio = null;

  window.speak = function (text, customAudioUrl) {
    if (customAudioUrl) {
      try {
        if (activeAudio) {
          activeAudio.pause();
          activeAudio = null;
        }
        activeAudio = new Audio(customAudioUrl);
        activeAudio.play().catch(() => {
          if (originalSpeak) originalSpeak(text);
        });
        return;
      } catch (e) {
        // fallback to TTS
      }
    }
    if (originalSpeak) originalSpeak(text);
  };

  function applyTheme(theme) {
    if (!theme) return;
    const root = document.documentElement;
    Object.keys(theme).forEach((k) => {
      root.style.setProperty('--' + k, theme[k]);
    });
    if (theme.cream) document.body.style.background = theme.cream;
    if (theme.ink) document.body.style.color = theme.ink;
  }

  function applySiteTexts(site) {
    if (!site) return;
    const brandTitle = document.querySelector('.brand-title');
    if (brandTitle && site.title) {
      brandTitle.innerHTML = `${escapeHtml(site.title)}<small class="jp">${escapeHtml(site.subtitle || '')}</small>`;
    }
    if (site.title) {
      document.title = `${site.title} ${site.subtitle || ''}`.trim();
    }
    const footer = document.querySelector('.footer');
    if (footer && site.footer) {
      footer.textContent = site.footer;
    }
  }

  function renderCustomPages(pages) {
    const nav = document.querySelector('.nav');
    const app = document.querySelector('.app');
    if (!nav || !app) return;

    // Remove previously injected custom pages & nav buttons
    document.querySelectorAll('.cms-custom-nav').forEach((el) => el.remove());
    document.querySelectorAll('.cms-custom-page').forEach((el) => el.remove());

    (pages || []).forEach((p) => {
      const btn = document.createElement('button');
      btn.className = 'cms-custom-nav';
      btn.textContent = p.title;
      btn.onclick = () => {
        if (typeof window.showPage === 'function') {
          window.showPage('custom-' + p.id);
        } else {
          document.querySelectorAll('.page').forEach((pg) => pg.classList.remove('active'));
          const target = document.getElementById('custom-' + p.id);
          if (target) target.classList.add('active');
        }
      };
      nav.appendChild(btn);

      const sec = document.createElement('section');
      sec.id = 'custom-' + p.id;
      sec.className = 'page cms-custom-page';
      sec.innerHTML = `
        <div class="eyebrow jp">${escapeHtml(p.jp || '')}</div>
        <h1 class="h1">${escapeHtml(p.title)}</h1>
        <div class="character-box" style="margin-top:16px;line-height:1.9">
          ${p.content || ''}
        </div>
      `;
      const footer = document.querySelector('.footer');
      if (footer) {
        app.insertBefore(sec, footer);
      } else {
        app.appendChild(sec);
      }
    });
  }

  function applyCMSData(data) {
    if (!data) return;
    cmsData = Object.assign({}, cmsData, data);
    applyTheme(cmsData.theme);
    applySiteTexts(cmsData.site);
    renderCustomPages(cmsData.customPages);

    if (Array.isArray(cmsData.lessons) && typeof window.lessons !== 'undefined') {
      window.lessons.length = 0;
      cmsData.lessons.forEach((l) => window.lessons.push(l));
      if (typeof window.renderHome === 'function') window.renderHome();
      if (typeof window.renderLessons === 'function') window.renderLessons();
    }

    if (Array.isArray(cmsData.words) && typeof window.words !== 'undefined') {
      window.words.length = 0;
      cmsData.words.forEach((w) => window.words.push(w));
      if (typeof window.newWordQuiz === 'function') window.newWordQuiz();
    }
  }

  async function loadRemoteContent() {
    try {
      const res = await fetch(API_CONTENT, { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json.initialized && json.data) {
        applyCMSData(json.data);
      }
    } catch (e) {
      // Running locally without Netlify Functions or offline: keep built-in defaults
    }
  }

  function snapshotBuiltInData() {
    if (!cmsData.lessons && typeof window.lessons !== 'undefined') {
      cmsData.lessons = JSON.parse(JSON.stringify(window.lessons));
    }
    if (!cmsData.words && typeof window.words !== 'undefined') {
      cmsData.words = JSON.parse(JSON.stringify(window.words));
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function uploadMediaFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = reader.result.split(',')[1];
          const res = await fetch(API_MEDIA, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-admin-password': adminPassword
            },
            body: JSON.stringify({
              filename: file.name,
              mimeType: file.type || 'application/octet-stream',
              dataBase64: base64
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            reject(new Error(data.error || 'อัปโหลดไม่สำเร็จ'));
          } else {
            resolve(data.url);
          }
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
      reader.readAsDataURL(file);
    });
  }

  function injectAdminUI() {
    const topbar = document.querySelector('.topbar');
    if (topbar && !document.getElementById('cmsAdminBtn')) {
      const btn = document.createElement('button');
      btn.id = 'cmsAdminBtn';
      btn.className = 'admin-trigger-btn';
      btn.textContent = '⚙️ แอดมิน';
      btn.onclick = openAdminLoginOrModal;
      topbar.appendChild(btn);
    }

    if (!document.getElementById('cmsModalBackdrop')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'cmsModalBackdrop';
      backdrop.className = 'cms-modal-backdrop';
      backdrop.innerHTML = `
        <div class="cms-modal">
          <div class="cms-modal-header">
            <h3>⚙️ ระบบจัดการเว็บไซต์ (Admin CMS)</h3>
            <button class="cms-close-btn" id="cmsCloseBtn">ปิด ✕</button>
          </div>
          <div class="cms-tabs" id="cmsTabs">
            <button class="cms-tab active" data-tab="theme">🎨 สีและธีม</button>
            <button class="cms-tab" data-tab="site">📝 ข้อความและหน้า</button>
            <button class="cms-tab" data-tab="manga">📖 มังงะและเสียง</button>
            <button class="cms-tab" data-tab="vocab">🔤 คำศัพท์</button>
          </div>
          <div class="cms-body" id="cmsBody"></div>
          <div class="cms-footer">
            <span class="cms-status" id="cmsStatus">พร้อมแก้ไข</span>
            <div>
              <button class="cms-btn-sec" id="cmsPreviewBtn" style="margin-right:8px">ดูตัวอย่างทันที</button>
              <button class="cms-btn" id="cmsSaveCloudBtn">☁️ บันทึกขึ้นระบบ (ออนไลน์)</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      document.getElementById('cmsCloseBtn').onclick = () => {
        backdrop.classList.remove('open');
      };
      document.getElementById('cmsTabs').onclick = (e) => {
        const btn = e.target.closest('.cms-tab');
        if (!btn) return;
        currentTab = btn.dataset.tab;
        document.querySelectorAll('.cms-tab').forEach((t) => t.classList.toggle('active', t === btn));
        renderAdminTab();
      };
      document.getElementById('cmsPreviewBtn').onclick = () => {
        applyCMSData(cmsData);
        setStatus('อัปเดตตัวอย่างบนหน้าเว็บแล้ว ✓');
      };
      document.getElementById('cmsSaveCloudBtn').onclick = saveToCloud;
    }
  }

  function setStatus(msg) {
    const el = document.getElementById('cmsStatus');
    if (el) el.textContent = msg;
  }

  async function openAdminLoginOrModal() {
    snapshotBuiltInData();
    if (!adminPassword) {
      const pw = prompt('กรุณากรอกรหัสผ่านแอดมิน (Admin Password):');
      if (!pw) return;
      try {
        const res = await fetch(API_VERIFY, {
          method: 'POST',
          headers: { 'x-admin-password': pw }
        });
        if (!res.ok) {
          alert('รหัสผ่านไม่ถูกต้อง');
          return;
        }
        adminPassword = pw;
        sessionStorage.setItem('nihongo_admin_pw', pw);
      } catch (e) {
        // Fallback if testing locally without Netlify Functions
        if (pw !== 'nihongo2026') {
          alert('รหัสผ่านไม่ถูกต้อง (โหมดออฟไลน์ใช้ nihongo2026)');
          return;
        }
        adminPassword = pw;
      }
    }
    document.getElementById('cmsModalBackdrop').classList.add('open');
    renderAdminTab();
  }

  async function saveToCloud() {
    setStatus('กำลังบันทึกขึ้น Netlify...');
    try {
      const res = await fetch(API_CONTENT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword
        },
        body: JSON.stringify(cmsData)
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          adminPassword = '';
          sessionStorage.removeItem('nihongo_admin_pw');
        }
        setStatus('❌ บันทึกไม่สำเร็จ: ' + (json.error || res.status));
        return;
      }
      applyCMSData(cmsData);
      setStatus('✅ บันทึกขึ้นระบบเรียบร้อย! ผู้เรียนทุกคนจะเห็นการเปลี่ยนแปลงทันที');
    } catch (err) {
      setStatus('❌ เชื่อมต่อเซิร์ฟเวอร์ไม่ได้: ' + err.message);
    }
  }

  function renderAdminTab() {
    const body = document.getElementById('cmsBody');
    if (!body) return;

    if (currentTab === 'theme') {
      const t = cmsData.theme;
      body.innerHTML = `
        <div class="cms-grid-2">
          <div class="cms-field"><label>สีหลัก / ปุ่ม (Rose)</label><input type="color" data-theme="rose" value="${t.rose}"></div>
          <div class="cms-field"><label>สีรอง / แท็บ (Pink)</label><input type="color" data-theme="pink" value="${t.pink}"></div>
          <div class="cms-field"><label>สีพื้นหลังอ่อน (Pink 2)</label><input type="color" data-theme="pink2" value="${t.pink2}"></div>
          <div class="cms-field"><label>สีพื้นหลังเว็บ (Cream)</label><input type="color" data-theme="cream" value="${t.cream}"></div>
          <div class="cms-field"><label>สีหัวข้อ (Navy)</label><input type="color" data-theme="navy" value="${t.navy}"></div>
          <div class="cms-field"><label>สีข้อความ (Ink)</label><input type="color" data-theme="ink" value="${t.ink}"></div>
        </div>
      `;
      body.querySelectorAll('input[data-theme]').forEach((inp) => {
        inp.oninput = () => {
          cmsData.theme[inp.dataset.theme] = inp.value;
          applyTheme(cmsData.theme);
        };
      });
    } else if (currentTab === 'site') {
      const s = cmsData.site;
      const pagesHtml = (cmsData.customPages || [])
        .map(
          (p, idx) => `
          <div class="cms-card">
            <div class="cms-card-head">
              <span>หน้าเพิ่มเติม #${idx + 1}: ${escapeHtml(p.title)}</span>
              <button class="cms-btn-danger" data-del-page="${idx}">ลบหน้า</button>
            </div>
            <div class="cms-field"><label>ชื่อเมนู / หัวข้อหน้า</label><input type="text" data-page-title="${idx}" value="${escapeHtml(p.title)}"></div>
            <div class="cms-field"><label>หัวข้อย่อยภาษาญี่ปุ่น</label><input type="text" data-page-jp="${idx}" value="${escapeHtml(p.jp || '')}"></div>
            <div class="cms-field"><label>เนื้อหา (รองรับ HTML)</label><textarea rows="3" data-page-content="${idx}">${escapeHtml(p.content || '')}</textarea></div>
          </div>
        `
        )
        .join('');

      body.innerHTML = `
        <div class="cms-card">
          <div class="cms-card-head"><span>ข้อมูลหลักของเว็บไซต์</span></div>
          <div class="cms-field"><label>ชื่อเว็บไซต์ (ภาษาไทย)</label><input type="text" id="cmsSiteTitle" value="${escapeHtml(s.title)}"></div>
          <div class="cms-field"><label>ชื่อรอง (ภาษาญี่ปุ่น)</label><input type="text" id="cmsSiteSub" value="${escapeHtml(s.subtitle)}"></div>
          <div class="cms-field"><label>ข้อความท้ายเว็บ (Footer)</label><input type="text" id="cmsSiteFooter" value="${escapeHtml(s.footer)}"></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:14px 0 8px">
          <b>หน้าเพิ่มเติม (Custom Pages)</b>
          <button class="cms-btn-sec" id="cmsAddPageBtn">+ เพิ่มหน้าใหม่</button>
        </div>
        ${pagesHtml || '<p style="font-size:12px;color:#8f8188">ยังไม่มีหน้าเพิ่มเติม</p>'}
      `;

      document.getElementById('cmsSiteTitle').oninput = (e) => (cmsData.site.title = e.target.value);
      document.getElementById('cmsSiteSub').oninput = (e) => (cmsData.site.subtitle = e.target.value);
      document.getElementById('cmsSiteFooter').oninput = (e) => (cmsData.site.footer = e.target.value);
      document.getElementById('cmsAddPageBtn').onclick = () => {
        cmsData.customPages = cmsData.customPages || [];
        cmsData.customPages.push({
          id: 'p' + Date.now(),
          title: 'หน้าใหม่',
          jp: '新しいページ',
          content: '<p>พิมพ์เนื้อหาบทเรียนที่นี่...</p>'
        });
        renderAdminTab();
      };
      body.querySelectorAll('[data-del-page]').forEach((b) => {
        b.onclick = () => {
          cmsData.customPages.splice(Number(b.dataset.delPage), 1);
          renderAdminTab();
        };
      });
      body.querySelectorAll('[data-page-title]').forEach((i) => {
        i.oninput = () => (cmsData.customPages[Number(i.dataset.pageTitle)].title = i.value);
      });
      body.querySelectorAll('[data-page-jp]').forEach((i) => {
        i.oninput = () => (cmsData.customPages[Number(i.dataset.pageJp)].jp = i.value);
      });
      body.querySelectorAll('[data-page-content]').forEach((i) => {
        i.oninput = () => (cmsData.customPages[Number(i.dataset.pageContent)].content = i.value);
      });
    } else if (currentTab === 'manga') {
      const lessonsList = cmsData.lessons || [];
      if (!lessonsList.length) {
        body.innerHTML = '<p>ไม่พบข้อมูลบทเรียน</p>';
        return;
      }
      const lesson = lessonsList[selectedLessonIdx] || lessonsList[0];
      const panels = lesson.panels || [];

      body.innerHTML = `
        <div class="cms-field">
          <label>เลือกบทเรียน</label>
          <select id="cmsLessonSelect">
            ${lessonsList.map((l, i) => `<option value="${i}" ${i === selectedLessonIdx ? 'selected' : ''}>${escapeHtml(l.th || l.jp)}</option>`).join('')}
          </select>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:12px 0">
          <b>ช่องมังงะ (${panels.length} ช่อง)</b>
          <button class="cms-btn-sec" id="cmsAddPanelBtn">+ เพิ่มภาพ/ช่องมังงะ</button>
        </div>
        ${panels
          .map(
            (p, idx) => `
          <div class="cms-card">
            <div class="cms-card-head">
              <span>ช่องที่ ${idx + 1}</span>
              <button class="cms-btn-danger" data-del-panel="${idx}">ลบช่อง</button>
            </div>
            <div class="cms-grid-2">
              <div class="cms-field"><label>ข้อความญี่ปุ่น</label><input type="text" data-p-jp="${idx}" value="${escapeHtml(p.jp || p[0] || '')}"></div>
              <div class="cms-field"><label>คำแปลภาษาไทย</label><input type="text" data-p-th="${idx}" value="${escapeHtml(p.th || p[1] || '')}"></div>
            </div>
            <div class="cms-grid-2">
              <div class="cms-field">
                <label>อัปโหลดภาพมังงะใหม่</label>
                <input type="file" accept="image/*" data-p-img="${idx}">
                ${p.img ? `<div style="font-size:11px;color:#765b68;margin-top:4px">มีภาพแล้ว ✓</div>` : ''}
              </div>
              <div class="cms-field">
                <label>อัปโหลดไฟล์เสียง (MP3/WAV)</label>
                <input type="file" accept="audio/*" data-p-audio="${idx}">
                ${p.audioUrl ? `<div style="font-size:11px;color:#765b68;margin-top:4px">มีไฟล์เสียงแล้ว ✓</div>` : ''}
              </div>
            </div>
          </div>
        `
          )
          .join('')}
      `;

      document.getElementById('cmsLessonSelect').onchange = (e) => {
        selectedLessonIdx = Number(e.target.value);
        renderAdminTab();
      };
      document.getElementById('cmsAddPanelBtn').onclick = () => {
        lesson.panels = lesson.panels || [];
        lesson.panels.push({ jp: 'こんにちは！', th: 'สวัสดี!', emoji: '🌸' });
        renderAdminTab();
      };
      body.querySelectorAll('[data-del-panel]').forEach((b) => {
        b.onclick = () => {
          lesson.panels.splice(Number(b.dataset.delPanel), 1);
          renderAdminTab();
        };
      });
      body.querySelectorAll('[data-p-jp]').forEach((i) => {
        i.oninput = () => (lesson.panels[Number(i.dataset.pJp)].jp = i.value);
      });
      body.querySelectorAll('[data-p-th]').forEach((i) => {
        i.oninput = () => (lesson.panels[Number(i.dataset.pTh)].th = i.value);
      });
      body.querySelectorAll('[data-p-img]').forEach((i) => {
        i.onchange = async () => {
          const file = i.files[0];
          if (!file) return;
          setStatus('กำลังอัปโหลดภาพ...');
          try {
            const url = await uploadMediaFile(file);
            lesson.panels[Number(i.dataset.pImg)].img = url;
            setStatus('อัปโหลดภาพสำเร็จ ✓');
            renderAdminTab();
          } catch (err) {
            setStatus('❌ ' + err.message);
          }
        };
      });
      body.querySelectorAll('[data-p-audio]').forEach((i) => {
        i.onchange = async () => {
          const file = i.files[0];
          if (!file) return;
          setStatus('กำลังอัปโหลดไฟล์เสียง...');
          try {
            const url = await uploadMediaFile(file);
            lesson.panels[Number(i.dataset.pAudio)].audioUrl = url;
            setStatus('อัปโหลดไฟล์เสียงสำเร็จ ✓');
            renderAdminTab();
          } catch (err) {
            setStatus('❌ ' + err.message);
          }
        };
      });
    } else if (currentTab === 'vocab') {
      const wordsList = cmsData.words || [];
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <b>รายการคำศัพท์ (${wordsList.length} คำ)</b>
          <button class="cms-btn-sec" id="cmsAddWordBtn">+ เพิ่มคำศัพท์</button>
        </div>
        ${wordsList
          .map(
            (w, idx) => `
          <div class="cms-card">
            <div class="cms-card-head">
              <span>คำที่ ${idx + 1}: ${escapeHtml(w[0])}</span>
              <button class="cms-btn-danger" data-del-word="${idx}">ลบ</button>
            </div>
            <div class="cms-grid-2">
              <div class="cms-field"><label>ภาษาญี่ปุ่น</label><input type="text" data-w-0="${idx}" value="${escapeHtml(w[0])}"></div>
              <div class="cms-field"><label>คำอ่าน (Romaji/Kana)</label><input type="text" data-w-1="${idx}" value="${escapeHtml(w[1])}"></div>
              <div class="cms-field"><label>ความหมายภาษาไทย</label><input type="text" data-w-2="${idx}" value="${escapeHtml(w[2])}"></div>
              <div class="cms-field"><label>อีโมจิ</label><input type="text" data-w-3="${idx}" value="${escapeHtml(w[3] || '🌸')}"></div>
            </div>
          </div>
        `
          )
          .join('')}
      `;

      document.getElementById('cmsAddWordBtn').onclick = () => {
        cmsData.words.unshift(['あたらしい', 'atarashii', 'ใหม่', '✨']);
        renderAdminTab();
      };
      body.querySelectorAll('[data-del-word]').forEach((b) => {
        b.onclick = () => {
          cmsData.words.splice(Number(b.dataset.delWord), 1);
          renderAdminTab();
        };
      });
      [0, 1, 2, 3].forEach((col) => {
        body.querySelectorAll(`[data-w-${col}]`).forEach((i) => {
          i.oninput = () => (cmsData.words[Number(i.getAttribute(`data-w-${col}`))][col] = i.value);
        });
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    injectAdminUI();
    loadRemoteContent();
  });
})();
