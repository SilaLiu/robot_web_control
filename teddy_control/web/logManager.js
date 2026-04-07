// 日志管理模块
class LogManager {
  constructor() {
    this.logs = [];
    this.maxLogs = 500;
    this.listeners = [];
    this.filters = {
      levels: ['INFO', 'WARNING', 'ERROR'],
      search: ''
    };
  }

  add(level, message, details = '') {
    const log = {
      id: Date.now() + Math.random(),
      level,
      message,
      details,
      timestamp: new Date().toISOString(),
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false })
    };

    this.logs.unshift(log);
    
    if (this.logs.length > this.maxLogs) {
      this.logs.pop();
    }

    this.notifyListeners(log);
    return log;
  }

  info(message, details = '') {
    return this.add('INFO', message, details);
  }

  warning(message, details = '') {
    return this.add('WARNING', message, details);
  }

  error(message, details = '') {
    return this.add('ERROR', message, details);
  }

  getFilteredLogs() {
    return this.logs.filter(log => {
      if (!this.filters.levels.includes(log.level)) {
        return false;
      }
      if (this.filters.search) {
        const searchLower = this.filters.search.toLowerCase();
        return (
          log.message.toLowerCase().includes(searchLower) ||
          log.details.toLowerCase().includes(searchLower)
        );
      }
      return true;
    });
  }

  setLevels(levels) {
    this.filters.levels = levels;
    this.notifyListeners(null);
  }

  setSearch(search) {
    this.filters.search = search;
    this.notifyListeners(null);
  }

  clear() {
    this.logs = [];
    this.notifyListeners(null);
  }

  onChange(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  notifyListeners(log) {
    const filteredLogs = this.getFilteredLogs();
    this.listeners.forEach(callback => callback(filteredLogs, log));
  }

  getStats() {
    return {
      total: this.logs.length,
      info: this.logs.filter(l => l.level === 'INFO').length,
      warning: this.logs.filter(l => l.level === 'WARNING').length,
      error: this.logs.filter(l => l.level === 'ERROR').length
    };
  }
}

window.LogManager = LogManager;
