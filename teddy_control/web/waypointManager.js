// 航点管理模块
class WaypointManager {
  constructor(mapController) {
    this.waypoints = [];
    this.mapController = mapController;
    this.markers = [];
    this.routeLine = null;
    this.listeners = [];
  }

  addWaypoint(lat, lon, name = '') {
    const waypoint = {
      id: Date.now() + Math.random(),
      lat,
      lon,
      name: name || `WP${this.waypoints.length + 1}`,
      order: this.waypoints.length + 1
    };

    this.waypoints.push(waypoint);
    this.addMarker(waypoint);
    this.updateRouteLine();
    this.notifyListeners();
    
    return waypoint;
  }

  removeWaypoint(id) {
    const index = this.waypoints.findIndex(wp => wp.id === id);
    if (index > -1) {
      this.waypoints.splice(index, 1);
      this.reorderWaypoints();
      this.refreshMarkers();
      this.updateRouteLine();
      this.notifyListeners();
    }
  }

  clearWaypoints() {
    this.waypoints = [];
    this.refreshMarkers();
    this.updateRouteLine();
    this.notifyListeners();
  }

  reorderWaypoints() {
    this.waypoints.forEach((wp, index) => {
      wp.order = index + 1;
      wp.name = `WP${index + 1}`;
    });
  }

  addMarker(waypoint) {
    if (!this.mapController || !this.mapController.map) return;

    const marker = L.marker([waypoint.lat, waypoint.lon], {
      icon: L.divIcon({
        className: 'waypoint-marker',
        html: `<div style="
          width: 28px;
          height: 28px;
          background: #49d0ff;
          border-radius: 50%;
          border: 2px solid #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 12px;
          color: #07111a;
        ">${waypoint.order}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      })
    }).addTo(this.mapController.map);

    marker.bindPopup(`<b>${waypoint.name}</b><br>Lat: ${waypoint.lat.toFixed(6)}<br>Lon: ${waypoint.lon.toFixed(6)}`);
    this.markers.push(marker);
  }

  refreshMarkers() {
    if (!this.mapController || !this.mapController.map) return;

    this.markers.forEach(marker => {
      this.mapController.map.removeLayer(marker);
    });
    this.markers = [];

    this.waypoints.forEach(wp => {
      this.addMarker(wp);
    });
  }

  updateRouteLine() {
    if (!this.mapController || !this.mapController.map) return;

    if (this.routeLine) {
      this.mapController.map.removeLayer(this.routeLine);
    }

    if (this.waypoints.length > 1) {
      const latlngs = this.waypoints.map(wp => [wp.lat, wp.lon]);
      this.routeLine = L.polyline(latlngs, {
        color: '#72ffcb',
        weight: 4,
        opacity: 0.8,
        dashArray: '10, 10'
      }).addTo(this.mapController.map);
    }
  }

  getWaypoints() {
    return [...this.waypoints];
  }

  executeRoute() {
    if (this.waypoints.length === 0) {
      console.warn('[Waypoint] No waypoints to execute');
      return false;
    }

    // 发送路线到服务器
    const routeData = {
      type: 'route',
      action: 'execute',
      waypoints: this.waypoints.map(wp => ({
        lat: wp.lat,
        lon: wp.lon,
        order: wp.order
      }))
    };

    console.log('[Waypoint] Executing route:', routeData);
    return routeData;
  }

  onChange(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  notifyListeners() {
    this.listeners.forEach(callback => callback(this.waypoints));
  }

  loadFromStorage() {
    try {
      const saved = localStorage.getItem('teddy_waypoints');
      if (saved) {
        this.waypoints = JSON.parse(saved);
        this.refreshMarkers();
        this.updateRouteLine();
        this.notifyListeners();
      }
    } catch (error) {
      console.error('[Waypoint] Load error:', error);
    }
  }

  saveToStorage() {
    try {
      localStorage.setItem('teddy_waypoints', JSON.stringify(this.waypoints));
    } catch (error) {
      console.error('[Waypoint] Save error:', error);
    }
  }
}

window.WaypointManager = WaypointManager;
