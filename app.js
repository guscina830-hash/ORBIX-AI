const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

// ===== STATE =====
const state = {
  user: JSON.parse(localStorage.getItem('orbix_user') || 'null'),
  chat: JSON.parse(localStorage.getItem('orbix_chat') || '[]'),
  pinned: JSON.parse(localStorage.getItem('orbix_pinned') || '[]'),
  settings: JSON.parse(localStorage.getItem('orbix_settings') || '{}'),
};

// ===== SCREENS =====
function showScreen(id){
  $$('.screen').forEach(s => s.classList.remove('active'));
  $('#'+id).classList.add('active');
}
function boot(){
  if(state.user){ showScreen('main-screen'); initMain(); }
  else showScreen('login-screen');
}

// ===== LOGIN (LOCAL AUTH) =====
function login(provider){
  state.user = { name: 'User', provider, ts: Date.now() };
  localStorage.setItem('orbix_user', JSON.stringify(state.user));
  showScreen('main-screen'); initMain();
}
$('#btn-google').onclick = () => login('google');
$('#btn-facebook').onclick = () => login('facebook');
$('#btn-logout').onclick = () => {
  localStorage.removeItem('orbix_user');
  state.user = null; showScreen('login-screen');
  $('#sidebar').classList.remove('open');
  $('#sidebar-overlay').classList.remove('show');
};

// ===== MAIN INIT =====
function initMain(){
  loadSettings();
  renderChat();
  renderPinned();
  renderTools();
  applyTheme(state.settings.theme || 'neon');
  document.body.dataset.anim = state.settings.anim || 'on';
}

// ===== SIDEBAR =====
$('#btn-menu').onclick = () => {
  $('#sidebar').classList.add('open');
  $('#sidebar-overlay').classList.add('show');
};
$('#btn-close-sidebar').onclick = closeSidebar;
$('#sidebar-overlay').onclick = closeSidebar;
function closeSidebar(){
  $('#sidebar').classList.remove('open');
  $('#sidebar-overlay').classList.remove('show');
}

// ===== NAV VIEWS =====
$$('.side-item[data-view]').forEach(btn => {
  btn.onclick = () => {
    $$('.side-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    $$('.view').forEach(v => v.classList.remove('active'));
    $('#view-' + btn.dataset.view).classList.add('active');
    closeSidebar();
  };
});

// ===== DOTS MENU =====
$('#btn-dots').onclick = (e) => {
  e.stopPropagation();
  $('#dots-menu').classList.toggle('hidden');
};
document.addEventListener('click', (e) => {
  if(!$('#dots-menu').contains(e.target) && e.target !== $('#btn-dots'))
    $('#dots-menu').classList.add('hidden');
});
$('#opt-clear').onclick = () => {
  state.chat = []; localStorage.setItem('orbix_chat','[]');
  renderChat(); $('#dots-menu').classList.add('hidden');
};
$('#opt-pin').onclick = () => {
  const last = [...state.chat].reverse().find(m => m.role === 'assistant');
  if(last && state.pinned.length < 12){
    state.pinned.push({ text: last.content.slice(0,120), ts: Date.now() });
    localStorage.setItem('orbix_pinned', JSON.stringify(state.pinned));
    renderPinned();
  }
  $('#dots-menu').classList.add('hidden');
};
$('#opt-rename').onclick = () => {
  const n = prompt('Nama chat baru:');
  if(n) document.title = 'ORBIX AI — ' + n;
  $('#dots-menu').classList.add('hidden');
};
$('#opt-share').onclick = async () => {
  const txt = state.chat.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n');
  if(navigator.share) await navigator.share({ title:'ORBIX Chat', text: txt });
  else { await navigator.clipboard.writeText(txt); alert('Chat disalin.'); }
  $('#dots-menu').classList.add('hidden');
};

// ===== NEW CHAT =====
$('#btn-new-chat').onclick = () => {
  state.chat = []; localStorage.setItem('orbix_chat','[]');
  renderChat();
  $$('.view').forEach(v => v.classList.remove('active'));
  $('#view-chat').classList.add('active');
  $$('.side-item').forEach(b => b.classList.remove('active'));
  $('.side-item[data-view="chat"]').classList.add('active');
};

// ===== CHAT =====
function renderChat(){
  const box = $('#chat-messages');
  box.innerHTML = '';
  if(!state.chat.length){
    box.innerHTML = `<div class="msg ai">ORBIX siap. Tanya apa saja.</div>`;
    return;
  }
  state.chat.forEach(m => {
    const d = document.createElement('div');
    d.className = 'msg ' + (m.role === 'user' ? 'user' : 'ai');
    d.textContent = m.content;
    box.appendChild(d);
  });
  box.scrollTop = box.scrollHeight;
}
function appendMsg(role, content){
  state.chat.push({ role, content });
  localStorage.setItem('orbix_chat', JSON.stringify(state.chat));
  renderChat();
}

$('#chat-input').addEventListener('keydown', (e) => {
  if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); $('#chat-form').requestSubmit(); }
});
$('#chat-input').addEventListener('input', function(){
  this.style.height = 'auto';
  this.style.height = Math.min(this.scrollHeight, 120) + 'px';
});

$('#chat-form').onsubmit = async (e) => {
  e.preventDefault();
  const input = $('#chat-input');
  const text = input.value.trim();
  if(!text) return;
  if(!state.settings.apiKey || !state.settings.endpoint){
    appendMsg('assistant', '[ERROR] Isi API endpoint & key di Settings dulu.');
    return;
  }
  appendMsg('user', text);
  input.value = ''; input.style.height = 'auto';
  $('#typing').classList.remove('hidden');
  try {
    const res = await fetch(state.settings.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + state.settings.apiKey
      },
      body: JSON.stringify({
        model: state.settings.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: state.settings.system || 'You are ORBIX AI, a helpful assistant.' },
          ...state.chat
        ]
      })
    });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content || '[Kosong]';
    appendMsg('assistant', reply);
  } catch(err){
    appendMsg('assistant', '[ERROR] ' + err.message);
  } finally {
    $('#typing').classList.add('hidden');
  }
};

// ===== TOOLS =====
const TOOLS = [
  { id:'sum', name:'Summarizer', icon:'◈', prompt:'Ringkas teks berikut secara padat: ' },
  { id:'trans', name:'Translator', icon:'◇', prompt:'Terjemahkan teks berikut ke Bahasa Indonesia: ' },
  { id:'idea', name:'Idea Generator', icon:'✦', prompt:'Buat 5 ide kreatif tentang: ' },
  { id:'improve', name:'Text Improver', icon:'⟡', prompt:'Perbaiki dan buat lebih profesional teks berikut: ' },
  { id:'code', name:'Code Helper', icon:'⌘', prompt:'Bantu perbaiki/jelaskan kode berikut: ' },
  { id:'explain', name:'Explainer', icon:'◉', prompt:'Jelaskan secara sederhana: ' },
  { id:'email', name:'Email Writer', icon:'✉', prompt:'Tulis email profesional tentang: ' },
  { id:'content', name:'Content Generator', icon:'▣', prompt:'Buat konten kreatif tentang: ' },
];
function renderTools(){
  const g = $('#tools-grid');
  g.innerHTML = '';
  TOOLS.forEach(t => {
    const c = document.createElement('div');
    c.className = 'tool-card';
    c.innerHTML = `<div class="t-icon">${t.icon}</div><div class="t-name">${t.name}</div>`;
    c.onclick = () => {
      const userInput = prompt(t.name + ' — masukkan teks:');
      if(!userInput) return;
      $$('.view').forEach(v => v.classList.remove('active'));
      $('#view-chat').classList.add('active');
      $$('.side-item').forEach(b => b.classList.remove('active'));
      $('.side-item[data-view="chat"]').classList.add('active');
      $('#chat-input').value = t.prompt + userInput;
      $('#chat-form').requestSubmit();
    };
    g.appendChild(c);
  });
}

// ===== PINNED =====
function renderPinned(){
  const list = $('#pinned-list');
  list.innerHTML = '';
  state.pinned.forEach((p, i) => {
    const d = document.createElement('div');
    d.className = 'pin-item';
    d.innerHTML = `<div class="pin-num">${i+1}</div><div class="pin-text">${escapeHtml(p.text)}</div><button class="pin-del">✕</button>`;
    d.querySelector('.pin-del').onclick = () => {
      state.pinned.splice(i,1);
      localStorage.setItem('orbix_pinned', JSON.stringify(state.pinned));
      renderPinned();
    };
    list.appendChild(d);
  });
  if(!state.pinned.length)
    list.innerHTML = `<p style="color:var(--sub);font-size:13px;text-align:center;padding:20px">Belum ada catatan.</p>`;
}
$('#pin-form').onsubmit = (e) => {
  e.preventDefault();
  const v = $('#pin-input').value.trim();
  if(!v) return;
  if(state.pinned.length >= 12){ alert('Maksimal 12 catatan.'); return; }
  state.pinned.push({ text: v, ts: Date.now() });
  localStorage.setItem('orbix_pinned', JSON.stringify(state.pinned));
  $('#pin-input').value = '';
  renderPinned();
};

// ===== SETTINGS =====
function loadSettings(){
  $('#set-endpoint').value = state.settings.endpoint || 'https://api.openai.com/v1/chat/completions';
  $('#set-model').value = state.settings.model || 'gpt-4o-mini';
  $('#set-key').value = state.settings.apiKey || '';
  $('#set-system').value = state.settings.system || 'Kamu adalah ORBIX AI.';
  $('#set-theme').value = state.settings.theme || 'neon';
  $('#set-anim').value = state.settings.anim || 'on';
}
$('#btn-save-settings').onclick = () => {
  state.settings = {
    endpoint: $('#set-endpoint').value.trim(),
    model: $('#set-model').value.trim(),
    apiKey: $('#set-key').value.trim(),
    system: $('#set-system').value.trim(),
    theme: $('#set-theme').value,
    anim: $('#set-anim').value,
  };
  localStorage.setItem('orbix_settings', JSON.stringify(state.settings));
  applyTheme(state.settings.theme);
  document.body.dataset.anim = state.settings.anim;
  alert('Settings disimpan.');
};
$('#btn-clear-creds').onclick = () => {
  state.settings = {};
  localStorage.removeItem('orbix_settings');
  loadSettings();
  alert('Kredensial dihapus.');
};
function applyTheme(t){
  document.body.dataset.theme = t;
  document.documentElement.dataset.theme = t;
}

// ===== UTIL =====
function escapeHtml(s){ return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ===== PWA =====
if('serviceWorker' in navigator){
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(()=>{}));
}

// ===== BOOT =====
boot();
