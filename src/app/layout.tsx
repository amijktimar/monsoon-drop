import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "মনসুন ড্রপ — ব্যাটল রয়্যাল",
  description: "প্লেন থেকে ঝাঁপ দিন, লুট করুন, শেষ পর্যন্ত টিকে থাকুন। ব্রাউজারে 3D ব্যাটল রয়্যাল।",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
<head>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8973376726388654" crossorigin="anonymous"></script>
<meta name="google-adsense-account" content="ca-pub-8973376726388654" />
</head>   <html lang="bn">
      <body className="bg-slate-950 text-white antialiased">{children}</body>
    </html>
  );
}
