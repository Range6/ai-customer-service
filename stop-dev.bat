@echo off
chcp 65001 >nul
title AI客服-一键停止
cd /d "%~dp0"

echo ================================================
echo    AI 智能客服系统 - 一键停止
echo ================================================
echo.

rem ---------- 1. 停止后端 (FastAPI / uvicorn) ----------
echo [1/3] 停止后端 (FastAPI @ 8000) ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'python.exe' -and $_.CommandLine -match 'uvicorn' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

rem ---------- 2. 停止前端 (Vite / node) ----------
echo [2/3] 停止前端 (Vite @ 5173) ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'vite' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

rem ---------- 3. 停止基础设施 (MySQL + Qdrant + Embedding) ----------
echo [3/3] 停止基础设施 (Docker Compose) ...
docker compose down

echo.
echo ================================================
echo    停止完成!
echo    - 后端 / 前端进程已关闭
echo    - 数据库与向量数据卷已保留，下次启动数据仍在
echo    如需连容器数据一并删除: docker compose down -v
echo ================================================
pause
