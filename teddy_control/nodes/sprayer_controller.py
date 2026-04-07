#!/usr/bin/env python3
"""
喷洒控制器节点
控制农业机器人的喷洒系统
"""

import rclpy
from rclpy.node import Node
from std_msgs.msg import Bool, Float64
from sensor_msgs.msg import BatteryState


class SprayerController(Node):
    """喷洒系统控制器"""
    
    def __init__(self):
        super().__init__('sprayer_controller')
        
        # 参数
        self.declare_parameter('tank_capacity', 20.0)  # 升
        self.declare_parameter('flow_rate', 2.0)  # 升/分钟
        self.declare_parameter('spray_width', 3.0)  # 米
        
        self.tank_capacity = self.get_parameter('tank_capacity').value
        self.flow_rate = self.get_parameter('flow_rate').value
        self.spray_width = self.get_parameter('spray_width').value
        
        # 状态
        self.is_spraying = False
        self.current_flow_rate = 0.0
        self.tank_level = self.tank_capacity
        
        # 发布器
        self.status_pub = self.create_publisher(
            Float64, '/teddy/sprayer/status', 10)
        self.tank_level_pub = self.create_publisher(
            Float64, '/teddy/sprayer/tank_level', 10)
        
        # 订阅器
        self.control_sub = self.create_subscription(
            Bool, '/teddy/sprayer_control', self.control_callback, 10)
        self.battery_sub = self.create_subscription(
            BatteryState, '/mavros/battery', self.battery_callback, 10)
        
        # 定时器
        self.timer = self.create_timer(1.0, self.update_status)
        
        self.get_logger().info('喷洒控制器已启动')
    
    def control_callback(self, msg):
        """控制喷洒开关"""
        self.is_spraying = msg.data
        
        if self.is_spraying:
            if self.tank_level <= 0:
                self.get_logger().warn('药箱已空，无法喷洒')
                self.is_spraying = False
                return
            
            self.current_flow_rate = self.flow_rate
            self.get_logger().info(f'喷洒已开启，流量: {self.flow_rate} L/min')
        else:
            self.current_flow_rate = 0.0
            self.get_logger().info('喷洒已关闭')
    
    def battery_callback(self, msg):
        """电池状态回调"""
        # 如果电量过低，自动关闭喷洒
        if msg.percentage < 0.2 and self.is_spraying:
            self.get_logger().warn('电量过低，自动关闭喷洒')
            self.is_spraying = False
            self.current_flow_rate = 0.0
    
    def update_status(self):
        """更新状态"""
        # 计算药箱液位
        if self.is_spraying:
            consumption = self.current_flow_rate / 60.0  # 每秒消耗
            self.tank_level = max(0.0, self.tank_level - consumption)
            
            if self.tank_level <= 0:
                self.get_logger().warn('药箱已空')
                self.is_spraying = False
                self.current_flow_rate = 0.0
        
        # 发布状态
        self.status_pub.publish(Float64(data=float(self.is_spraying)))
        self.tank_level_pub.publish(Float64(data=self.tank_level))
    
    def set_flow_rate(self, rate):
        """设置流量"""
        if 0.5 <= rate <= 5.0:
            self.flow_rate = rate
            if self.is_spraying:
                self.current_flow_rate = rate
            self.get_logger().info(f'流量设置为: {rate} L/min')
            return True
        else:
            self.get_logger().error(f'流量超出范围: {rate}')
            return False
    
    def refill_tank(self, amount=None):
        """加药"""
        if amount is None:
            self.tank_level = self.tank_capacity
        else:
            self.tank_level = min(self.tank_capacity, self.tank_level + amount)
        self.get_logger().info(f'药箱已加注到 {self.tank_level:.1f} L')


def main(args=None):
    rclpy.init(args=args)
    node = SprayerController()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
