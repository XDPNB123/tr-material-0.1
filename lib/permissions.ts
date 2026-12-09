// 键名同时对应 User 表字段和接口权限参数，中文值用于权限表和账号菜单。
export const permissions = {
  canView: "查看",
  canCreate: "新增",
  canEdit: "修改",
  canDelete: "删除",
} as const;
export type Permission = keyof typeof permissions;
export type Account = {
  id: string;
  username: string;
  isAdmin: boolean;
} & Record<Permission, boolean>;
// 页面只需要身份和权限，查询时显式选择字段，避免向前端返回密码摘要。
export const accountFields = {
  id: true,
  username: true,
  isAdmin: true,
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: true,
} as const;
