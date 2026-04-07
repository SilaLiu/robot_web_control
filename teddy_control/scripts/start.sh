#!/bin/bash
# Teddy Control - 一键启动脚本

echo "=========================================="
echo "  Teddy Control - 农业机器人控制系统"
echo "=========================================="
echo ""

# 颜色定义
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 检查当前目录
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

echo -e "${YELLOW}项目目录: $SCRIPT_DIR${NC}"
echo ""

# 选择运行模式
echo "请选择运行模式："
echo "1) 本地测试（模拟模式）- 无需任何依赖"
echo "2) Node.js WebSocket 服务器 - 测试通信"
echo "3) ROS2 完整部署 - 需要 PIXHAWK 硬件"
echo ""
read -p "请输入选项 [1-3]: " choice

case $choice in
    1)
        echo ""
        echo -e "${GREEN}启动本地测试模式...${NC}"
        echo ""
        
        # 检查是否有浏览器
        if command -v open &> /dev/null; then
            echo "打开浏览器..."
            open web/index.html
            echo -e "${GREEN}✓ 浏览器已打开${NC}"
        else
            echo -e "${YELLOW}请手动打开 web/index.html${NC}"
        fi
        
        echo ""
        echo -e "${GREEN}测试模式已启动！${NC}"
        echo "功能："
        echo "  - 模拟遥测数据"
        echo "  - 地图和轨迹"
        echo "  - 任务规划"
        echo "  - 日志系统"
        echo ""
        echo "按 Ctrl+C 退出"
        ;;
        
    2)
        echo ""
        echo -e "${GREEN}启动 Node.js WebSocket 服务器...${NC}"
        echo ""
        
        # 检查 Node.js
        if ! command -v node &> /dev/null; then
            echo -e "${RED}✗ Node.js 未安装${NC}"
            echo "请安装 Node.js: https://nodejs.org/"
            exit 1
        fi
        
        echo -e "${GREEN}✓ Node.js 版本: $(node --version)${NC}"
        
        # 安装依赖
        if [ ! -d "frontend/node_modules" ]; then
            echo ""
            echo "安装依赖..."
            cd frontend && npm install && cd ..
        fi
        
        echo ""
        echo "启动服务器..."
        echo ""
        
        # 启动服务器
        cd frontend && node server.js &
        SERVER_PID=$!
        
        # 等待服务器启动
        sleep 2
        
        # 打开浏览器
        if command -v open &> /dev/null; then
            echo "打开浏览器..."
            open ../web/index.html
        fi
        
        echo ""
        echo -e "${GREEN}✓ WebSocket 服务器已启动${NC}"
        echo "  地址: ws://localhost:8080"
        echo "  PID: $SERVER_PID"
        echo ""
        echo "按 Ctrl+C 停止服务器"
        
        # 等待
        wait $SERVER_PID
        ;;
        
    3)
        echo ""
        echo -e "${GREEN}启动 ROS2 完整部署...${NC}"
        echo ""
        
        # 检查 ROS2
        if [ ! -f "/opt/ros/humble/setup.bash" ]; then
            echo -e "${RED}✗ ROS2 Humble 未安装${NC}"
            echo "请安装 ROS2: https://docs.ros.org/en/humble/"
            exit 1
        fi
        
        echo -e "${GREEN}✓ ROS2 Humble 已安装${NC}"
        
        # 加载 ROS2 环境
        source /opt/ros/humble/setup.bash
        echo -e "${GREEN}✓ ROS2 环境已加载${NC}"
        
        # 检查工作空间
        if [ ! -f "install/setup.bash" ] && [ ! -f "~/teddy_ws/install/setup.bash" ]; then
            echo ""
            echo -e "${YELLOW}工作空间未编译，开始编译...${NC}"
            
            # 编译
            colcon build --packages-select teddy_control
            
            if [ $? -ne 0 ]; then
                echo -e "${RED}✗ 编译失败${NC}"
                exit 1
            fi
            
            echo -e "${GREEN}✓ 编译成功${NC}"
        fi
        
        # 加载工作空间
        if [ -f "install/setup.bash" ]; then
            source install/setup.bash
        else
            source ~/teddy_ws/install/setup.bash
        fi
        echo -e "${GREEN}✓ 工作空间环境已加载${NC}"
        
        # 检查 MAVROS
        if ! ros2 pkg list | grep -q mavros; then
            echo ""
            echo -e "${YELLOW}✗ MAVROS 未安装${NC}"
            echo "安装命令: sudo apt install ros-humble-mavros ros-humble-mavros-extras"
            exit 1
        fi
        
        echo -e "${GREEN}✓ MAVROS 已安装${NC}"
        
        # 检查串口
        if [ ! -c "/dev/ttyACM0" ]; then
            echo ""
            echo -e "${YELLOW}⚠ 串口 /dev/ttyACM0 未找到${NC}"
            echo "请检查 PIXHAWK 连接"
            echo ""
            read -p "是否继续？[y/N]: " continue_choice
            if [ "$continue_choice" != "y" ] && [ "$continue_choice" != "Y" ]; then
                exit 1
            fi
        else
            echo -e "${GREEN}✓ 串口 /dev/ttyACM0 已连接${NC}"
        fi
        
        echo ""
        echo "=========================================="
        echo "启动 ROS2 节点..."
        echo "=========================================="
        echo ""
        
        # 启动 ROS2
        ros2 launch teddy_launch.py
        ;;
        
    *)
        echo -e "${RED}无效选项${NC}"
        exit 1
        ;;
esac
