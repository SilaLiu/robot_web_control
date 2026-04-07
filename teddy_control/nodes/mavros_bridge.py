#!/usr/bin/env python3
"""
ROS2 MAVROS Bridge Node - Teddy Control
连接 Web 界面与 PIXHAWK CubeOrange 通过 MAVROS
"""

import rclpy
from rclpy.node import Node
from rclpy.qos import QoSProfile, ReliabilityPolicy, HistoryPolicy

# ROS2 标准消息
from std_msgs.msg import Bool, Float64, String, Int32
from geometry_msgs.msg import PoseStamped, TwistStamped, Point
from sensor_msgs.msg import BatteryState, NavSatFix, Imu
from nav_msgs.msg import Odometry, Path
from mavros_msgs.msg import State, HomePosition, RCIn
from mavros_msgs.srv import CommandBool, CommandTOL, WaypointPush, WaypointClear, WaypointSetCurrent, CommandLong
from mavros_msgs.srv import ParamGet, ParamSet
from mavros_msgs.msg import Waypoint, WaypointList
from action_msgs.msg import GoalStatus

import json
import asyncio
from threading import Thread


class MAVROSBridge(Node):
    """MAVROS 桥接节点 - 连接 WebSocket 和 MAVROS"""
    
    def __init__(self):
        super().__init__('mavros_bridge')
        
        # QoS 配置
        self.qos = QoSProfile(
            reliability=ReliabilityPolicy.RELIABLE,
            history=HistoryPolicy.KEEP_LAST,
            depth=10
        )
        
        # 状态变量
        self.current_state = State()
        self.current_position = NavSatFix()
        self.current_battery = BatteryState()
        self.current_home = HomePosition()
        self.current_odom = Odometry()
        
        # 初始化发布器
        self._init_publishers()
        
        # 初始化订阅器
        self._init_subscribers()
        
        # 初始化客户端
        self._init_clients()
        
        # WebSocket 服务器
        self.ws_server = None
        self.clients = set()
        
        # 定时器 - 发布状态到 WebSocket
        self.status_timer = self.create_timer(1.0, self.publish_status_to_ws)
        
        self.get_logger().info('MAVROS Bridge Node 已启动')
    
    def _init_publishers(self):
        """初始化 ROS2 发布器"""
        # 控制指令发布
        self.cmd_vel_pub = self.create_publisher(TwistStamped, '/mavros/setpoint_velocity/cmd_vel', 10)
        self.cmd_pos_pub = self.create_publisher(PoseStamped, '/mavros/setpoint_position/local', 10)
        self.cmd_raw_pub = self.create_publisher(Float64, '/mavros/setpoint_raw/throttle', 10)
        
        # 自定义话题（农业机器人）
        self.sprayer_pub = self.create_publisher(Bool, '/teddy/sprayer_control', 10)
        self.mission_progress_pub = self.create_publisher(Float64, '/teddy/mission_progress', 10)
        
    def _init_subscribers(self):
        """初始化 ROS2 订阅器"""
        # 飞控状态
        self.state_sub = self.create_subscription(
            State, '/mavros/state', self.state_callback, 10)
        
        # GPS 位置
        self.global_pos_sub = self.create_subscription(
            NavSatFix, '/mavros/global_position/global', self.position_callback, 10)
        
        # 电池状态
        self.battery_sub = self.create_subscription(
            BatteryState, '/mavros/battery', self.battery_callback, 10)
        
        # Home 点
        self.home_sub = self.create_subscription(
            HomePosition, '/mavros/home_position/home', self.home_callback, 10)
        
        # 里程计
        self.odom_sub = self.create_subscription(
            Odometry, '/mavros/global_position/local', self.odom_callback, 10)
        
        # 航点列表
        self.waypoints_sub = self.create_subscription(
            WaypointList, '/mavros/mission/waypoints', self.waypoints_callback, 10)
        
        # 遥控器输入
        self.rc_sub = self.create_subscription(
            RCIn, '/mavros/rc/in', self.rc_callback, 10)
        
    def _init_clients(self):
        """初始化 ROS2 服务客户端"""
        # 解锁飞控
        self.arming_client = self.create_client(CommandBool, '/mavros/cmd/arming')
        while not self.arming_client.wait_for_service(timeout_sec=1.0):
            self.get_logger().info('等待 /mavros/cmd/arming 服务...')
        
        # 起飞降落
        self.takeoff_client = self.create_client(CommandTOL, '/mavros/cmd/takeoff')
        while not self.takeoff_client.wait_for_service(timeout_sec=1.0):
            self.get_logger().info('等待 /mavros/cmd/takeoff 服务...')
        
        # 任务上传
        self.waypoint_push_client = self.create_client(WaypointPush, '/mavros/mission/push')
        while not self.waypoint_push_client.wait_for_service(timeout_sec=1.0):
            self.get_logger().info('等待 /mavros/mission/push 服务...')
        
        # 任务清除
        self.waypoint_clear_client = self.create_client(WaypointClear, '/mavros/mission/clear')
        
        # 设置当前航点
        self.waypoint_set_current_client = self.create_client(WaypointSetCurrent, '/mavros/mission/set_current')
        
        # 通用命令
        self.command_long_client = self.create_client(CommandLong, '/mavros/cmd/command')
        
        # 参数获取/设置
        self.param_get_client = self.create_client(ParamGet, '/mavros/param/get')
        self.param_set_client = self.create_client(ParamSet, '/mavros/param/set')
        
    # ========== 回调函数 ==========
    
    def state_callback(self, msg):
        """飞控状态回调"""
        self.current_state = msg
        # 发布状态到 WebSocket
        self.emit_ws('state_update', {
            'connected': msg.connected,
            'armed': msg.armed,
            'guided': msg.guided,
            'mode': msg.mode,
            'system_status': msg.system_status
        })
    
    def position_callback(self, msg):
        """GPS 位置回调"""
        self.current_position = msg
        # 发布位置到 WebSocket
        self.emit_ws('position_update', {
            'lat': msg.latitude,
            'lon': msg.longitude,
            'alt': msg.altitude,
            'satellites': 0  # 可以从其他话题获取
        })
    
    def battery_callback(self, msg):
        """电池状态回调"""
        self.current_battery = msg
        self.emit_ws('battery_update', {
            'voltage': msg.voltage,
            'current': msg.current,
            'percentage': msg.percentage * 100 if msg.percentage > 0 else 0
        })
    
    def home_callback(self, msg):
        """Home 点回调"""
        self.current_home = msg
        self.emit_ws('home_update', {
            'lat': msg.geo.latitude,
            'lon': msg.geo.longitude,
            'alt': msg.geo.altitude
        })
    
    def odom_callback(self, msg):
        """里程计回调"""
        self.current_odom = msg
        # 发布速度和姿态
        self.emit_ws('odom_update', {
            'vx': msg.twist.twist.linear.x,
            'vy': msg.twist.twist.linear.y,
            'vz': msg.twist.twist.linear.z,
            'roll': msg.pose.pose.orientation.x,
            'pitch': msg.pose.pose.orientation.y,
            'yaw': msg.pose.pose.orientation.z
        })
    
    def waypoints_callback(self, msg):
        """航点列表回调"""
        self.emit_ws('waypoints_update', {
            'count': len(msg.waypoints),
            'current_seq': msg.current_seq,
            'waypoints': [
                {
                    'seq': wp.seq,
                    'frame': wp.frame,
                    'command': wp.command,
                    'param1': wp.param1,
                    'param2': wp.param2,
                    'param3': wp.param3,
                    'param4': wp.param4,
                    'x_lat': wp.x_lat,
                    'y_long': wp.y_long,
                    'z_alt': wp.z_alt,
                    'autocontinue': wp.autocontinue
                }
                for wp in msg.waypoints
            ]
        })
    
    def rc_callback(self, msg):
        """遥控器输入回调"""
        if len(msg.channels) >= 4:
            self.emit_ws('rc_update', {
                'roll': msg.channels[0],
                'pitch': msg.channels[1],
                'throttle': msg.channels[2],
                'yaw': msg.channels[3]
            })
    
    # ========== 服务调用 ==========
    
    async def arm(self, arm=True):
        """解锁/上锁飞控"""
        req = CommandBool.Request()
        req.value = arm
        future = self.arming_client.call_async(req)
        result = await future
        if result.success:
            self.get_logger().info('飞控已解锁' if arm else '飞控已上锁')
        else:
            self.get_logger().error('解锁失败' if arm else '上锁失败')
        return result.success
    
    async def takeoff(self, altitude=15.0):
        """起飞"""
        req = CommandTOL.Request()
        req.altitude = altitude
        req.min_pitch = 0.0
        req.yaw = 0.0
        req.latitude = self.current_position.latitude
        req.longitude = self.current_position.longitude
        
        future = self.takeoff_client.call_async(req)
        result = await future
        
        if result.success:
            self.get_logger().info(f'起飞成功，高度: {altitude}m')
        else:
            self.get_logger().error('起飞失败')
        return result.success
    
    async def land(self):
        """降落"""
        req = CommandTOL.Request()
        req.altitude = 0.0
        future = self.takeoff_client.call_async(req)  # 使用 takeoff 服务降落
        result = await future
        return result.success
    
    async def upload_mission(self, mission_items):
        """上传任务到飞控"""
        # 转换为 MAVROS Waypoint 消息
        waypoints = []
        for item in mission_items:
            wp = Waypoint()
            wp.seq = item['seq']
            wp.frame = item['frame']
            wp.command = item['command']
            wp.param1 = item['param1']
            wp.param2 = item['param2']
            wp.param3 = item['param3']
            wp.param4 = item['param4']
            wp.x_lat = item['x']
            wp.y_long = item['y']
            wp.z_alt = item['z']
            wp.autocontinue = item['autocontinue']
            wp.is_current = (item['seq'] == 0)
            waypoints.append(wp)
        
        # 清除现有任务
        clear_req = WaypointClear.Request()
        await self.waypoint_clear_client.call_async(clear_req)
        
        # 上传新任务
        push_req = WaypointPush.Request()
        push_req.start_index = 0
        push_req.waypoints = waypoints
        
        future = self.waypoint_push_client.call_async(push_req)
        result = await future
        
        if result.success:
            self.get_logger().info(f'任务上传成功，共 {len(waypoints)} 个航点')
        else:
            self.get_logger().error('任务上传失败')
        
        return result.success
    
    async def set_current_waypoint(self, seq):
        """设置当前执行的航点"""
        req = WaypointSetCurrent.Request()
        req.wp_seq = seq
        future = self.waypoint_set_current_client.call_async(req)
        result = await future
        return result.success
    
    async def set_mode(self, mode='AUTO.MISSION'):
        """设置飞控模式"""
        # 使用 MAV_CMD_DO_SET_MODE
        from mavros_msgs.msg import Mavlink
        from std_msgs.msg import UInt16
        
        # 发布到 /mavros/set_mode 话题
        mode_pub = self.create_publisher(String, '/mavros/set_mode_raw', 10)
        mode_msg = String()
        mode_msg.data = mode
        mode_pub.publish(mode_msg)
        
        self.get_logger().info(f'设置飞控模式: {mode}')
        return True
    
    async def sprayer_control(self, on_off=True):
        """控制喷洒器"""
        msg = Bool()
        msg.data = on_off
        self.sprayer_pub.publish(msg)
        self.get_logger().info(f'喷洒器 {"开启" if on_off else "关闭"}')
    
    async def set_parameter(self, param_id, value, param_type=2):
        """设置飞控参数"""
        req = ParamSet.Request()
        req.param_id = param_id
        req.value.integer = int(value) if param_type == 2 else 0
        req.value.real = float(value) if param_type == 9 else 0.0
        req.param_type = param_type  # 2=INT32, 9=FLOAT
        
        future = self.param_set_client.call_async(req)
        result = await future
        return result.success
    
    async def get_parameter(self, param_id):
        """获取飞控参数"""
        req = ParamGet.Request()
        req.param_id = param_id
        
        future = self.param_get_client.call_async(req)
        result = await future
        return result.value
    
    # ========== WebSocket 集成 ==========
    
    def emit_ws(self, event_type, data):
        """发送数据到 WebSocket 客户端"""
        message = json.dumps({
            'type': event_type,
            **data,
            'timestamp': self.get_clock().now().to_msg().sec
        })
        # 这里会通过 WebSocket 发送到前端
        # 实际实现在 WebSocket server 中
        pass
    
    def publish_status_to_ws(self):
        """定时发布状态到 WebSocket"""
        status = {
            'state': {
                'connected': self.current_state.connected,
                'armed': self.current_state.armed,
                'guided': self.current_state.guided,
                'mode': self.current_state.mode
            },
            'position': {
                'lat': self.current_position.latitude,
                'lon': self.current_position.longitude,
                'alt': self.current_position.altitude
            },
            'battery': {
                'voltage': self.current_battery.voltage,
                'percentage': self.current_battery.percentage * 100
            }
        }
        self.emit_ws('status', status)


class WebSocketServer:
    """WebSocket 服务器 - 连接 Web 界面和 ROS2"""
    
    def __init__(self, bridge_node, host='0.0.0.0', port=9090):
        self.bridge = bridge_node
        self.host = host
        self.port = port
        
    async def start(self):
        """启动 WebSocket 服务器"""
        from aiohttp import web
        import asyncio
        
        app = web.Application()
        app.router.add_get('/ws', self.websocket_handler)
        
        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, self.host, self.port)
        await site.start()
        
        self.bridge.get_logger().info(f'WebSocket 服务器启动: ws://{self.host}:{self.port}')
        
        # 保持运行
        while True:
            await asyncio.sleep(3600)
    
    async def websocket_handler(self, request):
        """处理 WebSocket 连接"""
        ws = web.WebSocketResponse()
        await ws.prepare(request)
        
        self.bridge.get_logger().info('Web 客户端已连接')
        
        async for msg in ws:
            if msg.type == aiohttp.WSMsgType.TEXT:
                try:
                    data = json.loads(msg.data)
                    await self.handle_message(data, ws)
                except json.JSONDecodeError:
                    await ws.send_str(json.dumps({'type': 'error', 'message': 'JSON 解析失败'}))
            elif msg.type == aiohttp.WSMsgType.ERROR:
                self.bridge.get_logger().error(f'WebSocket 错误: {ws.exception()}')
        
        self.bridge.get_logger().info('Web 客户端已断开')
        return ws
    
    async def handle_message(self, data, ws):
        """处理来自 WebSocket 的消息"""
        msg_type = data.get('type')
        
        if msg_type == 'arm':
            success = await self.bridge.arm(data.get('arm', True))
            await ws.send_str(json.dumps({'type': 'arm_result', 'success': success}))
        
        elif msg_type == 'takeoff':
            success = await self.bridge.takeoff(data.get('altitude', 15.0))
            await ws.send_str(json.dumps({'type': 'takeoff_result', 'success': success}))
        
        elif msg_type == 'land':
            success = await self.bridge.land()
            await ws.send_str(json.dumps({'type': 'land_result', 'success': success}))
        
        elif msg_type == 'mission_upload':
            success = await self.bridge.upload_mission(data.get('items', []))
            await ws.send_str(json.dumps({'type': 'mission_upload_result', 'success': success}))
        
        elif msg_type == 'set_mode':
            success = await self.bridge.set_mode(data.get('mode', 'AUTO.MISSION'))
            await ws.send_str(json.dumps({'type': 'set_mode_result', 'success': success}))
        
        elif msg_type == 'sprayer':
            await self.bridge.sprayer_control(data.get('on', True))
            await ws.send_str(json.dumps({'type': 'sprayer_result', 'success': True}))
        
        elif msg_type == 'set_parameter':
            success = await self.bridge.set_parameter(
                data.get('param_id'),
                data.get('value'),
                data.get('param_type', 9)
            )
            await ws.send_str(json.dumps({'type': 'set_parameter_result', 'success': success}))
        
        elif msg_type == 'get_parameter':
            value = await self.bridge.get_parameter(data.get('param_id'))
            await ws.send_str(json.dumps({
                'type': 'get_parameter_result',
                'param_id': data.get('param_id'),
                'value': value
            }))
        
        elif msg_type == 'command':
            # 通用命令
            action = data.get('action')
            if action == 'Start Route':
                await self.bridge.set_mode('AUTO.MISSION')
            elif action == 'Pause':
                await self.bridge.set_mode('HOLD')
            elif action == 'Return Home':
                await self.bridge.set_mode('AUTO.RTL')
            
            await ws.send_str(json.dumps({'type': 'command_result', 'action': action}))


def main(args=None):
    """主函数"""
    rclpy.init(args=args)
    bridge = MAVROSBridge()
    
    # 在单独的线程中运行 WebSocket 服务器
    ws_server = WebSocketServer(bridge)
    
    # 启动 ROS2 spin
    executor = rclpy.executors.MultiThreadedExecutor()
    executor.add_node(bridge)
    
    # 启动线程
    spin_thread = Thread(target=executor.spin)
    spin_thread.start()
    
    # 运行 WebSocket 服务器
    try:
        import asyncio
        asyncio.run(ws_server.start())
    except KeyboardInterrupt:
        bridge.get_logger().info('正在关闭...')
    finally:
        executor.shutdown()
        bridge.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
