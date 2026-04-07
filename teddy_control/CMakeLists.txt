cmake_minimum_required(VERSION 3.8)
project(teddy_control)

if(CMAKE_COMPILER_IS_GNUCXX OR CMAKE_CXX_COMPILER_ID MATCHES "Clang")
  add_compile_options(-Wall -Wextra -Wpedantic)
endif()

# 查找依赖
find_package(ament_cmake REQUIRED)
find_package(ament_cmake_python REQUIRED)
find_package(rclpy REQUIRED)

# 安装 Python 节点
ament_python_install_package(${PROJECT_NAME})

# 安装节点
install(PROGRAMS
  nodes/mavros_bridge.py
  nodes/mission_executor.py
  nodes/sprayer_controller.py
  nodes/data_logger.py
  DESTINATION lib/${PROJECT_NAME}
)

# 安装启动文件
install(DIRECTORY
  launch
  config
  DESTINATION share/${PROJECT_NAME}
)

# 安装 Web 界面（作为资源）
install(DIRECTORY
  web
  DESTINATION share/${PROJECT_NAME}
)

# 安装脚本
install(PROGRAMS
  scripts/start_web_server.sh
  scripts/open_web_interface.sh
  DESTINATION lib/${PROJECT_NAME}
)

ament_package()
