// 地图控制模块
class MapController {
  constructor(containerId, options = {}) {
    this.container = document.getElementById(containerId);
    this.map = null;
    this.marker = null;
    this.trajectory = [];
    this.trajectoryLine = null;
    this.startMarker = null;
    this.goalMarker = null;
    this.isTracking = false;
    this.options = {
      center: options.center || [31.2304, 121.4737],
      zoom: options.zoom || 16,
      ...options
    };
  }

  init() {
    if (!this.container) {
      console.error('[Map] Container not found');
      return;
    }

    this.map = L.map(this.container, {
      center: this.options.center,
      zoom: this.options.zoom,
      zoomControl: false
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(this.map);

    L.control.zoom({ position: 'topright' }).addTo(this.map);

    this.trajectoryLine = L.polyline([], {
      color: '#49d0ff',
      weight: 3,
      opacity: 0.8
    }).addTo(this.map);

    console.log('[Map] Initialized');
  }

  updatePosition(lat, lon, heading = 0) {
    if (!this.map) return;

    const position = [lat, lon];

    if (!this.marker) {
      const robotIcon = L.divIcon({
        className: 'robot-marker',
        html: `<div style="
          width: 30px;
          height: 30px;
          background: linear-gradient(180deg, #86f0ff, #49d0ff);
          border-radius: 50%;
          border: 3px solid #fff;
          box-shadow: 0 0 20px rgba(73, 208, 255, 0.6);
          transform: rotate(${heading}deg);
        ">
          <div style="
            position: absolute;
            top: 50%;
            left: 50%;
            width: 0;
            height: 0;
            border-left: 6px solid transparent;
            border-right: 6px solid transparent;
            border-bottom: 12px solid #fff;
            transform: translate(-50%, -70%);
          "></div>
        </div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });

      this.marker = L.marker(position, { icon: robotIcon }).addTo(this.map);
      this.startMarker = L.marker(position, {
        icon: L.divIcon({
          className: 'map-point start',
          html: '<div style="width:12px;height:12px;background:#72ffcb;border-radius:50%;box-shadow:0 0 10px #72ffcb;"></div>',
          iconSize: [12, 12]
        })
      }).addTo(this.map);
    } else {
      this.marker.setLatLng(position);
      const icon = this.marker.getElement()?.querySelector('div');
      if (icon) {
        icon.style.transform = `rotate(${heading}deg)`;
      }
    }

    if (this.isTracking) {
      this.map.setView(position, this.map.getZoom(), { animate: true });
    }

    this.trajectory.push(position);
    this.trajectoryLine.setLatLngs(this.trajectory);
  }

  setGoal(lat, lon) {
    if (!this.map) return;

    if (this.goalMarker) {
      this.map.removeLayer(this.goalMarker);
    }

    this.goalMarker = L.marker([lat, lon], {
      icon: L.divIcon({
        className: 'map-point goal',
        html: '<div style="width:14px;height:14px;background:#ffb347;border-radius:50%;box-shadow:0 0 10px #ffb347;"></div>',
        iconSize: [14, 14]
      })
    }).addTo(this.map);
  }

  enableTracking() {
    this.isTracking = true;
  }

  disableTracking() {
    this.isTracking = false;
  }

  clearTrajectory() {
    this.trajectory = [];
    if (this.trajectoryLine) {
      this.trajectoryLine.setLatLngs([]);
    }
  }

  fitBounds() {
    if (this.trajectory.length > 0 && this.map) {
      const bounds = L.latLngBounds(this.trajectory);
      this.map.fitBounds(bounds, { padding: [50, 50] });
    }
  }

  destroy() {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }
}

window.MapController = MapController;
