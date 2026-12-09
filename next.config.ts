import type { NextConfig } from "next";

// 隐藏开发模式下的空闲指示器，便于对照原型检查页面布局。
const config: NextConfig = { devIndicators: false };
export default config;
