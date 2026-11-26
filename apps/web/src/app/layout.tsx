import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "../components/AppShell";

export const metadata: Metadata = {
  title: "企业级知识工作台 · DataEase v3",
  description: "基于 MaxKB v2 高级智能体的企业级知识工作台：Raw 冻结、三段式 Wiki、三视图图谱与可溯源问答",
};

const THEME_BOOTSTRAP = `(function(){try{
var KEY="llmwiki-theme",SCHEMA="llmwiki-theme-schema",V="2",OK=["dark","tech","light"],t=null;
if(localStorage.getItem(SCHEMA)===V){t=localStorage.getItem(KEY);}
else{localStorage.setItem(SCHEMA,V);localStorage.setItem(KEY,"tech");t="tech";}
if(OK.indexOf(t)<0){t="tech";}
document.documentElement.dataset.theme=t;
}catch(e){document.documentElement.dataset.theme="tech";}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" data-theme="tech" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="min-h-screen antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
