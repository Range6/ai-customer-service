import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // 0.0.0.0 = 监听所有网卡，允许手机等局域网设备访问（需配合防火墙放行 5173 端口）
    host: "0.0.0.0",
    port: 5173,
    // 手机用局域网 IP 访问时，Host 头不是 localhost，必须放行
    allowedHosts: true,
    proxy: {
      // 开发环境前端请求 /api 开头的接口，转发到后端 FastAPI（8000）
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
