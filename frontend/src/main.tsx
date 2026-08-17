import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css"; // 全局样式（Tailwind + 自定义动画/滚动条）

// 应用入口：React 18 挂载到 #root，StrictMode 用于开发期双重渲染以暴露副作用
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
