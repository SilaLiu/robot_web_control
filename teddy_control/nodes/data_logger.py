#!/usr/bin/env python3
"""
数据记录和回放节点
记录所有传感器数据用于后续分析
"""

import rclpy
from rclpy.node import Node
from sensor_msgs.msg import NavSatFix, BatteryState, Imu
from nav_msgs.msg import Odometry
from mavros_msgs.msg import State
import json
import os
from datetime import datetime


class DataLogger(Node):
    """数据记录器"""
    
    def __init__(self):
        super().__init__('data_logger')
        
        # 配置
        self.declare_parameter('log_path', '/tmp/teddy_logs')
        self.declare_parameter('log_interval', 1.0)
        
        self.log_path = self.get_parameter('log_path').value
        self.log_interval = self.get_parameter('log_interval').value
        
        # 创建日志目录
        os.makedirs(self.log_path, exist_ok=True)
        
        # 日志文件
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        self.log_file = os.path.join(self.log_path, f'teddy_{timestamp}.jsonl')
        
        # 打开文件
        self.file_handle = open(self.log_file, 'w')
        
        # 订阅所有话题
        self.state_sub = self.create_subscription(
            State, '/mavros/state', self.log_state, 10)
        self.gps_sub = self.create_subscription(
            NavSatFix, '/mavros/global_position/global', self.log_gps, 10)
        self.battery_sub = self.create_subscription(
            BatteryState, '/mavros/battery', self.log_battery, 10)
        self.imu_sub = self.create_subscription(
            Imu, '/mavros/imu/data', self.log_imu, 10)
        self.odom_sub = self.create_subscription(
            Odometry, '/mavros/global_position/local', self.log_odom, 10)
        
        self.get_logger().info(f'数据记录器已启动: {self.log_file}')
    
    def log_data(self, topic_type, data):
        """记录数据到文件"""
        record = {
            'timestamp': self.get_clock().now().to_msg().sec,
            'topic': topic_type,
            'data': data
        }
        self.file_handle.write(json.dumps(record) + '\n')
        self.file_handle.flush()
    
    def log_state(self, msg):
        """记录飞控状态"""
        self.log_data('state', {
            'connected': msg.connected,
            'armed': msg.armed,
            'guided': msg.guided,
            'mode': msg.mode,
            'system_status': msg.system_status
        })
    
    def log_gps(self, msg):
        """记录 GPS 数据"""
        self.log_data('gps', {
            'latitude': msg.latitude,
            'longitude': msg.longitude,
            'altitude': msg.altitude,
            'status': msg.status.status
        })
    
    def log_battery(self, msg):
        """记录电池数据"""
        self.log_data('battery', {
            'voltage': msg.voltage,
            'current': msg.current,
            'percentage': msg.percentage,
            'design_capacity': msg.design_capacity,
            'remaining_capacity': msg.remaining_capacity
        })
    
    def log_imu(self, msg):
        """记录 IMU 数据"""
        self.log_data('imu', {
            'orientation': {
                'x': msg.orientation.x,
                'y': msg.orientation.y,
                'z': msg.orientation.z,
                'w': msg.orientation.w
            },
            'angular_velocity': {
                'x': msg.angular_velocity.x,
                'y': msg.angular_velocity.y,
                'z': msg.angular_velocity.z
            },
            'linear_acceleration': {
                'x': msg.linear_acceleration.x,
                'y': msg.linear_acceleration.y,
                'z': msg.linear_acceleration.z
            }
        })
    
    def log_odom(self, msg):
        """记录里程计数据"""
        self.log_data('odom', {
            'position': {
                'x': msg.pose.pose.position.x,
                'y': msg.pose.pose.position.y,
                'z': msg.pose.pose.position.z
            },
            'velocity': {
                'x': msg.twist.twist.linear.x,
                'y': msg.twist.twist.linear.y,
                'z': msg.twist.twist.linear.z
            }
        })
    
    def destroy_node(self):
        """清理资源"""
        if self.file_handle:
            self.file_handle.close()
        super().destroy_node()


def main(args=None):
    rclpy.init(args=args)
    node = DataLogger()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
