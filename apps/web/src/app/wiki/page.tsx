import { Suspense } from "react";
import { WikiView } from "../../components/WikiView";

export default function WikiPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">正在加载 Wiki 知识库…</div>}>
      <WikiView />
    </Suspense>
  );
}
