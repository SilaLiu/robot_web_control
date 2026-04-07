// ============================================
// Teddy Control Deck - PIXHAWK CubeOrange 版本
// ============================================

let ws = null;
let telemetry = null;
let logManager = null;
let mapController = null;
let missionPlanner = null;
let fleetManager = null;
let chartInstance = null;

const WS_URL = 'ws://localhost:8080';
const WS_ENABLED = true;

const DEFAULT_USERS = { admin: 'admin', operator: '123456' };

document.addEventListener('DOMContentLoaded', () => {
  telemetry = new TelemetryManager();
  logManager = new LogManager();
  fleetManager = new RobotFleetManager();
  
  mapController = new MapController('robot-map', {
    center: [31.2304, 121.4737],
    zoom: 16
  });

  missionPlanner = new MissionPlanner(mapController);
  fleetManager.loadFromStorage();

  checkAuth();
  if (isAuthenticated()) initApp();
});

function checkAuth() {
  const session = localStorage.getItem('teddy_session');
  if (session) {
    try {
      const userData = JSON.parse(session);
      if (userData.token && userData.expiresAt > Date.now()) {
        showApp();
        return;
      }
    } catch (e) { localStorage.removeItem('teddy_session'); }
  }
  showLogin();
}

function isAuthenticated() {
  const session = localStorage.getItem('teddy_session');
  if (!session) return false;
  try {
    const userData = JSON.parse(session);
    return userData.token && userData.expiresAt > Date.now();
  } catch (e) { return false; }
}

function showLogin() {
  document.getElementById('login-modal').classList.add('active');
  document.getElementById('app-shell').style.display = 'none';
}

function showApp() {
  document.getElementById('login-modal').classList.remove('active');
  document.getElementById('app-shell').style.display = 'block';
  initApp();
}

function login(username, password, remember = false) {
  if (DEFAULT_USERS[username] === password) {
    const token = btoa(`${username}:${Date.now()}`);
    const expiresAt = remember ? Date.now() + (7 * 24 * 60 * 60 * 1000) : Date.now() + (24 * 60 * 60 * 1000);
    localStorage.setItem('teddy_session', JSON.stringify({ username, token, expiresAt }));
    logManager?.info(`用户 ${username} 登录成功`);
    showApp();
    return true;
  }
  return false;
}

document.addEventListener('submit', (e) => {
  if (e.target.id === 'login-form') {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const remember = document.getElementById('remember').checked;
    if (!login(username, password, remember)) {
      alert('用户名或密码错误！\n默认: admin / admin');
    }
  }
  if (e.target.id === 'add-robot-form') {
    e.preventDefault();
    addRobotFromForm();
  }
});

function initApp() {
  initClock();
  initMap();
  initWebSocket();
  initControls();
  initEventTabs();
  initTelemetryListeners();
  initChart();
  initMissionPlanner();
  initFleetManager();
  initCamera();
  initModeSwitch();
  if (!WS_ENABLED) startSimulation();
}

function initClock() {
  tickClock();
  setInterval(tickClock, 1000);
}

function tickClock() {
  const now = new Date();
  const clock = document.getElementById('clock');
  if (clock) clock.textContent = now.toLocaleTimeString('zh-CN', { hour12: false });
}

function initCamera() {
  const video = document.getElementById('robot-camera');
  const placeholder = document.getElementById('camera-placeholder');
  
  document.getElementById('connect-camera')?.addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      video.srcObject = stream;
      placeholder.style.display = 'none';
      video.style.display = 'block';
      logManager.info('摄像头已连接');
    } catch (err) {
      logManager.error('摄像头连接失败', err.message);
    }
  });

  document.getElementById('toggle-camera')?.addEventListener('click', async () => {
    if (video.srcObject) {
      video.srcObject.getTracks().forEach(t => t.stop());
      try {
        video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
        placeholder.style.display = 'none';
        video.style.display = 'block';
      } catch (err) { logManager.error('摄像头切换失败'); }
    }
  });

  document.getElementById('fullscreen-camera')?.addEventListener('click', () => {
    document.getElementById('camera-stream')?.requestFullscreen();
  });
}

function initModeSwitch() {
  document.querySelectorAll('.mode-switch button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-switch button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const mode = btn.dataset.mode;
      const stream = document.getElementById('camera-stream');
      if (mode === 'live') stream.style.display = 'block';
      else {
        stream.style.display = 'none';
        mapController.map?.invalidateSize();
      }
    });
  });
}

function initMap() {
  mapController.init();
  
  document.getElementById('track-btn')?.addEventListener('click', () => {
    const btn = document.getElementById('track-btn');
    mapController.isTracking ? (mapController.disableTracking(), btn.classList.remove('active')) : (mapController.enableTracking(), btn.classList.add('active'));
  });

  document.getElementById('clear-trajectory-btn')?.addEventListener('click', () => {
    mapController.clearTrajectory();
    logManager.info('轨迹已清除');
  });

  document.getElementById('fit-bounds-btn')?.addEventListener('click', () => {
    mapController.fitBounds();
  });
}

function initWebSocket() {
  if (!WS_ENABLED) {
    updateConnectionStatus(false);
    return;
  }

  ws = new RobotWebSocket(WS_URL);
  ws.on('connected', () => { updateConnectionStatus(true); logManager.info('WebSocket 连接成功'); });
  ws.on('disconnected', () => { updateConnectionStatus(false); logManager.warning('WebSocket 断开'); });
  ws.on('telemetry', (data) => {
    telemetry.updateMultiple(data);
    const robot = fleetManager.getCurrentRobot();
    if (robot) fleetManager.updateRobotTelemetry(robot.id, data);
  });
  ws.on('log', (data) => logManager.add(data.level || 'INFO', data.message, data.details || ''));
  ws.on('position', (data) => {
    if (data.lat && data.lon) {
      mapController.updatePosition(data.lat, data.lon, data.heading || 0);
      document.getElementById('lat-display').textContent = data.lat.toFixed(4);
      document.getElementById('lon-display').textContent = data.lon.toFixed(4);
    }
  });
  ws.connect();
}

function updateConnectionStatus(connected) {
  const dot = document.getElementById('ws-status-dot');
  const text = document.getElementById('ws-status-text');
  if (dot && text) {
    dot.className = connected ? 'dot online' : 'dot offline';
    text.textContent = connected ? 'ONLINE' : 'OFFLINE';
  }
}

function initControls() {
  document.querySelectorAll('.command-btn').forEach(btn => {
    if (!['track-btn', 'clear-trajectory-btn', 'fit-bounds-btn', 'view-chart', 'add-robot-btn', 'open-mission-btn', 'draw-mission-btn'].includes(btn.id)) {
      btn.addEventListener('click', () => handleCommand(btn.textContent.trim()));
    }
  });
  initJoystick();
}

function handleCommand(command) {
  logManager.info(`执行命令: ${command}`);
  if (ws && WS_ENABLED) ws.send('command', { action: command });
}

function initJoystick() {
  const joystick = document.querySelector('.joystick');
  const stick = document.querySelector('.stick');
  if (!joystick || !stick) return;

  let isDragging = false, startX, startY;
  stick.addEventListener('mousedown', (e) => { isDragging = true; startX = e.clientX; startY = e.clientY; e.preventDefault(); });
  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    const distance = Math.min(Math.sqrt(dx*dx + dy*dy), 60);
    const angle = Math.atan2(dy, dx);
    stick.style.transform = `translate(${Math.cos(angle)*distance}px, ${Math.sin(angle)*distance}px)`;
    if (ws && WS_ENABLED && distance > 10) ws.send('joystick', { speed: parseInt(distance/60*100), heading: parseInt(angle*180/Math.PI) });
  });
  document.addEventListener('mouseup', () => {
    if (isDragging) {
      isDragging = false;
      stick.style.transform = 'translate(0, 0)';
      if (ws && WS_ENABLED) ws.send('joystick', { speed: 0, heading: 0 });
    }
  });
}

function initEventTabs() {
  document.querySelectorAll('.event-tabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.event-tabs button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const level = btn.textContent.toUpperCase();
      logManager.setLevels(level === 'ALL' ? ['INFO', 'WARNING', 'ERROR'] : [level]);
    });
  });
}

function initTelemetryListeners() {
  ['speed', 'heading', 'battery', 'rpm', 'pressure', 'noise', 'machineTemp', 'airTemp', 'oilTemp', 'waterTemp', 'distance'].forEach(key => {
    telemetry.onChange(key, (metricKey, value) => {
      const element = document.querySelector(`[data-value="${metricKey}"]`);
      if (element) {
        element.textContent = formatters[metricKey] ? formatters[metricKey](value) : value;
        element.classList.add('updating');
        setTimeout(() => element.classList.remove('updating'), 300);
      }
    });
  });
  logManager.onChange((logs) => renderEventList(logs.slice(0, 10)));
}

const formatters = {
  speed: v => v.toFixed(1), pressure: v => v.toFixed(1),
  battery: v => v.toFixed(0), rpm: v => v.toFixed(0),
  noise: v => v.toFixed(0), machineTemp: v => v.toFixed(0),
  airTemp: v => v.toFixed(0), oilTemp: v => v.toFixed(0),
  waterTemp: v => v.toFixed(0), distance: v => v.toFixed(0)
};

function renderEventList(logs) {
  const container = document.querySelector('.event-list');
  if (!container) return;
  container.innerHTML = logs.map(log => {
    const tagClass = log.level === 'WARNING' ? 'warn' : log.level === 'ERROR' ? 'error' : 'info';
    return `<article class="event-item">
      <span class="event-tag ${tagClass}">${log.level}</span>
      <h3>${log.message}</h3>
      ${log.details ? `<p>${log.details}</p>` : ''}
      <time>${log.time}</time>
    </article>`;
  }).join('');
}

function initChart() {
  document.getElementById('view-chart')?.addEventListener('click', () => {
    document.getElementById('chart-modal').classList.add('active');
    updateChart();
  });
  document.getElementById('close-chart')?.addEventListener('click', () => document.getElementById('chart-modal').classList.remove('active'));
  document.getElementById('chart-metric')?.addEventListener('change', updateChart);
  document.getElementById('chart-range')?.addEventListener('change', updateChart);
}

function updateChart() {
  const metric = document.getElementById('chart-metric')?.value || 'speed';
  const range = parseInt(document.getElementById('chart-range')?.value || '50');
  const history = telemetry.getHistory(metric, range);
  if (!history || history.length === 0) return;

  const ctx = document.getElementById('telemetry-chart')?.getContext('2d');
  if (!ctx) return;
  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: history.map((h, i) => i),
      datasets: [{
        label: metric, data: history.map(h => h.value),
        borderColor: '#49d0ff', backgroundColor: 'rgba(73, 208, 255, 0.1)',
        borderWidth: 2, fill: true, tension: 0.4
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#ecf6ff' } } },
      scales: {
        x: { ticks: { color: '#7f9eb7' }, grid: { color: 'rgba(129, 196, 255, 0.1)' } },
        y: { ticks: { color: '#7f9eb7' }, grid: { color: 'rgba(129, 196, 255, 0.1)' } }
      }
    }
  });
}

// ============================================
// 任务规划器 - Mission Planner
// ============================================
function initMissionPlanner() {
  // 打开任务规划器
  document.getElementById('open-mission-btn')?.addEventListener('click', () => {
    document.getElementById('mission-modal').classList.add('active');
    renderMissionList();
    renderMissionStats();
  });

  document.getElementById('close-mission')?.addEventListener('click', () => {
    document.getElementById('mission-modal').classList.remove('active');
    missionPlanner.disableDrawingMode();
  });

  // 工具栏按钮
  document.getElementById('add-wp-btn')?.addEventListener('click', () => {
    const lat = parseFloat(document.getElementById('lat-display')?.textContent || '31.2304');
    const lon = parseFloat(document.getElementById('lon-display')?.textContent || '121.4737');
    missionPlanner.addWaypoint(lat, lon, 10);
    renderMissionList();
    renderMissionStats();
  });

  document.getElementById('add-takeoff-btn')?.addEventListener('click', () => {
    const lat = parseFloat(document.getElementById('lat-display')?.textContent || '31.2304');
    const lon = parseFloat(document.getElementById('lon-display')?.textContent || '121.4737');
    missionPlanner.addTakeoff(lat, lon, 15);
    renderMissionList();
    renderMissionStats();
  });

  document.getElementById('add-land-btn')?.addEventListener('click', () => {
    const lat = parseFloat(document.getElementById('lat-display')?.textContent || '31.2304');
    const lon = parseFloat(document.getElementById('lon-display')?.textContent || '121.4737');
    missionPlanner.addLand(lat, lon);
    renderMissionList();
    renderMissionStats();
  });

  document.getElementById('add-rtl-btn')?.addEventListener('click', () => {
    missionPlanner.addRTL();
    renderMissionList();
    renderMissionStats();
  });

  document.getElementById('add-loiter-btn')?.addEventListener('click', () => {
    const lat = parseFloat(document.getElementById('lat-display')?.textContent || '31.2304');
    const lon = parseFloat(document.getElementById('lon-display')?.textContent || '121.4737');
    missionPlanner.addLoiter(lat, lon, 10, 10);
    renderMissionList();
    renderMissionStats();
  });

  document.getElementById('add-sprayer-btn')?.addEventListener('click', () => {
    missionPlanner.addSprayer(1);
    renderMissionList();
    renderMissionStats();
  });

  document.getElementById('auto-mission-btn')?.addEventListener('click', () => {
    const waypoints = missionPlanner.getMissionItems().filter(i => i.command === 16).map(i => ({ lat: i.x, lon: i.y, alt: i.z }));
    if (waypoints.length > 0) {
      missionPlanner.generateStandardMission(waypoints);
      renderMissionList();
      renderMissionStats();
      logManager.info('自动生成任务成功');
    } else {
      alert('请先添加至少一个航点！');
    }
  });

  document.getElementById('clear-mission-btn')?.addEventListener('click', () => {
    if (confirm('确定清除所有任务？')) {
      missionPlanner.clearMission();
      renderMissionList();
      renderMissionStats();
      logManager.info('任务已清除');
    }
  });

  // 导入导出
  document.getElementById('import-mission-btn')?.addEventListener('click', () => {
    document.getElementById('mission-file-input').click();
  });

  document.getElementById('mission-file-input')?.addEventListener('change', async (e) => {
    if (e.target.files.length > 0) {
      const success = await missionPlanner.importFromFile(e.target.files[0]);
      if (success) {
        renderMissionList();
        renderMissionStats();
        logManager.info('任务导入成功');
      } else {
        alert('导入失败，请检查文件格式');
      }
    }
  });

  document.getElementById('export-mission-btn')?.addEventListener('click', () => {
    missionPlanner.exportToFile('mission.plan');
    logManager.info('任务已导出');
  });

  document.getElementById('upload-mission-btn')?.addEventListener('click', () => {
    const result = missionPlanner.uploadToFlightController();
    if (result.success) {
      if (ws && WS_ENABLED) {
        ws.send('mission_upload', result.data);
      }
      logManager.info('任务已上传到飞控', `${result.data.count} 个任务项`);
      alert('任务上传成功！');
    } else {
      alert(result.error);
    }
  });

  // 绘制模式
  document.getElementById('draw-mission-btn')?.addEventListener('click', () => {
    const btn = document.getElementById('draw-mission-btn');
    if (missionPlanner.drawingMode) {
      missionPlanner.disableDrawingMode();
      btn.classList.remove('active');
      logManager.info('绘制模式已关闭');
    } else {
      missionPlanner.enableDrawingMode();
      btn.classList.add('active');
      logManager.info('绘制模式已开启，点击地图添加航点');
    }
  });

  renderMissionList();
  renderMissionStats();
}

function renderMissionList() {
  const container = document.getElementById('mission-list');
  if (!container) return;

  const items = missionPlanner.getMissionItems();
  if (items.length === 0) {
    container.innerHTML = '<p style="text-align:center;color:var(--muted);padding:40px 0;">暂无任务，使用工具栏添加或点击地图绘制</p>';
    return;
  }

  const typeColors = {
    179: '#72ffcb', 22: '#49d0ff', 16: '#86f0ff',
    20: '#ffb347', 21: '#ff4747', 19: '#a78bfa',
    178: '#f59e0b', 210: '#10b981'
  };

  container.innerHTML = items.map((item, index) => {
    const typeLabel = missionPlanner.MAV_CMD_LABELS[item.command] || '未知';
    const color = typeColors[item.command] || '#49d0ff';
    return `<div class="mission-item">
      <div class="mission-seq" style="background:${color}">${index}</div>
      <div>
        <span class="mission-type-badge" style="background:${color}20;color:${color}">${typeLabel}</span>
        ${item.x && item.y ? `<div style="font-size:0.75rem;color:var(--muted);margin-top:4px">${item.x.toFixed(6)}, ${item.y.toFixed(6)}</div>` : ''}
      </div>
      ${item.x && item.y ? `<input type="number" step="0.000001" value="${item.x}" onchange="updateMissionItem(${item.seq}, 'x', this.value)" title="纬度" />` : '-'}
      ${item.x && item.y ? `<input type="number" step="0.000001" value="${item.y}" onchange="updateMissionItem(${item.seq}, 'y', this.value)" title="经度" />` : '-'}
      <input type="number" step="0.1" value="${item.z}" onchange="updateMissionItem(${item.seq}, 'z', this.value)" title="高度(m)" />
      <button class="mission-delete" onclick="deleteMissionItem(${item.seq})">
        <i class="fas fa-trash"></i>
      </button>
    </div>`;
  }).join('');
}

function renderMissionStats() {
  const container = document.getElementById('mission-stats');
  if (!container) return;

  const stats = missionPlanner.getStats();
  container.innerHTML = `
    <div class="mission-stat">
      <div class="mission-stat-value">${stats.total}</div>
      <div class="mission-stat-label">总任务项</div>
    </div>
    <div class="mission-stat">
      <div class="mission-stat-value">${stats.waypoints}</div>
      <div class="mission-stat-label">航点</div>
    </div>
    <div class="mission-stat">
      <div class="mission-stat-value">${stats.takeoff}</div>
      <div class="mission-stat-label">起飞</div>
    </div>
    <div class="mission-stat">
      <div class="mission-stat-value">${stats.land}</div>
      <div class="mission-stat-label">降落</div>
    </div>
    <div class="mission-stat">
      <div class="mission-stat-value">${stats.rtl}</div>
      <div class="mission-stat-label">返航</div>
    </div>
  `;
}

window.updateMissionItem = function(seq, field, value) {
  missionPlanner.updateItem(seq, { [field]: parseFloat(value) });
  renderMissionList();
};

window.deleteMissionItem = function(seq) {
  missionPlanner.removeItem(seq);
  renderMissionList();
  renderMissionStats();
  logManager.info('任务项已删除');
};

function initFleetManager() {
  document.getElementById('add-robot-btn')?.addEventListener('click', () => {
    document.getElementById('add-robot-modal').classList.add('active');
  });
  document.getElementById('close-add-robot')?.addEventListener('click', () => {
    document.getElementById('add-robot-modal').classList.remove('active');
  });

  fleetManager.onChange((data) => renderRobotGrid(data.robots, data.currentRobotId));
  renderRobotGrid(fleetManager.getAllRobots(), fleetManager.currentRobotId);
}

function addRobotFromForm() {
  const name = document.getElementById('robot-name').value;
  const id = document.getElementById('robot-id').value;
  const type = document.getElementById('robot-type').value;
  if (fleetManager.getRobot(id)) { alert('机器人 ID 已存在！'); return; }
  fleetManager.addRobot({ id, name, type, status: 'online' });
  document.getElementById('add-robot-modal').classList.remove('active');
  document.getElementById('add-robot-form').reset();
}

function renderRobotGrid(robots, currentRobotId) {
  const container = document.getElementById('robot-grid');
  if (!container) return;
  container.innerHTML = robots.map(robot => `
    <div class="robot-card ${robot.id === currentRobotId ? 'active' : ''}" onclick="selectRobot('${robot.id}')">
      <div class="robot-card-header">
        <h3>${robot.name}</h3>
        <span class="robot-status ${robot.status}">${robot.status === 'online' ? '在线' : '离线'}</span>
      </div>
      <div class="robot-card-body">
        <p><i class="fas fa-tag"></i> 类型: ${fleetManager.getRobotTypeLabel(robot.type)}</p>
        <p><i class="fas fa-battery-three-quarters"></i> 电池: ${robot.telemetry.battery}%</p>
        <p><i class="fas fa-tachometer-alt"></i> 速度: ${robot.telemetry.speed.toFixed(1)} km/h</p>
      </div>
    </div>
  `).join('');
}

window.selectRobot = function(id) {
  fleetManager.selectRobot(id);
  const robot = fleetManager.getCurrentRobot();
  if (robot) logManager.info('切换到机器人', `${robot.name}`);
};

function startSimulation() {
  logManager.info('模拟模式已启动');
  const simulationData = {
    speed: [6.1, 7.4, 6.8, 7.1, 6.5], heading: [284, 281, 287, 290, 286],
    battery: [82, 81, 81, 80, 80], rpm: [1420, 1488, 1456, 1515, 1472],
    pressure: [18.4, 18.7, 18.3, 18.9, 18.6], noise: [12, 15, 11, 14, 13],
    machineTemp: [48, 49, 49, 50, 49], airTemp: [26, 26, 27, 27, 26],
    oilTemp: [67, 68, 66, 69, 67], waterTemp: [54, 54, 55, 55, 54],
    distance: [124, 118, 111, 103, 96]
  };

  let frame = 0;
  setInterval(() => {
    frame++;
    Object.entries(simulationData).forEach(([key, series]) => {
      telemetry.update(key, series[frame % series.length]);
    });

    const lat = 31.2304 + Math.sin(frame * 0.1) * 0.001;
    const lon = 121.4737 + Math.cos(frame * 0.1) * 0.001;
    mapController.updatePosition(lat, lon, (frame * 15) % 360);
    document.getElementById('lat-display').textContent = lat.toFixed(4);
    document.getElementById('lon-display').textContent = lon.toFixed(4);

    if (frame % 5 === 0) {
      const messages = [
        { level: 'INFO', message: '路径跟踪正常' },
        { level: 'WARNING', message: '表面振动偏高' },
        { level: 'INFO', message: '电池优化已启用' }
      ];
      logManager.add(messages[Math.floor(Math.random() * messages.length)].level, messages[Math.floor(Math.random() * messages.length)].message);
    }
  }, 2200);
}
