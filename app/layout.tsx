import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "고충민원 의결서 초안 생성기",
  description:
    "신청원인·피신청인의 주장·사실관계를 넣어 국민권익위원회 고충민원 의결서 초안을 작성합니다.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
