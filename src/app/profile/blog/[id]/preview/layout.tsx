import React from "react";

export const metadata = {
  title: "Предпросмотр поста | Админка | Пинхэд Студия",
  robots: { index: false, follow: false },
};

export default function AdminBlogPreviewLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
