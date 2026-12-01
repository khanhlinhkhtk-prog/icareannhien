import { SkyTruongVoice } from './skytruong-voice-client.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const icons = { home: 'home', meals: 'bowl', companion: 'heart', medicine: 'med', history: 'clock' };
const names = { home: 'Tổng quan', meals: 'Bữa ăn của mình', companion: 'Bạn đồng hành', medicine: 'Thuốc & xét nghiệm', history: 'Lịch sử chăm sóc', family: 'Gia đình của mình' };
const colors = { meals: 'peach', companion: 'sage', medicine: 'lavender' };
const descriptions = {
 meals: { eyebrow: 'ĂN NGON, SỐNG KHỎE MỖI NGÀY', title: 'Bữa ăn của mình', description: 'Một tấm ảnh, một chút chia sẻ — cùng hiểu bữa ăn hơn.', welcome: 'Hôm nay mình ăn gì nào?', intro: 'Gửi ảnh trước và sau bữa ăn. Mình cùng xem món ăn và lượng còn lại nhé.', prompts: ['Gợi ý một bữa ăn dễ nhai', 'Mấy hôm nay mình thấy ăn không ngon'] },
 companion: { eyebrow: 'LẮNG NGHE BẠN, MỖI NGÀY', title: 'Bạn đồng hành', description: 'Tâm sự, luyện trí nhớ và trao đổi về những thay đổi sức khỏe.', welcome: 'Mình ở đây để lắng nghe.', intro: 'Bạn muốn kể chuyện hôm nay, chơi một trò nhớ từ hay hỏi về sức khỏe?', prompts: ['Hôm nay mình muốn tâm sự', 'Cùng chơi một trò luyện trí nhớ', 'Mình bị ho, cần theo dõi gì?'] },
 medicine: { eyebrow: 'HIỂU RÕ HƠN, AN TÂM HƠN', title: 'Thuốc & xét nghiệm', description: 'Đọc ảnh, rà soát thuốc và giải thích thông tin có nguồn.', welcome: 'Cùng đọc để hiểu rõ hơn.', intro: 'Gửi ảnh đơn thuốc hoặc phiếu xét nghiệm, thêm thông tin bạn muốn hỏi. Mình sẽ tra cứu và dẫn nguồn.', prompts: ['Kiểm tra tương tác thuốc của mình', 'Giúp mình đọc kết quả xét nghiệm'] },
};
const state = { page: 'home', threads: [], meals: [], thread: null, messages: [], files: [], meal: null, attachments: [], sending: false, filter: 'all', voice: null, recorder: null, recordingPromise: null, voiceBusy: false, voiceStopping: false, cough: false, audioItems: 0, voiceText: new Map(), voiceBubbles: new Map(), aiAudio: new Map(), completedText: new Set(), completedInput: new Set(), timer: null, coughTimer: null, voiceStartedAt: 0, voiceMax: 300, pendingSaves: new Set(), pendingVoiceThreads: new Map() };
let installPrompt = null;
let toastTimeout;
let loadVersion = 0;
let pendingTimer;
state.auth=null;state.familyData=null;state.historyMember='all';

function element(tag, className, text) {
 const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el;
}
function icon(name, className = '') {
 const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
 if (className) svg.setAttribute('class', className);
 const use = document.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', '#i-' + name); svg.append(use); return svg;
}
function toast(message, error = false) {
 const node = $('#toast'); node.textContent = message; node.classList.toggle('error', error); node.hidden = false;
 clearTimeout(toastTimeout); toastTimeout = setTimeout(() => { node.hidden = true; }, error ? 9000 : 4500);
}
async function api(path, options = {}) {
 const response = await fetch('/api' + path, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
 const body = await response.json().catch(() => ({}));
 if (!response.ok) {
  if (response.status === 401 && path !== '/login' && path !== '/auth') showLogin();
  if (body.code === 'approval_required') void bootstrapAuth();
  const error = new Error(body.error || 'Không tải được dữ liệu. Vui lòng thử lại.'); error.code = body.code; error.saved = body.saved; throw error;
 }
 return body;
}
const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });
function localDate(date = new Date()) {
 return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function dateText(value, time = true) {
 return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', ...(time ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }) }).format(new Date(value));
}
function inlineMarkdown(parent, value) {
 // Build DOM nodes instead of interpreting model output as HTML.
 const re = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;
 let last = 0;
 for (const match of value.matchAll(re)) {
  parent.append(document.createTextNode(value.slice(last, match.index)));
  if (match[1]) {
   const link = element('a', '', match[1]); link.href = match[2]; link.target = '_blank'; link.rel = 'noopener noreferrer'; parent.append(link);
  } else parent.append(element(match[3] ? 'strong' : 'code', '', match[3] || match[4]));
  last = match.index + match[0].length;
 }
 parent.append(document.createTextNode(value.slice(last)));
}
function markdown(parent, text) {
 parent.replaceChildren();
 let list;
 for (const line of text.split('\n')) {
  if (!line.trim()) { list = null; continue; }
  let node;
  if (/^#{1,4}\s/.test(line)) { node = element('h3'); inlineMarkdown(node, line.replace(/^#{1,4}\s/, '')); list = null; }
  else if (/^\s*[-*]\s/.test(line) || /^\s*\d+[.)]\s/.test(line)) {
   const type = /^\s*\d/.test(line) ? 'ol' : 'ul';
   if (!list || list.tagName.toLowerCase() !== type) { list = element(type); parent.append(list); }
   node = element('li'); inlineMarkdown(node, line.replace(/^\s*(?:[-*]|\d+[.)])\s/, '')); list.append(node); continue;
  } else { node = element('p'); inlineMarkdown(node, line); list = null; }
  parent.append(node);
 }
}
function showLogin() {
 clearInterval(pendingTimer);state.auth=null;state.familyData=null;state.historyMember='all';
 if (state.voice) void stopVoice();
 $('#login-screen').hidden = false; $('#app-shell').hidden = true;
 $('#auth-entry').hidden=false;$('#pending-entry').hidden=true;
 state.thread = null; state.messages = []; state.files = []; state.threads = []; state.meals = [];
 $('#chat-messages').replaceChildren(); $('#recent-list').replaceChildren(); $('#history-list').replaceChildren(); $('#tool-history').replaceChildren();
}
async function showApp() {
 clearInterval(pendingTimer);await refreshFamily();
 $('#login-screen').hidden = true; $('#app-shell').hidden = false;
 await refreshState(); await navigate(location.hash.slice(1) || 'home', { updateHash: false });
}
async function refreshState() {
 const data = await api('/state'); state.threads = data.threads; state.meals = data.meals;
 renderRecent(); renderHistory(); renderToolHistory(); renderChart();
}
function resetThread() {
 ++loadVersion;
 state.thread = null; state.messages = []; state.files = []; state.meal = null;
 clearAttachments(); $('#chat-input').value = ''; $('#chat-input').rows = 1;
 $('#meal-date').value = localDate(); $('#meal-portion').value = ''; $('#save-portion').hidden = true;
 $('#meal-label').disabled = false; $('#meal-date').disabled = false;
 renderMessages();
}
async function navigate(page, { updateHash = true, threadId = null } = {}) {
 if (!names[page]) page = 'home';
 if ((state.voice || state.voiceBusy) && (page !== 'companion' || (threadId && threadId !== state.thread?.id))) await stopVoice();
 if (state.sending && (page !== state.page || (threadId && threadId !== state.thread?.id))) { toast('Mình đang trả lời. Bạn chờ xong rồi chuyển cuộc trò chuyện nhé.'); return; }
 const previous = state.page; state.page = page;
 if (updateHash && location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
 $$('.page').forEach(el => { el.hidden = true; });
 $('#page-label').textContent = names[page];
 $$('[data-page]').forEach(button => button.classList.toggle('active', button.dataset.page === page));
 if (descriptions[page]) {
  $('#page-tool').hidden = false;
  const d = descriptions[page]; $('#tool-eyebrow').textContent = d.eyebrow; $('#tool-title').textContent = d.title; $('#tool-description').textContent = d.description;
  $('#meal-details').hidden = page !== 'meals'; $('#voice-details').hidden = page !== 'companion'; $('#medicine-details').hidden = page !== 'medicine';
  $('#tool-tab-chat').textContent = page === 'medicine' ? 'Chat tra cứu' : page === 'companion' ? 'Trò chuyện' : 'Chat & ảnh';
  $('#tool-tab-details').textContent = page === 'medicine' ? 'Hướng dẫn' : page === 'companion' ? 'Gọi AI & tiếng ho' : 'Ghi bữa ăn';
  setToolPane('chat');
  $('#chat-subtitle').textContent = page === 'medicine' ? 'Tra cứu web · có nguồn trích dẫn' : 'Người bạn chăm sóc mỗi ngày';
  if (threadId) await loadThread(threadId);
  else if (previous !== page || state.thread?.mode !== page) resetThread();
  renderToolHistory(); renderChart();
  if (page === 'companion') void loadVoices();
 } else { ++loadVersion; $('#page-' + page).hidden = false; if (page === 'history') {await refreshState();renderHistory();} if(page==='family')await refreshFamily(); }
 window.scrollTo({ top: 0, behavior: 'smooth' });
}
function emptyNode(text, name = 'leaf') { const node = element('div', 'empty-state'); node.append(icon(name), document.createTextNode(text)); return node; }
function setToolPane(pane) {
 $('#page-tool').classList.toggle('pane-details', pane === 'details');
 $$('[data-tool-pane]').forEach(button => { button.classList.toggle('active', button.dataset.toolPane === pane); button.setAttribute('aria-pressed', String(button.dataset.toolPane === pane)); });
}
function threadItem(thread, type = 'recent') {
 const button = element('button', type === 'history' ? 'history-card' : 'recent-item'); button.type = 'button';
 const badge = element('span', 'feature-icon ' + colors[thread.mode]); badge.append(icon(icons[thread.mode]));
 const text = element('div');
 text.append(element(type === 'history' ? 'h3' : 'strong', '', thread.title), element(type === 'history' ? 'p' : 'small', '', `${thread.member_name || ''} · ${names[thread.mode]} · ${thread.shared?'Đã chia sẻ':'Riêng tư'} · ${dateText(thread.updated || thread.created)}`));
 button.append(badge, text, icon('arrow')); button.addEventListener('click', () => void navigate(thread.mode, { threadId: thread.id }).catch(error => toast(error.message, true))); return button;
}
function renderRecent() { const node = $('#recent-list'); node.replaceChildren(...state.threads.slice(0, 3).map(t => threadItem(t))); if (!state.threads.length) node.append(emptyNode('Chưa có lịch sử. Bắt đầu bằng một bữa ăn hoặc một câu chuyện nhé.')); }
function renderHistory() {
 const items = state.threads.filter(t => (state.filter === 'all' || t.mode === state.filter)&&(state.historyMember==='all'||t.member_id===state.historyMember)); const node = $('#history-list');
 node.replaceChildren(...items.map(t => threadItem(t, 'history'))); if (!items.length) node.append(emptyNode('Chưa có nội dung trong mục này.', 'clock'));
}
function renderToolHistory() {
 const node = $('#tool-history'); const items = state.threads.filter(t => t.mode === state.page).slice(0, 5);
 node.replaceChildren(...items.map(t => { const button = element('button', 'thread-button', t.title); button.append(element('small', '', dateText(t.updated || t.created))); button.addEventListener('click', () => void navigate(t.mode, { threadId: t.id }).catch(e => toast(e.message, true))); return button; }));
 if (!items.length) node.append(element('p', 'tiny', 'Câu chuyện của bạn sẽ xuất hiện ở đây.'));
}
function renderChart() {
 const node = $('#meal-chart'); node.replaceChildren();
 for (let offset = 6; offset >= 0; offset--) {
  const day = new Date(); day.setUTCDate(day.getUTCDate() - offset); const key = localDate(day);
  const meals = state.meals.filter(m => m.date === key && m.portion !== null && m.member_id===state.auth?.member.id); const avg = meals.length ? meals.reduce((sum, m) => sum + m.portion, 0) / meals.length : null;
  const column = element('div', 'chart-column'); const track = element('div', 'chart-track');
  if (avg !== null) { const bar = element('div', 'chart-bar'); bar.style.height = Math.max(3, avg * 100) + '%'; track.append(bar); }
  column.append(element('small', '', avg === null ? '—' : Math.round(avg * 100) + '%'), track, element('span', '', key.slice(8) + '/' + key.slice(5, 7)));
  column.title = `${key}: ${meals.length ? meals.length + ' bữa đã xác nhận' : 'chưa có dữ liệu'}`; node.append(column);
 }
}
async function ensureThread() {
 if (state.thread) return state.thread;
 const thread = await post('/threads', { mode: state.page, shared: $('#thread-shared').checked }); state.thread = thread; state.threads.unshift(thread); renderToolHistory(); return thread;
}
async function loadThread(threadId) {
 const version = ++loadVersion; const data = await api('/threads/' + threadId);
 if (version !== loadVersion) return;
 state.thread = data.thread; state.messages = data.messages; state.files = data.files; state.meal = data.meal;
 clearAttachments(); $('#chat-input').value = '';
 if (data.meal) {
  $('#meal-label').value = data.meal.label; $('#meal-date').value = data.meal.date; $('#meal-portion').value = data.meal.portion === null ? '' : String(data.meal.portion);
 } else { $('#meal-date').value = localDate(); $('#meal-portion').value = ''; }
 $('#meal-label').disabled = Boolean(data.meal); $('#meal-date').disabled = Boolean(data.meal); $('#save-portion').hidden = !data.meal;
 renderMessages();
}
function messageNode(message) {
 const node = element('article', 'message ' + message.role); node.dataset.messageId = message.id;
 node.append(element('div', 'message-label', message.role === 'assistant' ? '✧ An Nhiên' : 'Bạn'));
 const images = state.files.filter(f => f.message_id === message.id && f.mime.startsWith('image/'));
 if (images.length) {
  const grid = element('div', 'message-images');
  for (const file of images) { const a = element('a'); a.href = '/api/files/' + file.id; a.target = '_blank'; a.rel = 'noopener'; const img = element('img'); img.src = a.href; img.alt = file.name; img.loading = 'lazy'; a.append(img); grid.append(a); }
  node.append(grid);
 }
 const bubble = element('div', 'message-bubble'); markdown(bubble, message.text); node.append(bubble);
 if (message.sources?.length) { const sources = element('div', 'source-list'); for (const source of message.sources) { if (!/^https?:\/\//.test(source.url)) continue; const link = element('a', 'source-link', '↗ ' + source.title); link.href = source.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; sources.append(link); } node.append(sources); }
 node.append(element('span', 'message-time', dateText(message.created))); return node;
}
function recordingNode(file) {
 const node = element('div', 'recording-item'); node.append(element('strong', '', `${file.speaker === 'assistant' ? 'Giọng An Nhiên' : file.speaker === 'cough' ? 'Bản ghi tiếng ho' : 'Giọng của bạn'} · ${dateText(file.created)}`));
 const audio = element('audio'); audio.controls = true; audio.preload = 'none'; audio.src = '/api/files/' + file.id;
 const download = element('a', '', '↓ Tải bản ghi'); download.href = audio.src; download.download = `${file.speaker}-${file.id}.${file.mime.includes('wav') ? 'wav' : file.mime.includes('mp4') ? 'm4a' : file.mime.includes('ogg') ? 'ogg' : 'webm'}`;
 node.append(audio, download); return node;
}
function renderMessages() {
 const list = $('#chat-messages'); list.replaceChildren(); const prompts = $('#chat-prompts'); prompts.replaceChildren();
 const d = descriptions[state.page]; if (!d) return;
 if (!state.messages.length && !state.files.length) {
  const welcome = element('div', 'chat-welcome'); const badge = element('div', 'welcome-icon'); badge.append(icon(icons[state.page])); welcome.append(badge, element('h2', '', d.welcome), element('p', '', d.intro)); list.append(welcome);
  for (const text of d.prompts) { const chip = element('button', 'prompt-chip', text); chip.type = 'button'; chip.addEventListener('click', () => { $('#chat-input').value = text; $('#chat-input').focus(); }); prompts.append(chip); }
 }
 const timeline = [...state.messages.map(m => ({ kind: 'message', created: m.created, data: m })), ...state.files.filter(f => f.mime.startsWith('audio/')).map(f => ({ kind: 'audio', created: f.created, data: f }))].sort((a, b) => a.created.localeCompare(b.created));
 for (const item of timeline) list.append(item.kind === 'message' ? messageNode(item.data) : recordingNode(item.data));
 $('#delete-conversation').disabled = !state.thread;
 updateThreadAccess();
 scrollChat();
}
function scrollChat() { const list = $('#chat-messages'); requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; }); }
function setBusy(busy) {
 state.sending = busy; $('#send-button').disabled = busy; $('#chat-input').disabled = busy; $('#new-conversation').disabled = busy; $('#delete-conversation').disabled = busy || !state.thread;
 $('#image-input').disabled = busy; $('#voice-start').disabled = busy; $('#cough-start').disabled = busy;
 $('#loading-message')?.remove();
 if (busy) { const node = element('div', 'loading-bubble'); node.id = 'loading-message'; const dots = element('span', 'dots'); dots.append(element('span'), element('span'), element('span')); node.append(dots, document.createTextNode(state.page === 'medicine' ? 'Đang đọc và tra cứu nguồn y khoa…' : 'An Nhiên đang suy nghĩ…')); $('#chat-messages').append(node); scrollChat(); }
}
function isReadOnly(){return Boolean(state.thread&&!state.thread.editable);}
function updateThreadAccess(){
 const readonly=isReadOnly();$('#sharing-controls').hidden=readonly;$('#readonly-notice').hidden=!readonly;
 $('#thread-shared').checked=state.thread?Boolean(state.thread.shared):state.page!=='companion';
 $('#sharing-description').textContent=state.thread?`Chia sẻ thông tin của ${state.thread.member_name||'bạn'} với người quản lý gia đình`:'Chia sẻ với người quản lý gia đình';
 $('#chat-form').hidden=readonly;$('#chat-prompts').hidden=readonly;$('#delete-conversation').disabled=readonly||!state.thread;
 $('#voice-start').disabled=readonly;$('#cough-start').disabled=readonly;$('#save-portion').disabled=readonly;
}
function authTab(mode){
 $$('[data-auth]').forEach(button=>{button.classList.toggle('active',button.dataset.auth===mode);button.setAttribute('aria-pressed',String(button.dataset.auth===mode));});
 $$('[data-auth-panel]').forEach(panel=>{panel.hidden=panel.dataset.authPanel!==mode;});$('#login-error').textContent='';
}
async function bootstrapAuth(){
 const auth=await api('/auth');state.auth=auth;
 if(!auth.authenticated){showLogin();return;}
 if(auth.member.status==='pending'){
  $('#login-screen').hidden=false;$('#app-shell').hidden=true;$('#auth-entry').hidden=true;$('#pending-entry').hidden=false;
  $('#pending-description').textContent=`${auth.member.name}, bạn đang chờ được duyệt vào ${auth.family.name}.`;
  clearInterval(pendingTimer);pendingTimer=setInterval(()=>void bootstrapAuth().catch(()=>{}),10000);return;
 }
 await showApp();
}
async function refreshFamily(){
 const data=await api('/family');state.familyData=data;state.auth=data;
 $('#family-title').textContent=data.family.name;$('#family-breadcrumb').textContent=data.family.name;
 $('#family-role-label').textContent=`Bạn là ${data.member.name} · ${roleName(data.member.role)}`;
 $('#family-shortcut').textContent=data.member.name.split(/\s+/).slice(-2).map(n=>n[0]).join('').toUpperCase();
 $('#my-family-profile').replaceChildren(element('h3','',data.member.name),element('p','muted',roleName(data.member.role)),element('p','tiny',data.member.hasAccount?'Bạn đăng nhập lại bằng email và mật khẩu.':'Hồ sơ này được ghi nhớ trên thiết bị. Nếu đổi máy, dùng mã gia đình và nhờ chủ gia đình duyệt hồ sơ mới.'));
 $('#invite-panel').hidden=data.member.role!=='owner';$('#family-invite-code').textContent=data.family.inviteCode||'';$('#family-name-input').value=data.family.name;
 const canManage=['owner','admin'].includes(data.member.role);$('#members-title').textContent=canManage?'Thành viên & yêu cầu tham gia':'Hồ sơ thành viên';
 $('#member-count').textContent=`${data.members.filter(m=>m.status==='active').length} đang hoạt động`;
 const list=$('#family-members');list.replaceChildren();
 for(const member of data.members){
  const row=element('article','member-row');row.dataset.memberId=member.id;
  const badge=element('div','member-avatar',member.name.split(/\s+/).slice(-2).map(n=>n[0]).join('').toUpperCase());const copy=element('div','member-copy');
  copy.append(element('strong','',member.name+(member.id===data.member.id?' (bạn)':'')),element('small','',member.status==='pending'?'Đang chờ duyệt':roleName(member.role)));
  const actions=element('div','member-actions');
  const actionButton=(label,action,danger=false)=>{const button=element('button','button '+(danger?'danger':'secondary'),label);button.type='button';button.dataset.action=action;button.addEventListener('click',()=>void memberAction(member,action));actions.append(button);};
  if(canManage&&member.id!==data.member.id&&member.role!=='owner'&&(data.member.role==='owner'||member.role==='member')){
   if(member.status==='pending')actionButton('Duyệt','approve');
   if(data.member.role==='owner'&&member.status==='active')actionButton(member.role==='admin'?'Gỡ quyền quản lý':'Giao quyền quản lý',member.role==='admin'?'demote':'promote');
   actionButton(member.status==='pending'?'Từ chối':'Xóa thành viên','remove',true);
  }
  if(canManage&&member.status==='active'){
   const view=element('button','text-button','Xem nhật ký ↗');view.type='button';view.addEventListener('click',()=>{state.historyMember=member.id;$('#history-member').value=member.id;void navigate('history').catch(e=>toast(e.message,true));});actions.append(view);
  }
  row.append(badge,copy,actions);list.append(row);
 }
 const select=$('#history-member');select.replaceChildren(new Option('Tất cả thông tin được phép xem','all'));
 for(const member of data.members.filter(m=>m.status==='active'))select.append(new Option(member.name,member.id));
 if(![...select.options].some(o=>o.value===state.historyMember))state.historyMember='all';select.value=state.historyMember;
}
function roleName(role){return {owner:'Chủ gia đình',admin:'Người quản lý',member:'Thành viên'}[role]||'Thành viên';}
async function memberAction(member,action){
 if(action==='remove'&&!confirm(`Bạn muốn ${member.status==='pending'?'từ chối':'xóa'} ${member.name}? Thành viên sẽ không còn truy cập gia đình này.`))return;
 try{await api('/family/members/'+member.id,{method:'PATCH',body:JSON.stringify({action})});await refreshFamily();await refreshState();toast('Đã cập nhật thành viên.');}catch(error){toast(error.message,true);}
}
async function signOut(){
 if(state.sending){toast('Đợi AI trả lời xong rồi đăng xuất nhé.');return;}
 if(state.auth?.member&&!state.auth.member.hasAccount&&!confirm('Hồ sơ thành viên được ghi nhớ trên thiết bị. Nếu đăng xuất, bạn sẽ cần mã gia đình và chủ gia đình duyệt lại hồ sơ mới. Tiếp tục?'))return;
 try{if(state.voice)await stopVoice();await post('/logout',{});++loadVersion;showLogin();authTab('login');}catch(error){toast(error.message,true);}
}
function fileAsData(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('Không đọc được tệp.')); reader.readAsDataURL(file); }); }
async function prepareImage(file) {
 if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Chọn ảnh JPEG, PNG hoặc WebP. Với iPhone, chọn ảnh ở định dạng tương thích JPEG.');
 if (file.size > 20 * 1024 * 1024) throw new Error('Ảnh quá lớn, vui lòng chọn ảnh dưới 20 MB.');
 const bitmap = await createImageBitmap(file);
 const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height)); const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
 const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
 const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .85)); if (!blob) throw new Error('Không xử lý được ảnh.');
 return { name: file.name, data: await fileAsData(blob) };
}
function clearAttachments() { state.attachments = []; $('#image-input').value = ''; renderAttachments(); }
function renderAttachments() {
 const preview = $('#attachment-preview'); preview.replaceChildren();
 state.attachments.forEach((image, index) => { const item = element('div', 'preview-image'); const img = element('img'); img.src = image.data; img.alt = image.name; const remove = element('button', '', '×'); remove.type = 'button'; remove.setAttribute('aria-label', 'Bỏ ảnh ' + (index + 1)); remove.addEventListener('click', () => { state.attachments.splice(index, 1); renderAttachments(); }); item.append(img, remove, element('small', '', state.page === 'meals' ? `${index === 0 ? 'Trước bữa' : index === 1 ? 'Sau bữa' : 'Ảnh bổ sung'}` : image.name)); preview.append(item); });
}
async function sendChat(event) {
 event.preventDefault(); if (state.sending) return;
 if(isReadOnly()){toast('Đây là nội dung được chia sẻ. Chọn Bắt đầu mới để trò chuyện bằng hồ sơ của bạn.');return;}
 const text = $('#chat-input').value.trim(); if (!text && !state.attachments.length) return;
 if (state.voice) {
  if (state.attachments.length) { toast('Kết thúc voice trước khi gửi ảnh nhé.'); return; }
  try { state.voice.mute(true); $('#voice-mute').textContent = 'Bật mic'; state.voice.sendText(text); await saveTranscript('user', text, state.thread.id); $('#chat-input').value = ''; } catch (error) { toast(error.message, true); } return;
 }
 const attachments = [...state.attachments]; const page = state.page; let thread;
 try {
  if (page === 'meals' && !state.meal && !attachments.length && !state.messages.length) { toast('Bạn có thể thêm ảnh bữa ăn bằng nút máy ảnh. Chat tư vấn vẫn dùng được.'); }
  setBusy(true); thread = await ensureThread();
  const meal = page === 'meals' && !state.meal && attachments.length ? { label: $('#meal-label').value, date: $('#meal-date').value, portion: $('#meal-portion').value === '' ? null : Number($('#meal-portion').value) } : undefined;
  const result = await post('/chat', { threadId: thread.id, text: text || (page === 'meals' ? 'Ảnh được gửi theo thứ tự trước bữa, sau bữa (nếu có). Hãy phân tích bữa ăn; nếu thiếu ảnh thì nói rõ.' : 'Giúp mình đọc và phân tích các ảnh đính kèm.'), images: attachments, meal });
  $('#chat-input').value = ''; clearAttachments();
  await loadThread(thread.id); await refreshState();
  if (page === 'medicine' && !result.searched) toast('Chưa xác nhận được lượt tra cứu web. Kiểm tra kỹ nguồn trước khi dùng kết quả.', true);
 } catch (error) {
  toast(error.message, true);
  if (error.saved && thread) { $('#chat-input').value = ''; clearAttachments(); await loadThread(thread.id).catch(() => {}); await refreshState().catch(() => {}); }
 } finally { setBusy(false); }
}
async function loadVoices() {
 if ($('#voice-select').dataset.loaded === 'true') return;
 try {
  const data = await api('/voice/options'); const select = $('#voice-select'); select.replaceChildren();
  const raw = data.voices; const entries = Array.isArray(raw) ? raw : raw?.data || raw?.voices || [];
  for (const voice of entries) { const value = voice.id || voice.voice_id || voice.value; if (!value) continue; const option = element('option', '', voice.name || voice.display_name || voice.label || value); option.value = value; select.append(option); }
  if (!select.options.length) { const option = element('option', '', data.configuredVoice || 'Chưa có giọng khả dụng'); option.value = data.configuredVoice || ''; select.append(option); }
  if (data.configuredVoice && [...select.options].some(o => o.value === data.configuredVoice)) select.value = data.configuredVoice;
  select.dataset.loaded = 'true';
  if (data.needsTts) { $('#voice-config-error').textContent = 'Khóa hiện tại chưa đủ cấu hình Voice. Thêm khóa TTS hoặc khóa Voice Chat trong cấu hình máy chủ. Bạn vẫn có thể chat bên cạnh.'; $('#voice-config-error').hidden = false; }
 } catch (error) { $('#voice-config-error').textContent = error.message; $('#voice-config-error').hidden = false; $('#voice-select').replaceChildren(new Option('Chưa tải được danh sách giọng', '')); }
}
function keepSave(promise) {
 state.pendingSaves.add(promise); promise.finally(() => state.pendingSaves.delete(promise)).catch(() => {}); return promise;
}
async function saveTranscript(role, text, threadId) {
 const message = await post('/transcripts', { threadId, role, text });
 if (state.thread?.id === threadId) {
  state.messages.push(message); const welcome = $('#chat-messages .chat-welcome'); if (welcome) welcome.remove(); $('#chat-prompts').replaceChildren(); $('#chat-messages').append(messageNode(message)); scrollChat();
 }
 return message;
}
async function uploadAudio(blob, speaker, threadId) {
 if (!blob.size) return;
 if (blob.size > 11500000) { toast('Bản ghi vượt giới hạn lưu. Hãy dùng phiên ngắn hơn.', true); return; }
 const dataUrl = await fileAsData(blob); const file = await post('/recordings', { threadId, audio: dataUrl.split(',')[1], mime: blob.type || 'audio/webm', speaker });
 if (state.thread?.id === threadId) { state.files.push(file); $('#chat-messages').append(recordingNode(file)); scrollChat(); }
 return file;
}
function toWav(chunks, rate = 48000) {
 const length = chunks.reduce((sum, c) => sum + c.byteLength, 0); const buffer = new ArrayBuffer(44 + length); const view = new DataView(buffer);
 function string(offset, text) { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); }
 string(0, 'RIFF'); view.setUint32(4, 36 + length, true); string(8, 'WAVE'); string(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); string(36, 'data'); view.setUint32(40, length, true);
 const out = new Uint8Array(buffer); let offset = 44; for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; } return new Blob([buffer], { type: 'audio/wav' });
}
function startRecording(client, threadId, cough) {
 if (!window.MediaRecorder || !client.stream) throw new Error('Trình duyệt chưa hỗ trợ lưu bản ghi. Thử Chrome, Edge hoặc Safari mới nhất.');
 const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
 const recorder = new MediaRecorder(client.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 48000 });
 const chunks = []; state.recorder = recorder;
 state.recordingPromise = new Promise(resolve => {
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  recorder.onerror = () => toast('Không lưu được bản ghi từ mic. Vui lòng kết thúc và thử lại.', true);
  recorder.onstop = async () => {
   const promise = uploadAudio(new Blob(chunks, { type: recorder.mimeType }), cough ? 'cough' : 'user', threadId).catch(error => toast('Chưa lưu được bản ghi: ' + error.message, true));
   await keepSave(promise); resolve();
  };
 });
 recorder.start(1000);
}
function voiceTextNode(responseId) {
 let bubble = state.voiceBubbles.get(responseId);
 if (!bubble) { const node = element('article', 'message assistant'); node.dataset.voiceResponse = responseId; node.append(element('div', 'message-label', '✧ An Nhiên · đang trả lời')); bubble = element('div', 'message-bubble'); node.append(bubble); $('#chat-messages .chat-welcome')?.remove(); $('#chat-prompts').replaceChildren(); $('#chat-messages').append(node); state.voiceBubbles.set(responseId, bubble); }
 return bubble;
}
function flushAiAudio(responseId, threadId) {
 const chunks = state.aiAudio.get(responseId); if (!chunks?.length) return;
 state.aiAudio.delete(responseId); keepSave(uploadAudio(toWav(chunks), 'assistant', threadId).catch(error => toast('Chưa lưu được giọng AI: ' + error.message, true)));
}
function voiceEvent(event, threadId) {
 if (event.type === 'skytruong.client.ready') $('#voice-status').textContent = state.cough ? 'Ghi tiếng ho tối đa 20 giây, sau đó chọn Nhận xét' : 'Mình đang lắng nghe bạn…';
 if (event.type === 'input_audio_buffer.speech_started') $('#voice-status').textContent = state.cough ? 'Đang ghi âm thanh…' : 'Đang nghe bạn nói…';
 if (event.type === 'input_audio_buffer.speech_stopped') { state.audioItems++; $('#voice-status').textContent = state.cough ? 'Đã nhận một đoạn âm thanh' : 'Mình đang suy nghĩ…'; }
 if (event.type === 'conversation.item.input_audio_transcription.completed') {
  const key = event.item_id || event.id; const text = event.transcript?.trim();
  if (text && !state.completedInput.has(key)) { state.completedInput.add(key); keepSave(saveTranscript('user', text, threadId).catch(error => toast('Chưa lưu được lời nói: ' + error.message, true))); }
 }
 if (event.type === 'response.output_text.delta') {
  const key = event.response_id || 'current'; const text = (state.voiceText.get(key) || '') + (event.delta || ''); state.voiceText.set(key, text); markdown(voiceTextNode(key), text); scrollChat();
 }
 if (event.type === 'response.done') {
  const key = event.response?.id || event.response_id || 'current';
  const text = state.voiceText.get(key) || (event.response?.output || []).flatMap(o => o.content || []).map(c => c.text || '').join('').trim();
  if (text && !state.completedText.has(key)) {
   state.completedText.add(key); state.voiceBubbles.get(key)?.closest('.message')?.remove(); state.voiceBubbles.delete(key);
   keepSave(saveTranscript('assistant', text, threadId).catch(error => toast('Chưa lưu được phản hồi AI: ' + error.message, true)));
  }
  if (state.voice) $('#voice-status').textContent = state.cough ? 'Đã nhận xét; kết thúc để lưu bản ghi' : 'Mình đang lắng nghe bạn…';
 }
 if (event.type === 'skytruong.tts.audio') {
  const binary = atob(event.delta); const bytes = Uint8Array.from(binary, c => c.charCodeAt(0)); const key = event.response_id;
  const chunks = state.aiAudio.get(key) || []; chunks.push(bytes); state.aiAudio.set(key, chunks);
  if (chunks.reduce((sum, c) => sum + c.byteLength, 0) >= 8 * 1024 * 1024) flushAiAudio(key, threadId);
 }
 if (event.type === 'skytruong.tts.audio_done') flushAiAudio(event.response_id, threadId);
 if (event.type === 'skytruong.client.closed' && !state.voiceStopping) { toast('Phiên voice đã đóng. Mình đang lưu lịch sử.'); void stopVoice(); }
}
async function startVoice(cough = false) {
 if(isReadOnly()){toast('Hãy bắt đầu cuộc trò chuyện của riêng bạn trước khi bật mic.');return;}
 if (state.voice || state.voiceBusy) return;
 if (!navigator.onLine) { toast('Cần kết nối Internet để trò chuyện bằng giọng nói.', true); return; }
 if (!$('#record-consent').checked) { toast('Bạn cần đồng ý ghi và lưu âm thanh trước khi bật mic.'); $('#record-consent').focus(); return; }
 if (!$('#voice-select').value) { toast('Chưa có ID giọng khả dụng. Cần hoàn tất cấu hình Voice trên máy chủ.', true); return; }
 if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { toast('Micro cần HTTPS hoặc localhost và trình duyệt có hỗ trợ.', true); return; }
 state.voiceBusy = true; state.cough = cough; state.audioItems = 0;
 $('#voice-start').disabled = true; $('#cough-start').disabled = true; $('#voice-status').textContent = 'Đang mở phiên trò chuyện…';
 try {
  const thread = await ensureThread(); const voice = $('#voice-select').value;
  state.voiceText.clear(); state.voiceBubbles.clear(); state.aiAudio.clear(); state.completedText.clear(); state.completedInput.clear();
  const client = new SkyTruongVoice({ createSession: async () => { const session = await post('/voice/session', { threadId: thread.id, voice, cough }); state.voiceMax = session.max_seconds || 300; return session; }, onEvent: event => voiceEvent(event, thread.id), onError: error => { toast(error.message, true); if (!state.voiceStopping) void stopVoice(); } });
  state.voice = client; await client.start({ input: 'audio', cough });
  if (state.voice !== client) return;
  startRecording(client, thread.id, cough); state.voiceStartedAt = Date.now();
  if (!cough && matchMedia('(max-width: 700px)').matches) setToolPane('chat');
  $('#voice-orb').classList.add('active'); $('#voice-start').hidden = true; $('#cough-start').hidden = true; $('#voice-active-controls').hidden = false; $('#voice-select').disabled = true; $('#record-consent').disabled = true; $('#new-conversation').disabled = true; $('#delete-conversation').disabled = true;
  $('#voice-mute').textContent = 'Tắt mic'; $('#cough-analyze').hidden = !cough; $('#mobile-voice-bar').hidden = false;
  state.timer = setInterval(() => { const elapsed = Math.floor((Date.now() - state.voiceStartedAt) / 1000); const time = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`; $('#chat-subtitle').textContent = `Đang kết nối · ${time} / ${Math.floor(state.voiceMax / 60)} phút`; $('#mobile-voice-label').textContent = 'Đang nói · ' + time; if (elapsed >= state.voiceMax - 1) void stopVoice(); }, 1000);
  if (cough) state.coughTimer = setTimeout(() => { if (state.voice && state.cough) $('#cough-analyze').click(); }, 20000);
 } catch (error) { toast(error.message, true); $('#voice-config-error').textContent = error.message; $('#voice-config-error').hidden = false; await stopVoice(); }
 finally { state.voiceBusy = false; $('#voice-start').disabled = false; $('#cough-start').disabled = false; }
}
async function stopVoice() {
 if (state.voiceStopping) return;
 state.voiceStopping = true; const client = state.voice; const threadId = state.thread?.id; state.voice = null;
 clearInterval(state.timer); clearTimeout(state.coughTimer);
 if (state.recorder?.state === 'recording') state.recorder.stop();
 state.recorder = null;
 client?.close();
 if (threadId) for (const key of [...state.aiAudio.keys()]) flushAiAudio(key, threadId);
 $('#voice-orb').classList.remove('active'); $('#voice-start').hidden = false; $('#cough-start').hidden = false; $('#voice-active-controls').hidden = true; $('#cough-analyze').hidden = true; $('#mobile-voice-bar').hidden = true;
 $('#voice-select').disabled = false; $('#record-consent').disabled = false; $('#new-conversation').disabled = false; $('#delete-conversation').disabled = !state.thread; $('#voice-status').textContent = 'Đang lưu bản ghi…'; $('#chat-subtitle').textContent = 'Người bạn chăm sóc mỗi ngày';
 await state.recordingPromise; state.recordingPromise = null;
 await Promise.allSettled([...state.pendingSaves]);
 $('#voice-status').textContent = 'Phiên đã kết thúc'; state.voiceStopping = false; state.cough = false;
 if (!$('#app-shell').hidden) await refreshState().catch(() => {});
}

$$('[data-auth]').forEach(button=>button.addEventListener('click',()=>authTab(button.dataset.auth)));
for(const mode of ['register','join','login']){
 $('#'+mode+'-form').addEventListener('submit',async event=>{
  event.preventDefault();const button=event.currentTarget.querySelector('button[type=submit]');button.disabled=true;$('#login-error').textContent='';
  const payload=mode==='register'?{name:$('#register-name').value,email:$('#register-email').value,password:$('#register-password').value,familyName:$('#register-family').value}:mode==='join'?{code:$('#join-code').value,name:$('#join-name').value}:{email:$('#login-email').value,password:$('#password').value};
  try{await post('/'+mode,payload);$('#password').value='';$('#register-password').value='';if(mode==='register')history.replaceState(null,'','#family');await bootstrapAuth();}catch(error){$('#login-error').textContent=error.message;}finally{button.disabled=false;}
 });
}
$('#logout').addEventListener('click',()=>void signOut());$('#family-logout').addEventListener('click',()=>void signOut());$('#pending-logout').addEventListener('click',()=>void signOut());
$('#pending-refresh').addEventListener('click',()=>void bootstrapAuth().catch(e=>toast(e.message,true)));
$('#family-shortcut').addEventListener('click',()=>void navigate('family').catch(e=>toast(e.message,true)));
$('#family-refresh').addEventListener('click',()=>void refreshFamily().catch(e=>toast(e.message,true)));
$('#history-member').addEventListener('change',event=>{state.historyMember=event.target.value;renderHistory();});
$('#copy-family-code').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(state.familyData.family.inviteCode);toast('Đã sao chép mã gia đình.');}catch{toast('Mã gia đình: '+state.familyData.family.inviteCode);}});
$('#rotate-family-code').addEventListener('click',async()=>{if(!confirm('Đổi mã mời? Mã cũ sẽ không nhận thêm thành viên mới.'))return;try{await post('/family/code',{});await refreshFamily();toast('Đã tạo mã mời mới.');}catch(e){toast(e.message,true);}});
$('#rename-family-form').addEventListener('submit',async event=>{event.preventDefault();try{await api('/family',{method:'PATCH',body:JSON.stringify({name:$('#family-name-input').value})});await refreshFamily();toast('Đã đổi tên gia đình.');}catch(e){toast(e.message,true);}});
$('#thread-shared').addEventListener('change',async event=>{if(!state.thread)return;try{const shared=event.target.checked;await api('/threads/'+state.thread.id,{method:'PATCH',body:JSON.stringify({shared})});state.thread.shared=shared?1:0;await refreshState();toast(shared?'Đã chia sẻ với người quản lý gia đình.':'Đã chuyển thành riêng tư.');}catch(e){event.target.checked=!event.target.checked;toast(e.message,true);}});
$$('[data-page], [data-open]').forEach(button => button.addEventListener('click', () => void navigate(button.dataset.page || button.dataset.open).catch(error => toast(error.message, true))));
window.addEventListener('hashchange', () => { if (!$('#app-shell').hidden) void navigate(location.hash.slice(1), { updateHash: false }); });
$('#new-conversation').addEventListener('click', async () => { if (state.voice || state.voiceBusy) await stopVoice(); ++loadVersion; resetThread(); });
$('#delete-conversation').addEventListener('click', async () => { if (!state.thread || state.voice || state.sending) return; if (!confirm('Xóa cuộc trò chuyện cùng ảnh và bản ghi âm? Thao tác này không thể hoàn tác.')) return; try { await api('/threads/' + state.thread.id, { method: 'DELETE' }); resetThread(); await refreshState(); toast('Đã xóa cuộc trò chuyện.'); } catch (error) { toast(error.message, true); } });
$('#chat-form').addEventListener('submit', sendChat);
$('#chat-input').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && matchMedia('(min-width: 701px)').matches) { event.preventDefault(); $('#chat-form').requestSubmit(); } });
$('#chat-input').addEventListener('input', event => { event.target.rows = Math.min(4, Math.max(1, event.target.value.split('\n').length)); });
$('#image-input').addEventListener('change', async event => { try { const files = [...event.target.files]; if (state.attachments.length + files.length > 4) throw new Error('Mỗi lượt gửi tối đa 4 ảnh.'); $('#send-button').disabled = true; for (const file of files) state.attachments.push(await prepareImage(file)); renderAttachments(); } catch (error) { toast(error.message, true); renderAttachments(); } finally { event.target.value = ''; $('#send-button').disabled = state.sending; } });
$$('[data-prompt]').forEach(button => button.addEventListener('click', () => { $('#chat-input').value = button.dataset.prompt; $('#chat-input').focus(); }));
$$('[data-filter]').forEach(button => button.addEventListener('click', () => { state.filter = button.dataset.filter; $$('[data-filter]').forEach(b => b.classList.toggle('active', b === button)); renderHistory(); }));
$('#save-portion').addEventListener('click', async () => { if (!state.meal) return; try { const portion = $('#meal-portion').value === '' ? null : Number($('#meal-portion').value); await api('/meals/' + state.meal.id, { method: 'PATCH', body: JSON.stringify({ portion }) }); state.meal.portion = portion; await refreshState(); toast('Đã cập nhật mức ăn bạn xác nhận.'); } catch (error) { toast(error.message, true); } });
$('#voice-start').addEventListener('click', () => void startVoice(false));
$('#cough-start').addEventListener('click', () => void startVoice(true));
$('#voice-stop').addEventListener('click', () => void stopVoice());
$('#mobile-voice-stop').addEventListener('click', () => void stopVoice());
$('#mobile-voice-chat').addEventListener('click', () => { setToolPane('chat'); $('.chat-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
$$('[data-tool-pane]').forEach(button => button.addEventListener('click', () => setToolPane(button.dataset.toolPane)));
$('#voice-mute').addEventListener('click', () => { if (!state.voice) return; state.voice.mute(!state.voice.muted); $('#voice-mute').textContent = state.voice.muted ? 'Bật mic' : 'Tắt mic'; });
$('#voice-interrupt').addEventListener('click', () => state.voice?.interrupt());
$('#voice-resume').addEventListener('click', () => state.voice?.resume().catch(error => toast(error.message, true)));
$('#cough-analyze').addEventListener('click', async () => {
 clearTimeout(state.coughTimer); if (!state.voice) return;
 if (!state.audioItems) { toast('Bộ nhận âm chưa ghi nhận được một lượt âm thanh. Bản ghi vẫn được lưu; mình chưa thể nhận xét tiếng ho này.', true); await stopVoice(); return; }
 state.voice.respond(); $('#cough-analyze').hidden = true; $('#voice-status').textContent = 'AI đang thử nhận xét đoạn âm thanh…';
});
$('#font-size').addEventListener('click', () => { const large = document.documentElement.classList.toggle('large-text'); localStorage.setItem('an-nhien-large-text', String(large)); });
if (localStorage.getItem('an-nhien-large-text') === 'true') document.documentElement.classList.add('large-text');
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#native-install').hidden = false; });
window.addEventListener('appinstalled', () => { installPrompt = null; $('#native-install').hidden = true; if ($('#install-dialog').open) $('#install-dialog').close(); toast('An Nhiên đã được cài lên thiết bị.'); });
$$('.install-trigger').forEach(button => button.addEventListener('click', () => $('#install-dialog').showModal()));
$('#close-install').addEventListener('click', () => $('#install-dialog').close());
$('#native-install').addEventListener('click', async () => { if (!installPrompt) return; await installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('#native-install').hidden = true; });
function updateOnline() { $('#offline-banner').hidden = navigator.onLine; }
window.addEventListener('online', updateOnline); window.addEventListener('offline', updateOnline); updateOnline();
window.addEventListener('beforeunload', event => { if (state.voice || state.sending || state.pendingSaves.size) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('pagehide', () => { if (state.recorder?.state === 'recording') state.recorder.stop(); state.voice?.close(); });
$('#today-label').textContent = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Bangkok', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
$('#greeting').textContent = `${hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'}, hôm nay mình thế nào?`;
$('#meal-date').value = localDate();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
try { await bootstrapAuth(); } catch (error) { showLogin(); toast(navigator.onLine ? error.message : 'Bạn đang ngoại tuyến. Kết nối lại để vào gia đình.', true); }
