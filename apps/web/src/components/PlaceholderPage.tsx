import Link from "next/link";

export function PlaceholderPage({
  stage,
  title,
  description,
}: {
  stage: string;
  title: string;
  description: string;
}) {
  return (
    <div className="dashboard-panel mx-auto max-w-2xl p-8 text-center">
      <span className="inline-block rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-[12px] font-medium text-cyan-200">
        {stage} 阶段占位页
      </span>
      <h1 className="mt-4 text-2xl font-bold text-white">{title}</h1>
      <p className="mt-2 text-sm text-slate-400">{description}</p>
      <div className="mt-6">
        <Link
          href="/"
          className="inline-flex items-center rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200 hover:bg-emerald-400/20"
        >
          返回知识工作台
        </Link>
      </div>
    </div>
  );
}
