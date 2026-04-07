// 遥测数据管理模块
class TelemetryManager {
  constructor() {
    this.data = {
      speed: 0,
      heading: 0,
      battery: 0,
      rpm: 0,
      pressure: 0,
      noise: 0,
      machineTemp: 0,
      airTemp: 0,
      oilTemp: 0,
      waterTemp: 0,
      distance: 0
    };
    this.history = {};
    this.maxHistoryLength = 100;
    this.listeners = [];
    
    // 初始化历史记录
    Object.keys(this.data).forEach(key => {
      this.history[key] = [];
    });
  }

  update(key, value) {
    if (this.data.hasOwnProperty(key)) {
      this.data[key] = value;
      this.history[key].push({ value, timestamp: new Date().toISOString() });
      
      // 限制历史记录长度
      if (this.history[key].length > this.maxHistoryLength) {
        this.history[key].shift();
      }
      
      this.notifyListeners(key, value);
    }
  }

  updateMultiple(updates) {
    Object.entries(updates).forEach(([key, value]) => {
      this.update(key, value);
    });
  }

  get(key) {
    return this.data[key];
  }

  getAll() {
    return { ...this.data };
  }

  getHistory(key, limit = 50) {
    if (!this.history[key]) return [];
    return this.history[key].slice(-limit);
  }

  onChange(key, callback) {
    this.listeners.push({ key, callback });
    return () => {
      this.listeners = this.listeners.filter(l => !(l.key === key && l.callback === callback));
    };
  }

  notifyListeners(key, value) {
    this.listeners
      .filter(l => l.key === key || l.key === '*')
      .forEach(l => l.callback(key, value, this.data));
  }

  getTrend(key, window = 10) {
    const history = this.getHistory(key, window);
    if (history.length < 2) return 'stable';
    
    const recent = history.slice(-window).map(h => h.value);
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const firstHalf = recent.slice(0, Math.floor(recent.length / 2));
    const secondHalf = recent.slice(Math.floor(recent.length / 2));
    
    const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
    
    const diff = secondAvg - firstAvg;
    const threshold = Math.abs(avg) * 0.05;
    
    if (diff > threshold) return 'increasing';
    if (diff < -threshold) return 'decreasing';
    return 'stable';
  }
}

window.TelemetryManager = TelemetryManager;
