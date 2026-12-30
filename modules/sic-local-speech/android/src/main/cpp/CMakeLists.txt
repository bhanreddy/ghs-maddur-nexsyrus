cmake_minimum_required(VERSION 3.22)
project(sic_whisper LANGUAGES C CXX)

include(FetchContent)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_CCACHE OFF CACHE BOOL "" FORCE)
# Retain debug symbols without running on-device inference on unoptimized kernels.
add_compile_options($<$<CONFIG:Debug>:-O2>)
FetchContent_Declare(whisper_src
  URL https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/refs/tags/v1.9.6
  URL_HASH SHA256=7ab15dc88022d2425ad94dcffd8abbf1b6d7018089b4e48d6b40780738e0b445
)
FetchContent_MakeAvailable(whisper_src)

add_library(sic_whisper SHARED whisper_jni.cpp)
target_compile_features(sic_whisper PRIVATE cxx_std_17)
target_link_options(sic_whisper PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(sic_whisper PRIVATE whisper)
