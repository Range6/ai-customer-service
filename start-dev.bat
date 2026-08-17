@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title AI客服-快速启动
cd /d "%~dp0"

echo ================================================
echo    AI 智能客服系统 - 一键启动（快捷版）
echo    适用于已完成部署的环境，跳过依赖安装，
echo    已在运行的服务会自动跳过，可重复执行。
echo ================================================
echo.

rem ---------- 1. 基础设施 (MySQL + Qdrant + Embedding) ----------
echo [1/3] 检查基础设施 ...
docker compose up -d >nul 2>&1
echo [完成] 基础设施就绪（已在运行则跳过）。

rem ---------- 2. 后端 (FastAPI @ 8000) ----------
echo [2/3] 检查后端 ...
netstat -an | findstr ":8000" | findstr "LISTENING" >nul
if errorlevel 1 (
    start "AI客服-后端" cmd /k "cd /d %~dp0backend && uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"
    echo [完成] 后端已启动。
) else (
    echo [完成] 后端已在运行，跳过。
)

rem ---------- 3. 前端 (Vite @ 5173) ----------
echo [3/3] 检查前端 ...
netstat -an | findstr ":5173" | findstr "LISTENING" >nul
if errorlevel 1 (
    start "AI客服-前端" cmd /k "cd /d %~dp0frontend && npm run dev"
    echo [完成] 前端已启动。
) else (
    echo [完成] 前端已在运行，跳过。
)

rem ---------- 4. 打开浏览器 ----------
timeout /t 2 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo ================================================
echo    启动完成!
echo    前端页面:   http://localhost:5173
echo    后端接口:   http://localhost:8000
echo    Swagger:    http://localhost:8000/docs
echo    停止服务:   双击 stop-dev.bat
echo ================================================
pause
