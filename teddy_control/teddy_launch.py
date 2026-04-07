"""
ROS2 启动文件 - Teddy Control
启动所有需要的节点
"""

from launch import LaunchDescription
from launch_ros.actions import Node
from launch.actions import DeclareLaunchArgument, IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration, PathJoinSubstitution
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    """生成启动描述"""
    
    # 声明参数
    namespace = DeclareLaunchArgument(
        'namespace',
        default_value='teddy',
        description='Namespace for all nodes'
    )
    
    fcu_url = DeclareLaunchArgument(
        'fcu_url',
        default_value='/dev/ttyACM0:57600',
        description='FCU connection URL'
    )
    
    gcs_url = DeclareLaunchArgument(
        'gcs_url',
        default_value='udp://@192.168.1.100',
        description='GCS connection URL'
    )
    
    # MAVROS 节点
    mavros_node = Node(
        package='mavros',
        executable='mavros_node',
        namespace=LaunchConfiguration('namespace'),
        parameters=[{
            'fcu_url': LaunchConfiguration('fcu_url'),
            'gcs_url': LaunchConfiguration('gcs_url'),
            'target_system_id': 1,
            'target_component_id': 1,
            'startup_px4_usb_quirk': True,
        }],
        remappings=[
            ('/mavros/global_position/global', '/teddy/gps'),
            ('/mavros/state', '/teddy/state'),
            ('/mavros/battery', '/teddy/battery'),
        ],
        output='screen'
    )
    
    # MAVROS Bridge 节点
    bridge_node = Node(
        package='teddy_control',
        executable='mavros_bridge',
        namespace=LaunchConfiguration('namespace'),
        output='screen',
        parameters=[{
            'websocket_port': 9090,
            'websocket_host': '0.0.0.0',
        }]
    )
    
    # 任务执行器节点
    executor_node = Node(
        package='teddy_control',
        executable='mission_executor',
        namespace=LaunchConfiguration('namespace'),
        output='screen'
    )
    
    # 农业喷洒控制器
    sprayer_node = Node(
        package='teddy_control',
        executable='sprayer_controller',
        namespace=LaunchConfiguration('namespace'),
        output='screen'
    )
    
    # 数据记录节点
    data_logger_node = Node(
        package='teddy_control',
        executable='data_logger',
        namespace=LaunchConfiguration('namespace'),
        output='screen',
        parameters=[{
            'log_path': '/tmp/teddy_logs',
            'log_interval': 1.0,
        }]
    )
    
    return LaunchDescription([
        namespace,
        fcu_url,
        gcs_url,
        mavros_node,
        bridge_node,
        executor_node,
        sprayer_node,
        data_logger_node,
    ])
