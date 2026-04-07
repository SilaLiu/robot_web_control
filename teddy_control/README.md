# Teddy Control - 农业机器人控制系统

## 📁 项目结构

```
teddy_ws/src/test/
├── README.md              # 本文件
├── start.sh               # 一键启动脚本
│
├── web/                   # Web 前端界面
│   ├── index.html         # 主页面
│   ├── style.css          # 样式表
│   ├── app.js             # 主程序
│   ├── websocket.js       # WebSocket 客户端
│   ├── telemetry.js       # 遥测数据管理
│   ├── logManager.js      # 日志管理
│   ├── mapController.js   # 地图控制
│   ├── missionPlanner.js  # 任务规划器
│   ├── fleetManager.js    # 多机器人管理
│   └── waypointManager.js # 航点管理
│
├── frontend/              # Node.js 前端服务器（测试用）
│   ├── server.js          # WebSocket 测试服务器
│   ├── package.json       # 依赖配置
│   └── node_modules/      # 依赖包
│
├── ros2/                  # ROS2 节点（实际部署用）
│   ├── mavros_bridge.py   # MAVROS 桥接节点
│   ├── mission_executor.py # 任务执行器
│   ├── sprayer_controller.py # 喷洒控制器
│   ├── data_logger.py     # 数据记录器
│   └── teddy_launch.py    # ROS2 启动文件
│
└── docs/                  # 文档
    ├── RUNNING.md         # 运行指南
    ├── ROS2_GUIDE.md      # ROS2 集成指南
    └── MISSION_GUIDE.md   # 任务规划指南
```

## 🚀 快速开始

### 1️⃣ 本地测试（推荐新手）

```bash
# 方式 A：使用启动脚本
./start.sh
# 选择 1

# 方式 B：手动打开
open web/index.html
```

**无需任何依赖，立即体验！**

---

### 2️⃣ WebSocket 测试

```bash
cd frontend
npm install      # 首次运行
node server.js   # 启动服务器

# 然后打开浏览器
open ../web/index.html
```

---

### 3️⃣ ROS2 完整部署

```bash
# 在机器人上执行
cd ros2
ros2 launch teddy_launch.py

# 在本地打开 Web
open ../web/index.html
```

---

## 🎯 主要功能

- ✅ **实时遥测** - 速度、RPM、电池、温度等
- ✅ **地图定位** - GPS 位置和轨迹回放
- ✅ **任务规划** - Mission Planner 风格航点编辑
- ✅ **数据图表** - 历史数据可视化
- ✅ **用户系统** - 登录认证和会话管理
- ✅ **多机器人** - 管理和切换多个机器人
- ✅ **ROS2 集成** - MAVROS 完整支持

## 📖 文档

- [运行指南](docs/RUNNING.md) - 详细的部署说明
- [ROS2 指南](docs/ROS2_GUIDE.md) - ROS2 集成教程
- [任务规划](docs/MISSION_GUIDE.md) - 任务编辑器使用指南

## 🔧 技术栈

**前端：** HTML/CSS/JavaScript + Leaflet + Chart.js
**后端：** Node.js (测试) / ROS2 + MAVROS (生产)
**飞控：** PIXHAWK CubeOrange

## 📝 默认账户

用户名：`admin`
密码：`admin`

---

**开始使用：** `./start.sh` 或查看 [运行指南](docs/RUNNING.md)
