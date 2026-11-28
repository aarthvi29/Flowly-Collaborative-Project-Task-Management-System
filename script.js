async function apiRequest(path, options = {}){
  if(window.location.protocol === 'file:'){
    throw new Error('Open Flowly through its Flask server, not directly as an HTML file. Run "python app.py" and visit http://127.0.0.1:5000 in Chrome.');
  }
  const headers = new Headers(options.headers || {});
  if(options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers,
      credentials: 'same-origin'
    });
  } catch(error) {
    throw new Error('Could not reach the Flowly server. Start it with "python app.py" and open http://127.0.0.1:5000 in Chrome.');
  }
  const responseText = await response.text();
  if(response.status === 405){
    throw new Error('This page is being served without the Flowly API. Stop Live Server or any static file server, run "python app.py", and open http://127.0.0.1:5000 in Chrome.');
  }
  let data = {};
  if(responseText.trim()){
    try {
      data = JSON.parse(responseText);
    } catch(error) {
      const message = response.status >= 500
        ? 'The Flowly server encountered an error. Check the terminal running app.py for details.'
        : 'The Flowly server returned an unexpected response. Make sure you opened the site at http://127.0.0.1:5000.';
      throw new Error(message);
    }
  } else if(response.ok){
    throw new Error('The Flowly server returned an empty response. Restart it with "python app.py" and reload this page.');
  }
  if(!response.ok) throw new Error(data.error || 'The request failed with status ' + response.status + '.');
  return data;
}

function updateSignedInUser(user){
  const displayName = user.display_name || user.name;
  document.querySelector('.sidebar-footer .avatar').textContent = displayName.charAt(0).toUpperCase();
  document.querySelector('.sidebar-footer div[style*="min-width"]').firstElementChild.textContent = displayName;
  document.querySelector('.sidebar-footer div[style*="min-width"]').lastElementChild.textContent = user.email;
  const accountName = document.querySelector('.topbar-right > div[style*="cursor"] span');
  if(accountName) accountName.textContent = displayName + ' ▾';
  const dashboardTitle = document.querySelector('#page-dashboard .page-title');
  if(dashboardTitle) dashboardTitle.textContent = getIndiaTimeGreeting() + ', ' + displayName + ' 👋';
  const greeting = document.getElementById('assistant-greeting-message');
  if(greeting) greeting.textContent = getIndiaTimeGreeting() + ', ' + displayName + '! Ready to move your projects forward?';
}

async function loadAppData(){
  const [statsResponse, projectsResponse, tasksResponse] = await Promise.all([
    apiRequest('/api/dashboard/stats'),
    apiRequest('/api/projects'),
    apiRequest('/api/tasks?project_id=1')
  ]);
  const stats = document.querySelectorAll('#page-dashboard .stat-card .stat-num');
  stats[0].textContent = statsResponse.total_projects;
  stats[1].textContent = statsResponse.total_tasks;
  stats[2].textContent = statsResponse.completion_rate;
  stats[3].textContent = statsResponse.overdue_tasks;
  renderProjects(projectsResponse.projects);
  renderTasks(tasksResponse.tasks);
}

function renderProjects(projects){
  const grid = document.querySelector('.project-grid');
  if(!grid) return;
  grid.replaceChildren();
  projects.forEach(project => {
    const status = ['active', 'completed', 'onhold'].includes(project.status) ? project.status : 'active';
    const statusLabel = status === 'onhold' ? 'On Hold' : status.charAt(0).toUpperCase() + status.slice(1);
    const card = document.createElement('div');
    card.className = 'project-card';
    card.dataset.status = status;
    card.addEventListener('click', () => setActive('board'));

    const head = document.createElement('div');
    head.className = 'project-card-head';
    const details = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'project-name';
    name.textContent = project.name;
    const tagline = document.createElement('div');
    tagline.className = 'project-tagline';
    tagline.textContent = project.tagline || '';
    details.append(name, tagline);
    const badge = document.createElement('span');
    badge.className = 'project-status ' + status;
    badge.textContent = statusLabel;
    const actions = document.createElement('div');
    actions.className = 'project-card-actions';
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'project-delete-button';
    deleteButton.textContent = 'Delete';
    deleteButton.setAttribute('aria-label', 'Delete ' + project.name);
    deleteButton.addEventListener('click', event => {
      event.stopPropagation();
      deleteProject(project.project_id, project.name);
    });
    actions.append(badge, deleteButton);
    head.append(details, actions);

    const progressMeta = document.createElement('div');
    progressMeta.className = 'project-progress-meta';
    const progressText = document.createElement('span');
    progressText.textContent = 'Progress';
    const progressValue = document.createElement('strong');
    const progress = Math.max(0, Math.min(100, Number(project.progress_pct) || 0));
    progressValue.textContent = progress + '%';
    progressMeta.append(progressText, progressValue);
    const progressBar = document.createElement('div');
    progressBar.className = 'progress-bar';
    const progressFill = document.createElement('div');
    progressFill.className = 'progress-fill';
    progressFill.style.width = progress + '%';
    progressBar.appendChild(progressFill);

    const meta = document.createElement('div');
    meta.className = 'project-meta-row';
    const team = document.createElement('div');
    team.className = 'project-team';
    const avatar = document.createElement('span');
    avatar.className = 'member-dot';
    avatar.textContent = 'A';
    team.appendChild(avatar);
    const date = document.createElement('div');
    date.className = 'project-date';
    date.textContent = project.due_date ? 'Due ' + new Date(project.due_date + 'T00:00:00').toLocaleDateString('en-IN', {month:'short', day:'numeric'}) : 'No due date';
    meta.append(team, date);
    const footer = document.createElement('div');
    footer.className = 'project-footer';
    const taskCount = document.createElement('span');
    taskCount.textContent = 'Progress updated from tasks';
    const budget = document.createElement('span');
    budget.textContent = project.budget || '';
    footer.append(taskCount, budget);
    card.append(head, progressMeta, progressBar, meta, footer);
    grid.appendChild(card);
  });
  setProjectFilter(document.querySelector('#page-projects .project-tabs .tab.active')?.dataset.filter || 'all');
}

async function deleteProject(projectId, projectName){
  if(!confirm('Delete "' + projectName + '"? Its tasks and comments will also be deleted. This cannot be undone.')) return;
  try {
    await apiRequest('/api/projects/' + encodeURIComponent(projectId), {method:'DELETE'});
    const [projectsResponse] = await Promise.all([
      apiRequest('/api/projects'),
      refreshDashboardStats()
    ]);
    renderProjects(projectsResponse.projects);
  } catch(error) {
    alert(error.message);
  }
}

function renderTasks(tasks){
  const columns = [...document.querySelectorAll('#tab-kanban .kanban-col')];
  const statuses = ['backlog', 'todo', 'progress', 'done'];
  columns.forEach((column, index) => {
    column.dataset.status = statuses[index];
    column.querySelectorAll('.kanban-card').forEach(card => card.remove());
  });
  tasks.forEach(taskData => {
    const status = statuses.includes(taskData.status) ? taskData.status : 'todo';
    const column = columns[statuses.indexOf(status)];
    const card = document.createElement('div');
    card.className = 'kanban-card';
    card.dataset.taskId = taskData.task_id;
    if(status === 'done') card.classList.add('is-complete');
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = taskData.title;
    const priority = ['low', 'medium', 'high'].includes(taskData.priority) ? taskData.priority : 'medium';
    const tag = document.createElement('span');
    tag.className = 'tag tag-' + priority;
    tag.textContent = priority.charAt(0).toUpperCase() + priority.slice(1);
    const footer = document.createElement('div');
    footer.className = 'foot';
    const assignee = document.createElement('span');
    assignee.style.cssText = 'font-size:11.5px;color:var(--ink-400);';
    assignee.textContent = '👤 ' + (taskData.assignee_name || 'Unassigned');
    footer.appendChild(assignee);
    card.append(title, tag, footer);
    column.appendChild(card);
    wireTaskCard(card);
  });
  recountKanbanColumns();
}

function goto(view){
  document.getElementById('view-landing').classList.add('hidden');
  document.getElementById('view-login').classList.add('hidden');
  document.getElementById('view-app').classList.add('hidden');
  document.getElementById('view-'+view).classList.remove('hidden');
}
function setActive(page){
  goto('app');
  document.querySelectorAll('.nav-item[data-page]').forEach(el=>el.classList.remove('active'));
  const navEl = document.querySelector('.nav-item[data-page="'+page+'"]');
  if(navEl) navEl.classList.add('active');
  document.querySelectorAll('.page').forEach(el=>el.classList.add('hidden'));
  const pageEl = document.getElementById('page-'+page);
  if(pageEl) pageEl.classList.remove('hidden');
  else document.getElementById('page-board').classList.remove('hidden'); // fallback for task page nav highlight
}
function updateSendButton(){
  const input = document.getElementById('chat-message-input');
  const button = document.getElementById('chat-send-button');
  if(input && button) button.disabled = input.value.trim().length === 0;
}
function filterGlobalSearch(query){
  const normalizedQuery = query.trim().toLowerCase();
  const items = document.querySelectorAll(
    '.project-card, .kanban-card, .cal-event, .chat-bubble-user, .chat-bubble-bot, .team-card, .team-row, .member-card'
  );
  items.forEach(item => {
    if(!normalizedQuery){
      item.style.display = '';
      return;
    }
    item.style.display = item.textContent.toLowerCase().includes(normalizedQuery) ? '' : 'none';
  });
}
function initializeGlobalSearch(){
  const searchInput = document.getElementById('global-search');
  if(!searchInput) return;
  searchInput.addEventListener('input', () => filterGlobalSearch(searchInput.value));
  searchInput.addEventListener('keydown', event => {
    if(event.key === 'Escape'){
      searchInput.value = '';
      filterGlobalSearch('');
      searchInput.blur();
    }
  });
}
const chatUsers = {};
let activeChatUser = '';
let chatThreads = {};
async function loadChatThreads(){
  try {
    const teamResponse = await apiRequest('/api/team');
    const members = (teamResponse.team || []).filter(member => member.display_name);
    members.forEach(member => {
      const key = member.display_name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      chatUsers[key] = member.display_name;
    });
    if(!activeChatUser) activeChatUser = Object.keys(chatUsers)[0] || '';
    await Promise.all(Object.entries(chatUsers).map(async ([key, name]) => {
      const response = await apiRequest('/api/messages/' + encodeURIComponent(name));
      chatThreads[key] = (response.messages || []).map(message => ({
        sender: message.sender,
        text: message.text
      }));
    }));
  } catch(error) {
    console.error('Unable to load chat conversations.', error);
  }
  return chatThreads;
}
function renderChat(){
  const messages = document.getElementById('chat-messages');
  if(!messages) return;
  messages.replaceChildren();
  messages.setAttribute('aria-label', 'Conversation with ' + chatUsers[activeChatUser]);
  document.getElementById('chat-conversation-header').textContent = chatUsers[activeChatUser];
  document.querySelectorAll('[data-chat-user]').forEach(button => {
    button.classList.toggle('active', button.dataset.chatUser === activeChatUser);
    button.setAttribute('aria-pressed', String(button.dataset.chatUser === activeChatUser));
  });
  (chatThreads[activeChatUser] || []).forEach(message => {
    const bubble = document.createElement('div');
    bubble.className = message.sender === 'me' ? 'chat-bubble-user' : 'chat-bubble-bot';
    bubble.textContent = message.text;
    messages.appendChild(bubble);
  });
  messages.scrollTop = messages.scrollHeight;
}
function selectChat(user){
  if(!Object.prototype.hasOwnProperty.call(chatUsers, user)) return;
  activeChatUser = user;
  renderChat();
}
function handleChatComposerKeydown(event){
  if(event.key === 'Enter' && !event.shiftKey && !event.isComposing){
    event.preventDefault();
    if(!document.getElementById('chat-send-button').disabled){
      event.currentTarget.form.requestSubmit();
    }
  }
}
async function sendMessage(event){
  event.preventDefault();
  const input = document.getElementById('chat-message-input');
  const message = input.value.trim();
  if(!message) return;

  try {
    await apiRequest('/api/messages', {
      method:'POST',
      body:JSON.stringify({recipient:chatUsers[activeChatUser], text:message})
    });
    await loadChatThreads();
    renderChat();
    input.value = '';
    updateSendButton();
    input.focus();
  } catch(error) {
    alert(error.message);
  }
}
function updateAiSendButton(){
  const input = document.getElementById('ai-message-input');
  const button = document.getElementById('ai-send-button');
  if(input && button) button.disabled = input.value.trim().length === 0 || button.dataset.sending === 'true';
}
function handleAiComposerKeydown(event){
  if(event.key === 'Enter' && !event.shiftKey && !event.isComposing){
    event.preventDefault();
    if(!document.getElementById('ai-send-button').disabled) event.currentTarget.form.requestSubmit();
  }
}
const initialAiConversation = [
  {sender:'assistant', text:'Hi! Ask me about your projects, tasks, priorities, or blockers.'}
];
let aiConversation = initialAiConversation.map(message => ({...message}));
function loadAiConversation(){
  return initialAiConversation.map(message => ({...message}));
}
function renderAiConversation(){
  const log = document.getElementById('ai-chat-log');
  if(!log) return;
  log.replaceChildren();
  aiConversation.forEach(message => {
    const bubble = document.createElement('div');
    bubble.className = (message.sender === 'user' ? 'chat-bubble-user' : 'chat-bubble-bot') + ' chat-message-enter';
    bubble.textContent = message.text;
    log.appendChild(bubble);
  });
  log.scrollTop = log.scrollHeight;
}
async function sendAiMessage(event){
  event.preventDefault();
  const input = document.getElementById('ai-message-input');
  const button = document.getElementById('ai-send-button');
  const log = document.getElementById('ai-chat-log');
  const prompt = input.value.trim();
  if(!prompt) return;

  input.value = '';
  button.dataset.sending = 'true';
  button.textContent = 'Thinking…';
  updateAiSendButton();
  aiConversation.push({sender:'user', text:prompt});
  renderAiConversation();

  const thinking = document.createElement('div');
  thinking.className = 'chat-bubble-bot ai-thinking';
  thinking.textContent = 'Thinking…';
  log.appendChild(thinking);
  log.scrollTop = log.scrollHeight;

  try {
    const result = await apiRequest('/api/assistant/chat', {
      method:'POST',
      body:JSON.stringify({message:prompt})
    });
    aiConversation.push({sender:'assistant', text:result.response});
    renderAiConversation();
  } catch(error) {
    aiConversation.push({sender:'assistant', text:'I could not answer that right now: ' + error.message});
    renderAiConversation();
  } finally {
    button.dataset.sending = 'false';
    button.textContent = 'Send';
    updateAiSendButton();
    input.focus();
  }
}
function askAiPrompt(prompt){
  if(document.getElementById('ai-send-button').dataset.sending === 'true') return;
  const input = document.getElementById('ai-message-input');
  input.value = prompt;
  updateAiSendButton();
  input.form.requestSubmit();
}
function setSettingsView(tab){
  document.querySelectorAll('#page-settings .settings-nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.setting === tab);
  });
  document.querySelectorAll('#page-settings .settings-panel').forEach(el => {
    el.classList.toggle('hidden', el.id !== 'settings-' + tab);
  });
}
function setTab(tab){
  document.querySelectorAll('#page-board .tab').forEach(el=>el.classList.remove('active'));
  const activeTab = document.querySelector('#page-board .tab[data-tab="'+tab+'"]');
  if(activeTab) activeTab.classList.add('active');

  document.querySelectorAll('#page-board [id^="tab-"]').forEach(panel => {
    panel.classList.add('hidden');
  });

  const target = document.getElementById('tab-'+tab);
  if(target) target.classList.remove('hidden');
}
function setProjectFilter(filter){
  document.querySelectorAll('#page-projects .tab[data-filter]').forEach(el => {
    el.classList.toggle('active', el.dataset.filter === filter);
  });

  document.querySelectorAll('#page-projects .project-card').forEach(card => {
    const show = filter === 'all' || card.dataset.status === filter;
    card.style.display = show ? '' : 'none';
  });
}
let calendarEvents = [];
let calendarDate = new Date();
let calendarView = 'month';

function formatCalendarDate(date){
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}
async function readCalendarEvents(){
  try {
    const response = await apiRequest('/api/calendar');
    return (response.events || []).map(event => ({
      id: 'calendar-' + event.event_id,
      eventId: event.event_id,
      title: event.title,
      date: event.date,
      time: event.time || '',
      type: event.type,
      project: event.project || '',
      description: event.description || ''
    }));
  } catch(error) {
    console.error('Unable to load calendar events.', error);
    return [];
  }
}
function setCalendarView(view){
  if(view !== 'month' && view !== 'week') return;
  calendarView = view;
  document.querySelectorAll('[data-calendar-view]').forEach(button => {
    button.classList.toggle('active', button.dataset.calendarView === view);
  });
  renderCalendar();
}
function shiftCalendar(direction){
  if(calendarView === 'month'){
    calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + direction, 1);
  } else {
    calendarDate.setDate(calendarDate.getDate() + direction * 7);
  }
  renderCalendar();
}
function goToCalendarToday(){
  calendarDate = new Date();
  renderCalendar();
}
function renderCalendar(){
  const grid = document.getElementById('calendar-grid');
  const period = document.getElementById('calendar-period');
  if(!grid || !period) return;

  grid.replaceChildren();
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dateFormatter = new Intl.DateTimeFormat(undefined, {month:'long', year:'numeric'});
  let visibleDates = [];

  if(calendarView === 'month'){
    const monthStart = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - monthStart.getDay());
    visibleDates = Array.from({length:42}, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      return date;
    });
    period.textContent = dateFormatter.format(calendarDate);
  } else {
    const weekStart = new Date(calendarDate);
    weekStart.setDate(calendarDate.getDate() - calendarDate.getDay());
    visibleDates = Array.from({length:7}, (_, index) => {
      const date = new Date(weekStart);
      date.setDate(weekStart.getDate() + index);
      return date;
    });
    const weekEnd = visibleDates[6];
    const monthFormatter = new Intl.DateTimeFormat(undefined, {month:'short'});
    const startLabel = monthFormatter.format(weekStart);
    const endLabel = monthFormatter.format(weekEnd);
    period.textContent = startLabel === endLabel
      ? startLabel + ' ' + weekStart.getDate() + '–' + weekEnd.getDate() + ', ' + weekEnd.getFullYear()
      : startLabel + ' ' + weekStart.getDate() + ' – ' + endLabel + ' ' + weekEnd.getDate() + ', ' + weekEnd.getFullYear();
  }

  weekdays.forEach(day => {
    const heading = document.createElement('div');
    heading.className = 'cal-dow';
    heading.textContent = day;
    grid.appendChild(heading);
  });

  visibleDates.forEach(date => {
    const dateKey = formatCalendarDate(date);
    const cell = document.createElement('div');
    cell.className = 'cal-cell';
    cell.dataset.date = dateKey;
    if(calendarView === 'month' && date.getMonth() !== calendarDate.getMonth()) cell.classList.add('outside-month');
    if(dateKey === formatCalendarDate(new Date())) cell.classList.add('today');
    cell.addEventListener('dragover', event => {
      event.preventDefault();
      cell.classList.add('drag-over');
    });
    cell.addEventListener('dragleave', () => cell.classList.remove('drag-over'));
    cell.addEventListener('drop', async event => {
      event.preventDefault();
      cell.classList.remove('drag-over');
      const eventId = event.dataTransfer.getData('text/calendar-event');
      const calendarEvent = calendarEvents.find(item => item.id === eventId);
      if(calendarEvent && calendarEvent.date !== dateKey){
        try {
          await apiRequest('/api/calendar/' + encodeURIComponent(calendarEvent.eventId), {
            method:'PATCH',
            body:JSON.stringify({date:dateKey})
          });
          calendarEvent.date = dateKey;
          renderCalendar();
        } catch(error) {
          alert(error.message);
        }
      }
    });

    const dateLabel = document.createElement('div');
    dateLabel.className = 'calendar-date-label';
    dateLabel.textContent = String(date.getDate());
    cell.appendChild(dateLabel);

    calendarEvents.filter(item => item.date === dateKey).forEach(calendarEvent => {
      const eventButton = document.createElement('button');
      eventButton.type = 'button';
      eventButton.className = 'cal-event event-' + calendarEvent.type;
      eventButton.draggable = true;
      eventButton.textContent = (calendarEvent.time ? calendarEvent.time + ' · ' : '') + calendarEvent.title;
      eventButton.setAttribute('aria-label', calendarEvent.title + ', ' + dateKey + '. Drag to reschedule or select for details.');
      eventButton.addEventListener('click', () => openCalendarEventDetails(calendarEvent.id));
      eventButton.addEventListener('dragstart', event => {
        event.dataTransfer.setData('text/calendar-event', calendarEvent.id);
        event.dataTransfer.effectAllowed = 'move';
      });
      cell.appendChild(eventButton);
    });
    grid.appendChild(cell);
  });

  document.querySelector('#page-calendar .calendar-card').classList.toggle('week-view', calendarView === 'week');
  updateCalendarSummary();
}
function updateCalendarSummary(){
  const counts = {
    meeting: calendarEvents.filter(item => item.type === 'meeting').length,
    task: calendarEvents.filter(item => item.type === 'task').length,
    milestone: calendarEvents.filter(item => item.type === 'milestone').length
  };
  const values = document.querySelectorAll('#page-calendar .calendar-summary-card strong');
  if(values.length === 3){
    values[0].textContent = String(counts.meeting).padStart(2, '0');
    values[1].textContent = String(counts.task).padStart(2, '0');
    values[2].textContent = String(counts.milestone).padStart(2, '0');
  }
}
function openCalendarEventDetails(eventId){
  const calendarEvent = calendarEvents.find(item => item.id === eventId);
  if(!calendarEvent) return;
  const form = document.getElementById('calendar-event-form');
  const details = document.getElementById('calendar-event-details');
  const title = document.getElementById('calendar-modal-title');
  form.classList.add('hidden');
  details.replaceChildren();
  title.textContent = calendarEvent.title;

  const date = new Date(calendarEvent.date + 'T00:00:00');
  const dateLine = document.createElement('p');
  dateLine.className = 'calendar-detail-line';
  dateLine.textContent = new Intl.DateTimeFormat(undefined, {weekday:'long', month:'long', day:'numeric', year:'numeric'}).format(date) + (calendarEvent.time ? ' · ' + calendarEvent.time : '');
  details.appendChild(dateLine);

  const typeLine = document.createElement('p');
  typeLine.className = 'calendar-detail-line';
  typeLine.textContent = calendarEvent.type.charAt(0).toUpperCase() + calendarEvent.type.slice(1);
  details.appendChild(typeLine);
  if(calendarEvent.project){
    const projectLine = document.createElement('p');
    projectLine.className = 'calendar-detail-line';
    projectLine.textContent = 'Project: ' + calendarEvent.project;
    details.appendChild(projectLine);
  }
  if(calendarEvent.description){
    const description = document.createElement('p');
    description.className = 'calendar-detail-description';
    description.textContent = calendarEvent.description;
    details.appendChild(description);
  }
  const actions = document.createElement('div');
  actions.className = 'calendar-detail-actions';
  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'btn-secondary calendar-delete-button';
  deleteButton.textContent = 'Delete event';
  deleteButton.addEventListener('click', () => deleteCalendarEvent(calendarEvent.id));
  actions.appendChild(deleteButton);
  details.appendChild(actions);
  document.getElementById('calendar-event-modal').classList.remove('hidden');
}
async function deleteCalendarEvent(eventId){
  const calendarEvent = calendarEvents.find(item => item.id === eventId);
  if(!calendarEvent || !confirm('Delete "' + calendarEvent.title + '"? This cannot be undone.')) return;
  try {
    await apiRequest('/api/calendar/' + encodeURIComponent(calendarEvent.eventId), {method:'DELETE'});
    calendarEvents = calendarEvents.filter(item => item.id !== eventId);
    closeCalendarEventModal();
    renderCalendar();
  } catch(error) {
    alert(error.message);
  }
}
function openCalendarEventForm(){
  const form = document.getElementById('calendar-event-form');
  form.reset();
  document.getElementById('calendar-modal-title').textContent = 'Add calendar event';
  document.getElementById('calendar-event-details').replaceChildren();
  document.getElementById('calendar-event-date').value = formatCalendarDate(calendarDate);
  form.classList.remove('hidden');
  document.getElementById('calendar-event-modal').classList.remove('hidden');
  document.getElementById('calendar-event-name').focus();
}
async function saveCalendarEvent(event){
  event.preventDefault();
  const title = document.getElementById('calendar-event-name').value.trim();
  if(!title) return;
  try {
    await apiRequest('/api/calendar', {
      method:'POST',
      body:JSON.stringify({
        title,
        date:document.getElementById('calendar-event-date').value,
        time:document.getElementById('calendar-event-time').value,
        type:document.getElementById('calendar-event-type').value,
        project:document.getElementById('calendar-event-project').value.trim(),
        description:document.getElementById('calendar-event-description').value.trim()
      })
    });
    calendarEvents = await readCalendarEvents();
    closeCalendarEventModal();
    renderCalendar();
  } catch(error) {
    alert(error.message);
  }
}
function closeCalendarEventModal(){
  document.getElementById('calendar-event-modal').classList.add('hidden');
}
function handleCalendarModalBackdrop(event){
  if(event.target.id === 'calendar-event-modal') closeCalendarEventModal();
}
const appearanceThemeKey = 'flowly-theme-mode';
const appearanceDensityKey = 'flowly-density-mode';
let themePreference = 'dark';
let systemThemeQuery;
function persistAppearance(key, value){
  const preferences = key === appearanceThemeKey
    ? {theme_mode:value}
    : {density_mode:value};
  apiRequest('/api/preferences', {
    method:'PUT',
    body:JSON.stringify(preferences)
  }).catch(error => console.error('Unable to save appearance preferences.', error));
}
function applyTheme(mode, persist){
  if(!['dark', 'light', 'system'].includes(mode)) return;
  themePreference = mode;
  const useDark = mode === 'dark' || (mode === 'system' && systemThemeQuery && systemThemeQuery.matches);
  document.body.dataset.theme = useDark ? 'dark' : 'light';
  document.querySelectorAll('#settings-appearance [data-theme-mode]').forEach(button => {
    button.classList.toggle('active', button.dataset.themeMode === mode);
  });
  if(persist) persistAppearance(appearanceThemeKey, mode);
}
function applyDensity(mode, persist){
  if(mode !== 'comfortable' && mode !== 'compact') return;
  document.body.dataset.density = mode;
  document.querySelectorAll('#settings-appearance [data-density-mode]').forEach(button => {
    button.classList.toggle('active', button.dataset.densityMode === mode);
  });
  if(persist) persistAppearance(appearanceDensityKey, mode);
}
async function initializeAppearance(){
  systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  let savedTheme = 'dark';
  let savedDensity = 'compact';
  try {
    const preferences = await apiRequest('/api/preferences');
    savedTheme = preferences.theme_mode || 'dark';
    savedDensity = preferences.density_mode || 'compact';
  } catch(error) {
    console.error('Unable to load appearance preferences.', error);
  }
  applyTheme(savedTheme, false);
  applyDensity(savedDensity, false);
  systemThemeQuery.addEventListener('change', () => {
    if(themePreference === 'system') applyTheme('system', false);
  });
}
function appIsVisible(){
  return !document.getElementById('view-app').classList.contains('hidden');
}
function toggleShortcutHelp(force){
  const overlay = document.getElementById('shortcut-help');
  const show = typeof force === 'boolean' ? force : overlay.classList.contains('hidden');
  overlay.classList.toggle('hidden', !show);
}
function handleShortcutBackdrop(event){
  if(event.target.id === 'shortcut-help') toggleShortcutHelp(false);
}
function getIndiaTimeGreeting(){
  const indiaHour = Number(new Intl.DateTimeFormat('en-IN', {
    timeZone:'Asia/Kolkata',
    hour:'2-digit',
    hourCycle:'h23'
  }).format(new Date()));
  if(indiaHour >= 5 && indiaHour < 12) return 'Good morning';
  if(indiaHour >= 12 && indiaHour < 17) return 'Good afternoon';
  if(indiaHour >= 17 && indiaHour < 21) return 'Good evening';
  return 'Good night';
}
function showAssistantGreeting(){
  const accountName = document.querySelector('.topbar-right > div[style*="cursor"] span');
  const displayName = accountName ? accountName.textContent.replace(/ ▾$/, '') : '';
  document.getElementById('assistant-greeting-message').textContent =
    getIndiaTimeGreeting() + (displayName ? ', ' + displayName : '') + '! Ready to move your projects forward?';
  document.getElementById('assistant-greeting').classList.remove('hidden');
  document.querySelector('.assistant-launcher-button').setAttribute('aria-expanded', 'true');
}
function dismissAssistantGreeting(){
  document.getElementById('assistant-greeting').classList.add('hidden');
  document.querySelector('.assistant-launcher-button').setAttribute('aria-expanded', 'false');
}
function toggleAssistantGreeting(){
  const greeting = document.getElementById('assistant-greeting');
  if(greeting.classList.contains('hidden')) showAssistantGreeting();
  else dismissAssistantGreeting();
}
function openAssistantFromGreeting(){
  dismissAssistantGreeting();
  setActive('ai');
}
function openTaskModal(){
  setActive('board');
  document.getElementById('task-modal').classList.remove('hidden');
  document.getElementById('new-task-title').focus();
}
function closeTaskModal(){
  document.getElementById('task-modal').classList.add('hidden');
}
function handleTaskModalBackdrop(event){
  if(event.target.id === 'task-modal') closeTaskModal();
}
async function createTask(event){
  event.preventDefault();
  const title = document.getElementById('new-task-title').value.trim();
  if(!title) return;
  const assignee = document.getElementById('new-task-assignee').value;
  const priority = document.getElementById('new-task-priority').value;
  try {
    const response = await apiRequest('/api/tasks', {
      method:'POST',
      body:JSON.stringify({title, assignee, priority, project_id:1})
    });
    const taskData = response.task;
    const task = document.createElement('div');
    task.className = 'kanban-card task-pop';
    task.dataset.taskId = taskData.task_id;
    const taskTitle = document.createElement('div');
    taskTitle.className = 'title';
    taskTitle.textContent = taskData.title;
    const priorityTag = document.createElement('span');
    priorityTag.className = 'tag tag-' + taskData.priority;
    priorityTag.textContent = taskData.priority.charAt(0).toUpperCase() + taskData.priority.slice(1);
    const taskFooter = document.createElement('div');
    taskFooter.className = 'foot';
    const assigneeLabel = document.createElement('span');
    assigneeLabel.style.cssText = 'font-size:11.5px;color:var(--ink-400);';
    assigneeLabel.textContent = '👤 ' + (taskData.assignee_name || assignee);
    taskFooter.appendChild(assigneeLabel);
    task.append(taskTitle, priorityTag, taskFooter);
    const todoColumn = document.querySelector('#tab-kanban .kanban-col[data-status="todo"]');
    todoColumn.appendChild(task);
    wireTaskCard(task);
    recountKanbanColumns();
    document.getElementById('task-modal').querySelector('form').reset();
    closeTaskModal();
    task.scrollIntoView({behavior:'smooth', block:'nearest'});
    await refreshDashboardStats();
  } catch(error) {
    alert(error.message);
  }
}
async function refreshDashboardStats(){
  const statsResponse = await apiRequest('/api/dashboard/stats');
  const stats = document.querySelectorAll('#page-dashboard .stat-card .stat-num');
  stats[0].textContent = statsResponse.total_projects;
  stats[1].textContent = statsResponse.total_tasks;
  stats[2].textContent = statsResponse.completion_rate;
  stats[3].textContent = statsResponse.overdue_tasks;
}
function wireTaskCard(card){
  card.draggable = true;
  if(!card.querySelector('.task-complete-toggle')){
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'task-complete-toggle';
    toggle.textContent = '✓';
    const isComplete = card.classList.contains('is-complete');
    toggle.setAttribute('aria-label', isComplete ? 'Mark task incomplete' : 'Mark task complete');
    toggle.setAttribute('aria-pressed', String(isComplete));
    toggle.addEventListener('click', event => {
      event.stopPropagation();
      const isComplete = card.classList.toggle('is-complete');
      toggle.setAttribute('aria-pressed', String(isComplete));
      toggle.setAttribute('aria-label', isComplete ? 'Mark task incomplete' : 'Mark task complete');
      if(card.dataset.taskId){
        const previousColumn = card.parentElement;
        const nextStatus = isComplete ? 'done' : 'todo';
        const nextColumn = document.querySelector('#tab-kanban .kanban-col[data-status="' + nextStatus + '"]');
        if(nextColumn !== previousColumn){
          nextColumn.appendChild(card);
          recountKanbanColumns();
        }
        apiRequest('/api/tasks/' + card.dataset.taskId + '/status', {
          method:'PATCH',
          body:JSON.stringify({status:nextStatus})
        }).then(() => {
          refreshDashboardStats().catch(error => alert(error.message));
        }).catch(error => {
          previousColumn.appendChild(card);
          card.classList.toggle('is-complete', !isComplete);
          toggle.setAttribute('aria-pressed', String(!isComplete));
          toggle.setAttribute('aria-label', !isComplete ? 'Mark task incomplete' : 'Mark task complete');
          recountKanbanColumns();
          alert(error.message);
        });
      }
      card.classList.remove('task-pop');
      void card.offsetWidth;
      card.classList.add('task-pop');
    });
    card.appendChild(toggle);
  }
  card.addEventListener('dragstart', event => {
    event.dataTransfer.setData('text/flowly-task', 'task');
    event.dataTransfer.effectAllowed = 'move';
    card.classList.add('is-dragging');
  });
  card.addEventListener('dragend', () => card.classList.remove('is-dragging'));
}
function recountKanbanColumns(){
  document.querySelectorAll('#tab-kanban .kanban-col').forEach(column => {
    column.querySelector('.kanban-count').textContent = String(column.querySelectorAll('.kanban-card').length);
  });
}
function initializeTaskInteractions(){
  document.querySelectorAll('#tab-kanban .kanban-card').forEach(wireTaskCard);
  document.querySelectorAll('#tab-kanban .kanban-col').forEach(column => {
    column.addEventListener('dragover', event => {
      if(event.dataTransfer.types.includes('text/flowly-task')){
        event.preventDefault();
        column.classList.add('drag-over');
      }
    });
    column.addEventListener('dragleave', event => {
      if(!column.contains(event.relatedTarget)) column.classList.remove('drag-over');
    });
    column.addEventListener('drop', event => {
      if(!event.dataTransfer.types.includes('text/flowly-task')) return;
      event.preventDefault();
      column.classList.remove('drag-over');
      const draggedCard = document.querySelector('#tab-kanban .kanban-card.is-dragging');
      if(draggedCard && draggedCard.parentElement !== column){
        const previousColumn = draggedCard.parentElement;
        const wasComplete = draggedCard.classList.contains('is-complete');
        column.appendChild(draggedCard);
        const isComplete = column.dataset.status === 'done';
        draggedCard.classList.toggle('is-complete', isComplete);
        const completionToggle = draggedCard.querySelector('.task-complete-toggle');
        completionToggle.setAttribute('aria-pressed', String(isComplete));
        completionToggle.setAttribute('aria-label', isComplete ? 'Mark task incomplete' : 'Mark task complete');
        draggedCard.classList.remove('is-dragging');
        draggedCard.classList.remove('task-pop');
        void draggedCard.offsetWidth;
        draggedCard.classList.add('task-pop');
        recountKanbanColumns();
        if(draggedCard.dataset.taskId){
          apiRequest('/api/tasks/' + draggedCard.dataset.taskId + '/status', {
            method:'PATCH',
            body:JSON.stringify({status:column.dataset.status})
          }).catch(error => {
            previousColumn.appendChild(draggedCard);
            draggedCard.classList.toggle('is-complete', wasComplete);
            completionToggle.setAttribute('aria-pressed', String(wasComplete));
            completionToggle.setAttribute('aria-label', wasComplete ? 'Mark task incomplete' : 'Mark task complete');
            recountKanbanColumns();
            alert(error.message);
          });
        } else {
          recountKanbanColumns();
        }
      }
    });
  });
}
function initializeKeyboardShortcuts(){
  document.addEventListener('keydown', event => {
    if(event.key === 'Escape'){
      closeTaskModal();
      toggleShortcutHelp(false);
      return;
    }
    const target = event.target;
    if(target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if(event.altKey || event.ctrlKey || event.metaKey || !appIsVisible()) return;

    if(event.key.toLowerCase() === 'n'){
      event.preventDefault();
      openTaskModal();
    } else if(event.key.toLowerCase() === 'c'){
      event.preventDefault();
      setActive('messages');
    } else if(event.key === '?'){
      event.preventDefault();
      toggleShortcutHelp();
    }
  });
}
function bindAppearanceControls(){
  document.querySelectorAll('#settings-appearance [data-theme-mode]').forEach(button => {
    button.addEventListener('click', function(){
      applyTheme(this.dataset.themeMode, true);
    });
  });
  document.querySelectorAll('#settings-appearance [data-density-mode]').forEach(button => {
    button.addEventListener('click', function(){
      applyDensity(this.dataset.densityMode, true);
    });
  });
  document.querySelectorAll('#settings-appearance .segment:not([data-theme-mode]):not([data-density-mode])').forEach(button => {
    button.addEventListener('click', function(){
      const group = this.parentElement;
      group.querySelectorAll('.segment').forEach(el => el.classList.remove('active'));
      this.classList.add('active');
    });
  });

  document.querySelectorAll('#settings-appearance .color-swatch').forEach(swatch => {
    swatch.addEventListener('click', function(){
      document.querySelectorAll('#settings-appearance .color-swatch').forEach(el => el.classList.remove('active'));
      this.classList.add('active');
      const color = this.style.background;
      document.body.style.setProperty('--violet-500', color);
      document.body.style.setProperty('--violet-600', color);
      document.body.style.setProperty('--violet-700', color);
    });
  });
}
function openModal(){ document.getElementById('modal').classList.remove('hidden'); }
function closeModal(){ document.getElementById('modal').classList.add('hidden'); }
async function createProject(){
  const nameInput = document.getElementById('new-project-name');
  const descriptionInput = document.getElementById('new-project-description');
  const dueDateInput = document.getElementById('new-project-due');
  const name = nameInput.value.trim();
  if(!name){
    nameInput.focus();
    return;
  }
  try {
    await apiRequest('/api/projects', {
      method:'POST',
      body:JSON.stringify({
        name,
        tagline:descriptionInput.value.trim(),
        due_date:dueDateInput.value
      })
    });
    const [projectsResponse] = await Promise.all([
      apiRequest('/api/projects'),
      refreshDashboardStats()
    ]);
    renderProjects(projectsResponse.projects);
    document.querySelector('#modal .modal').querySelectorAll('input').forEach(input => { input.value = ''; });
    closeModal();
  } catch(error) {
    alert(error.message);
  }
}
async function logout(){
  try {
    await apiRequest('/api/auth/logout', {method:'POST'});
    goto('landing');
  } catch(error) {
    alert(error.message);
  }
}

async function attemptLogin(){
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');
  const loginButton = document.getElementById('login-button');
  errorEl.classList.add('hidden');
  loginButton.disabled = true;
  try {
    const response = await apiRequest('/api/auth/login', {
      method:'POST',
      body:JSON.stringify({email, password})
    });
    updateSignedInUser(response.user);
    goto('app');
    setActive('dashboard');
    await loadAppData();
  } catch(error) {
    errorEl.textContent = error.message;
    errorEl.classList.remove('hidden');
  } finally {
    loginButton.disabled = false;
  }
}

async function restoreLoginSession(){
  try {
    const response = await apiRequest('/api/auth/me');
    if(response.authenticated){
      updateSignedInUser(response.user);
      goto('app');
      setActive('dashboard');
      await loadAppData();
    }
  } catch(error) {
    console.error('Unable to restore the Flowly login session.', error);
  }
}

// initialize
document.getElementById('page-dashboard').classList.remove('hidden');
setProjectFilter('all');
showAssistantGreeting();
initializeAppearance();
initializeTaskInteractions();
initializeKeyboardShortcuts();
bindAppearanceControls();
aiConversation = loadAiConversation();
renderAiConversation();
updateSendButton();
updateAiSendButton();
initializeGlobalSearch();
document.querySelectorAll('.ai-prompt-button').forEach(button => {
  button.addEventListener('click', () => askAiPrompt(button.dataset.aiPrompt));
});
restoreLoginSession();
async function initializeServerData(){
  calendarEvents = await readCalendarEvents();
  renderCalendar();
  chatThreads = await loadChatThreads();
  renderChat();
}
initializeServerData();
document.addEventListener('keydown', event => {
  if(event.key === 'Escape'){
    closeCalendarEventModal();
    closeTaskModal();
    toggleShortcutHelp(false);
  }
});
