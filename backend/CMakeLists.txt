cmake_minimum_required(VERSION 3.16)
project(adaptive_hybrid_memory_simulator CXX C)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_C_STANDARD 11)

if(MSVC)
    add_compile_options(/W4)
else()
    add_compile_options(-Wall -Wextra)
endif()

# Vendored SQLite amalgamation (no external dependency to install).
add_library(sqlite3 STATIC third_party/sqlite3/sqlite3.c)
target_include_directories(sqlite3 PUBLIC third_party/sqlite3)
if(UNIX)
    target_link_libraries(sqlite3 PUBLIC dl pthread)
endif()

add_library(sim_engine STATIC
    src/memory_manager.cpp
    src/translator.cpp
    src/replacement.cpp
    src/simulation.cpp
    src/workload.cpp
    src/database.cpp
    src/http_server.cpp
)
target_include_directories(sim_engine PUBLIC include)
target_link_libraries(sim_engine PUBLIC sqlite3)
if(WIN32)
    target_link_libraries(sim_engine PUBLIC ws2_32)
endif()
if(UNIX)
    target_link_libraries(sim_engine PUBLIC pthread)
endif()

add_executable(sim_server src/main.cpp)
target_link_libraries(sim_server PRIVATE sim_engine)

enable_testing()
add_executable(sim_tests tests/tests.cpp)
target_link_libraries(sim_tests PRIVATE sim_engine)
add_test(NAME sim_tests COMMAND sim_tests)
