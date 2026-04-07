#!/usr/bin/env python3
"""
任务执行器 - 使用 ROS2 动作系统
支持复杂的多步骤任务执行
"""

import rclpy
from rclpy.node import Node
from rclpy.action import ActionServer, CancelResponse, GoalResponse
from rclpy.action.server import ServerGoalHandle
from rclpy.duration import Duration

from action_msgs.msg import GoalStatus
from builtin_interfaces.msg import Duration as DurationMsg

import time
import math


class TeddyMissionAction(Node):
    """任务执行动作服务器"""
    
    _action_name = 'execute_mission'
    
    def __init__(self):
        super().__init__('mission_action_server')
        
        # 创建动作服务器
        self._action_server = ActionServer(
            self,
            self._get_action_type(),
            self._action_name,
            self.execute_callback,
            goal_callback=self.goal_callback,
            cancel_callback=self.cancel_callback
        )
        
        self.is_executing = False
        self.current_step = 0
        self.total_steps = 0
        
        self.get_logger().info('Mission Action Server 已启动')
    
    def _get_action_type(self):
        """获取动作类型（动态创建）"""
        from rclpy.action import ActionBase
        from builtin_interfaces.msg import Duration
        
        class ExecuteMissionAction(ActionBase):
            """执行任务动作"""
            
            class Goal:
                __slots__ = ['mission_items', 'max_altitude', 'speed']
                
                def __init__(self):
                    self.mission_items = []  # 任务项列表
                    self.max_altitude = 30.0  # 最大高度
                    self.speed = 5.0  # 速度 (m/s)
            
            class Result:
                __slots__ = ['success', 'completed_steps', 'total_steps', 'message']
                
                def __init__(self):
                    self.success = False
                    self.completed_steps = 0
                    self.total_steps = 0
                    self.message = ''
            
            class Feedback:
                __slots__ = ['current_step', 'total_steps', 'progress', 'current_item', 'status']
                
                def __init__(self):
                    self.current_step = 0
                    self.total_steps = 0
                    self.progress = 0.0
                    self.current_item = ''
                    self.status = ''
            
            impl = None
        
        return ExecuteMissionAction
    
    def goal_callback(self, goal_request):
        """目标请求回调"""
        # 验证请求
        if not goal_request.mission_items:
            self.get_logger().warn('任务项为空，拒绝')
            return GoalResponse.REJECT
        
        self.get_logger().info(f'收到新任务请求，共 {len(goal_request.mission_items)} 个任务项')
        return GoalResponse.ACCEPT
    
    def cancel_callback(self, goal_handle):
        """取消请求回调"""
        self.get_logger().info('收到取消任务请求')
        return CancelResponse.ACCEPT
    
    async def execute_callback(self, goal_handle):
        """执行任务回调"""
        self.get_logger().info('开始执行任务')
        self.is_executing = True
        
        feedback = self._get_action_type().Feedback()
        result = self._get_action_type().Result()
        
        mission_items = goal_handle.request.mission_items
        self.total_steps = len(mission_items)
        feedback.total_steps = self.total_steps
        
        # 执行每个任务项
        for i, item in enumerate(mission_items):
            # 检查是否被取消
            if goal_handle.is_cancel_requested:
                goal_handle.canceled()
                result.success = False
                result.completed_steps = i
                result.message = '任务已取消'
                self.get_logger().info('任务已取消')
                return result
            
            # 更新进度
            self.current_step = i + 1
            feedback.current_step = i + 1
            feedback.progress = (i + 1) / self.total_steps * 100
            feedback.current_item = str(item)
            feedback.status = '执行中'
            
            goal_handle.publish_feedback(feedback)
            
            # 执行具体命令
            success = await self._execute_mission_item(item)
            
            if not success:
                goal_handle.abort()
                result.success = False
                result.completed_steps = i
                result.message = f'任务项 {i} 执行失败'
                self.is_executing = False
                return result
        
        # 任务完成
        goal_handle.succeed()
        result.success = True
        result.completed_steps = self.total_steps
        result.total_steps = self.total_steps
        result.message = '任务执行完成'
        
        self.is_executing = False
        self.get_logger().info('任务执行完成')
        
        return result
    
    async def _execute_mission_item(self, item):
        """执行单个任务项"""
        command = item.get('command', 0)
        self.get_logger().info(f'执行任务项: {command}')
        
        # 根据命令类型执行
        if command == 22:  # NAV_TAKEOFF
            return await self._execute_takeoff(item)
        elif command == 16 or command == 82:  # NAV_WAYPOINT
            return await self._execute_waypoint(item)
        elif command == 21:  # NAV_LAND
            return await self._execute_land(item)
        elif command == 20:  # NAV_RETURN_TO_LAUNCH
            return await self._execute_rtl(item)
        elif command == 19:  # NAV_LOITER_TIME
            return await self._execute_loiter(item)
        elif command == 210:  # DO_SPRAYER
            return await self._execute_sprayer(item)
        else:
            self.get_logger().warn(f'不支持的命令: {command}')
            return True  # 跳过未知命令
    
    async def _execute_takeoff(self, item):
        """执行起飞"""
        altitude = item.get('z_alt', 15.0)
        self.get_logger().info(f'起飞到 {altitude}m')
        # 调用 MAVROS takeoff 服务
        # 这里简化处理，实际应该调用服务
        await self._sleep(2.0)  # 模拟
        return True
    
    async def _execute_waypoint(self, item):
        """执行航点"""
        lat = item.get('x_lat', 0)
        lon = item.get('y_long', 0)
        alt = item.get('z_alt', 10)
        self.get_logger().info(f'飞往航点: ({lat}, {lon}, {alt})')
        # 调用 MAVROS setpoint 服务
        await self._sleep(1.0)  # 模拟
        return True
    
    async def _execute_land(self, item):
        """执行降落"""
        self.get_logger().info('开始降落')
        await self._sleep(2.0)
        return True
    
    async def _execute_rtl(self, item):
        """执行返航"""
        self.get_logger().info('开始返航')
        await self._sleep(1.0)
        return True
    
    async def _execute_loiter(self, item):
        """执行停留"""
        time_sec = item.get('param1', 10)
        self.get_logger().info(f'停留 {time_sec} 秒')
        await self._sleep(min(time_sec, 3.0))  # 最多等待3秒
        return True
    
    async def _execute_sprayer(self, item):
        """执行喷洒"""
        on_off = item.get('param1', 1) == 1
        self.get_logger().info(f'喷洒器 {"开启" if on_off else "关闭"}')
        # 发布到 /teddy/sprayer_control 话题
        await self._sleep(0.5)
        return True
    
    async def _sleep(self, seconds):
        """异步等待"""
        await rclpy.task.Future().result(timeout_sec=seconds)


def main(args=None):
    rclpy.init(args=args)
    node = TeddyMissionAction()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
