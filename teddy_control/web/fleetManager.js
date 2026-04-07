// 多机器人管理模块
class RobotFleetManager {
  constructor() {
    this.robots = new Map();
    this.currentRobotId = null;
    this.listeners = [];
    
    // 添加默认机器人
    this.addRobot({
      id: 'robot_001',
      name: 'Teddy-001',
      type: 'sprayer',
      status: 'online'
    });
  }

  addRobot(robotData) {
    const robot = {
      id: robotData.id,
      name: robotData.name,
      type: robotData.type,
      status: robotData.status || 'offline',
      telemetry: {
        speed: 0,
        battery: 0,
        distance: 0
      },
      position: { lat: 0, lon: 0 },
      addedAt: new Date().toISOString()
    };

    this.robots.set(robot.id, robot);
    
    if (!this.currentRobotId) {
      this.currentRobotId = robot.id;
    }

    this.notifyListeners();
    this.saveToStorage();
    
    return robot;
  }

  removeRobot(id) {
    this.robots.delete(id);
    
    if (this.currentRobotId === id) {
      this.currentRobotId = this.robots.size > 0 ? this.robots.keys().next().value : null;
    }

    this.notifyListeners();
    this.saveToStorage();
  }

  selectRobot(id) {
    if (this.robots.has(id)) {
      this.currentRobotId = id;
      this.notifyListeners();
      return true;
    }
    return false;
  }

  getCurrentRobot() {
    return this.robots.get(this.currentRobotId);
  }

  getRobot(id) {
    return this.robots.get(id);
  }

  getAllRobots() {
    return Array.from(this.robots.values());
  }

  updateRobotTelemetry(id, telemetryData) {
    const robot = this.robots.get(id);
    if (robot) {
      robot.telemetry = { ...robot.telemetry, ...telemetryData };
      this.notifyListeners();
    }
  }

  updateRobotPosition(id, position) {
    const robot = this.robots.get(id);
    if (robot) {
      robot.position = { ...robot.position, ...position };
      this.notifyListeners();
    }
  }

  updateRobotStatus(id, status) {
    const robot = this.robots.get(id);
    if (robot) {
      robot.status = status;
      this.notifyListeners();
    }
  }

  onChange(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  notifyListeners() {
    this.listeners.forEach(callback => callback({
      currentRobotId: this.currentRobotId,
      robots: this.getAllRobots()
    }));
  }

  getRobotTypeLabel(type) {
    const labels = {
      sprayer: '喷洒',
      harvester: '收割',
      monitor: '巡检'
    };
    return labels[type] || type;
  }

  saveToStorage() {
    try {
      const data = {
        robots: Array.from(this.robots.entries()),
        currentRobotId: this.currentRobotId
      };
      localStorage.setItem('teddy_fleet', JSON.stringify(data));
    } catch (error) {
      console.error('[Fleet] Save error:', error);
    }
  }

  loadFromStorage() {
    try {
      const saved = localStorage.getItem('teddy_fleet');
      if (saved) {
        const data = JSON.parse(saved);
        this.robots = new Map(data.robots);
        this.currentRobotId = data.currentRobotId;
        this.notifyListeners();
      }
    } catch (error) {
      console.error('[Fleet] Load error:', error);
    }
  }
}

window.RobotFleetManager = RobotFleetManager;
