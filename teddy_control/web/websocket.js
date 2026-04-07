// WebSocket 通信模块
class RobotWebSocket {
  constructor(url, options = {}) {
    this.url = url;
    this.ws = null;
    this.reconnectInterval = options.reconnectInterval || 3000;
    this.maxReconnectAttempts = options.maxReconnectAttempts || 10;
    this.reconnectAttempts = 0;
    this.messageHandlers = new Map();
    this.isConnected = false;
    this.isManualClose = false;
  }

  connect() {
    try {
      this.ws = new WebSocket(this.url);
      this.isManualClose = false;

      this.ws.onopen = () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.emit('connected', { timestamp: new Date().toISOString() });
        console.log('[WebSocket] Connected');
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.emit('message', data);
          if (data.type && this.messageHandlers.has(data.type)) {
            this.messageHandlers.get(data.type).forEach(handler => handler(data));
          }
        } catch (error) {
          console.error('[WebSocket] Parse message error:', error);
          this.emit('message', { raw: event.data });
        }
      };

      this.ws.onclose = (event) => {
        this.isConnected = false;
        this.emit('disconnected', { code: event.code, reason: event.reason });
        console.log('[WebSocket] Disconnected:', event.code);
        
        if (!this.isManualClose && this.reconnectAttempts < this.maxReconnectAttempts) {
          setTimeout(() => {
            this.reconnectAttempts++;
            console.log(`[WebSocket] Reconnecting... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
            this.connect();
          }, this.reconnectInterval);
        }
      };

      this.ws.onerror = (error) => {
        this.emit('error', error);
        console.error('[WebSocket] Error:', error);
      };
    } catch (error) {
      console.error('[WebSocket] Connection failed:', error);
      setTimeout(() => {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++;
          this.connect();
        }
      }, this.reconnectInterval);
    }
  }

  send(type, data = {}) {
    if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
      const message = JSON.stringify({ type, ...data });
      this.ws.send(message);
      return true;
    }
    console.warn('[WebSocket] Not connected, cannot send:', type);
    return false;
  }

  on(eventType, handler) {
    if (!this.messageHandlers.has(eventType)) {
      this.messageHandlers.set(eventType, []);
    }
    this.messageHandlers.get(eventType).push(handler);
  }

  off(eventType, handler) {
    if (this.messageHandlers.has(eventType)) {
      const handlers = this.messageHandlers.get(eventType);
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  emit(eventType, data) {
    if (this.messageHandlers.has(eventType)) {
      this.messageHandlers.get(eventType).forEach(handler => handler(data));
    }
  }

  close() {
    this.isManualClose = true;
    if (this.ws) {
      this.ws.close();
    }
  }

  getStatus() {
    return {
      connected: this.isConnected,
      reconnectAttempts: this.reconnectAttempts,
      readyState: this.ws ? this.ws.readyState : -1
    };
  }
}

// 导出为全局可用
window.RobotWebSocket = RobotWebSocket;
