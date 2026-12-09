import "./globals.css";
export const metadata = {
  title: "物料编码系统",
  description: "物料分类、编码生成与记录管理",
};
// 所有页面共用文档语言和全局样式，登录页与工作台的访问控制由各自页面负责。
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
