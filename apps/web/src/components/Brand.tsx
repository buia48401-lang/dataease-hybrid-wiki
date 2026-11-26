/**
 * 品牌标记：三层知识层叠 + 祖母绿渐变，与浏览器图标（src/app/icon.svg）同一图形。
 * 图标用 CSS 渐变背景 + 纯白 SVG 形状，避免在页面上重复定义 SVG <linearGradient> id。
 */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="brand-mark h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-white/10">
        <svg viewBox="0 0 32 32" className="h-full w-full" role="img" aria-label="企业级知识工作台">
          <g fill="#ffffff">
            <rect x="7" y="8.6" width="18" height="3.8" rx="1.9" />
            <rect x="9" y="14.1" width="14" height="3.8" rx="1.9" opacity="0.88" />
            <rect x="11" y="19.6" width="10" height="3.8" rx="1.9" opacity="0.74" />
          </g>
        </svg>
      </div>
      {!compact && (
        <div className="whitespace-nowrap text-[13px] font-semibold tracking-tight text-white lg:text-[15px]">
          企业级知识工作台
        </div>
      )}
    </div>
  );
}
