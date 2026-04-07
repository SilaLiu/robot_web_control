// 任务规划模块 - Mission Planner 风格 (PIXHAWK CubeOrange)
class MissionPlanner {
  constructor(mapController) {
    this.mapController = mapController;
    this.missionItems = [];
    this.drawingMode = false;
    this.missionMarkers = [];
    this.missionRouteLine = null;
    this.clickHandler = null;
    
    // MAVLink 命令 (兼容 PIXHAWK)
    this.MAV_CMD = {
      NAV_WAYPOINT: 16,
      NAV_TAKEOFF: 22,
      NAV_LAND: 21,
      NAV_RETURN_TO_LAUNCH: 20,
      NAV_LOITER_TIME: 19,
      DO_CHANGE_SPEED: 178,
      DO_SET_HOME: 179,
      NAV_SPLINE_WAYPOINT: 82,
      DO_SPRAYER: 210
    };

    this.MAV_CMD_LABELS = {
      16: '航点',
      22: '起飞',
      21: '降落',
      20: '返航',
      19: '停留',
      178: '变速',
      179: 'HOME',
      82: '曲线',
      210: '喷洒'
    };

    this.loadFromStorage();
  }

  addWaypoint(lat, lon, alt = 10, cmd = 16) {
    const item = {
      seq: this.missionItems.length,
      frame: 3,
      command: cmd,
      param1: 0, param2: 0, param3: 0, param4: 0,
      x: lat, y: lon, z: alt,
      autocontinue: 1
    };
    this.missionItems.push(item);
    this.refreshMission();
    this.saveToStorage();
    return item;
  }

  addTakeoff(lat, lon, alt = 15) {
    const item = {
      seq: this.missionItems.length, frame: 3, command: 22,
      param1: 0, param2: 0, param3: 0, param4: 0,
      x: lat, y: lon, z: alt, autocontinue: 1
    };
    this.missionItems.push(item);
    this.refreshMission();
    this.saveToStorage();
    return item;
  }

  addLand(lat, lon) {
    const item = {
      seq: this.missionItems.length, frame: 3, command: 21,
      param1: 0, param2: 0, param3: 0, param4: 0,
      x: lat, y: lon, z: 0, autocontinue: 1
    };
    this.missionItems.push(item);
    this.refreshMission();
    this.saveToStorage();
    return item;
  }

  addRTL() {
    const item = {
      seq: this.missionItems.length, frame: 3, command: 20,
      param1: 0, param2: 0, param3: 0, param4: 0,
      x: 0, y: 0, z: 0, autocontinue: 1
    };
    this.missionItems.push(item);
    this.refreshMission();
    this.saveToStorage();
    return item;
  }

  addLoiter(lat, lon, alt, time = 10) {
    const item = {
      seq: this.missionItems.length, frame: 3, command: 19,
      param1: time, param2: 0, param3: 0, param4: 0,
      x: lat, y: lon, z: alt, autocontinue: 1
    };
    this.missionItems.push(item);
    this.refreshMission();
    this.saveToStorage();
    return item;
  }

  removeItem(seq) {
    this.missionItems = this.missionItems.filter(item => item.seq !== seq);
    this.missionItems.forEach((item, index) => item.seq = index);
    this.refreshMission();
    this.saveToStorage();
  }

  updateItem(seq, updates) {
    const item = this.missionItems.find(i => i.seq === seq);
    if (item) {
      Object.assign(item, updates);
      this.refreshMission();
      this.saveToStorage();
    }
  }

  clearMission() {
    this.missionItems = [];
    this.refreshMission();
    this.saveToStorage();
  }

  generateStandardMission(waypoints, takeoffAlt = 15) {
    this.clearMission();
    if (waypoints.length === 0) return;
    const firstWP = waypoints[0];
    this.addWaypoint(firstWP.lat, firstWP.lon, 0, 179);
    this.addTakeoff(firstWP.lat, firstWP.lon, takeoffAlt);
    waypoints.forEach(wp => this.addWaypoint(wp.lat, wp.lon, wp.alt || 10));
    this.addRTL();
  }

  enableDrawingMode() {
    this.drawingMode = true;
    if (!this.clickHandler) {
      this.clickHandler = (e) => {
        if (this.drawingMode && this.mapController.map) {
          this.addWaypoint(e.latlng.lat, e.latlng.lng, 10);
        }
      };
    }
    this.mapController.map.on('click', this.clickHandler);
  }

  disableDrawingMode() {
    this.drawingMode = false;
    if (this.clickHandler && this.mapController.map) {
      this.mapController.map.off('click', this.clickHandler);
    }
  }

  exportToFile(filename = 'mission.plan') {
    const data = { version: 1, mission: { items: this.missionItems } };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  importFromFile(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          this.clearMission();
          if (data.mission && data.mission.items) {
            this.missionItems = data.mission.items;
            this.refreshMission();
            this.saveToStorage();
          }
          resolve(true);
        } catch (error) { resolve(false); }
      };
      reader.readAsText(file);
    });
  }

  refreshMission() {
    if (!this.mapController || !this.mapController.map) return;
    if (this.missionMarkers) {
      this.missionMarkers.forEach(m => this.mapController.map.removeLayer(m));
    }
    if (this.missionRouteLine) {
      this.mapController.map.removeLayer(this.missionRouteLine);
    }

    this.missionMarkers = [];
    const routePoints = [];

    this.missionItems.forEach((item, index) => {
      if (item.x && item.y) {
        routePoints.push([item.x, item.y]);
        const colors = { 179: '#72ffcb', 22: '#49d0ff', 16: '#86f0ff', 20: '#ffb347', 21: '#ff4747' };
        const color = colors[item.command] || '#49d0ff';
        const label = this.MAV_CMD_LABELS[item.command] || '航点';

        const marker = L.marker([item.x, item.y], {
          icon: L.divIcon({
            className: 'mission-marker',
            html: `<div style="width:32px;height:32px;background:${color};border-radius:50%;border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12px;color:#07111a;box-shadow:0 0 15px ${color}">${index}</div>`,
            iconSize: [32, 32], iconAnchor: [16, 16]
          })
        }).addTo(this.mapController.map);

        marker.bindPopup(`<b>${label} ${index}</b><br>Lat: ${item.x.toFixed(6)}<br>Lon: ${item.y.toFixed(6)}<br>Alt: ${item.z.toFixed(1)}m`);
        this.missionMarkers.push(marker);
      }
    });

    if (routePoints.length > 1) {
      this.missionRouteLine = L.polyline(routePoints, {
        color: '#72ffcb', weight: 3, opacity: 0.8, dashArray: '8, 8'
      }).addTo(this.mapController.map);
    }
  }

  uploadToFlightController() {
    if (this.missionItems.length === 0) return { success: false, error: '任务为空' };
    return { success: true, data: { type: 'mission_upload', count: this.missionItems.length, items: this.missionItems } };
  }

  getStats() {
    return {
      total: this.missionItems.length,
      waypoints: this.missionItems.filter(i => i.command === 16).length,
      takeoff: this.missionItems.filter(i => i.command === 22).length,
      land: this.missionItems.filter(i => i.command === 21).length,
      rtl: this.missionItems.filter(i => i.command === 20).length
    };
  }

  saveToStorage() {
    try { localStorage.setItem('teddy_mission', JSON.stringify(this.missionItems)); }
    catch (e) { console.error('[Mission] Save error:', e); }
  }

  loadFromStorage() {
    try {
      const saved = localStorage.getItem('teddy_mission');
      if (saved) {
        this.missionItems = JSON.parse(saved);
        setTimeout(() => this.refreshMission(), 1000);
      }
    } catch (e) { console.error('[Mission] Load error:', e); }
  }

  getMissionItems() { return [...this.missionItems]; }
}

window.MissionPlanner = MissionPlanner;
