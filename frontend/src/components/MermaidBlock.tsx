import React, { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';
import { Code2, Eye } from 'lucide-react';

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'loose',
});

interface MermaidBlockProps {
  code: string;
}

export const MermaidBlock: React.FC<MermaidBlockProps> = ({ code }) => {
  const uid = useId().replace(/:/g, '');
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await mermaid.render(`mermaid_${uid}_${Date.now()}`, code);
        if (active) {
          setSvg(res.svg);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Mermaid 渲染失败');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [code, uid]);

  return (
    <div className="my-4 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[#0d0d0d]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#2f2f2f] text-xs text-[#b4b4b4]">
        <span className="font-mono">mermaid</span>
        <button
          type="button"
          onClick={() => setShowCode((v) => !v)}
          className="inline-flex items-center gap-1 hover:text-white transition"
        >
          {showCode ? <Eye className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
          <span>{showCode ? '查看图表' : '查看源码'}</span>
        </button>
      </div>

      {showCode || error ? (
        <pre className="p-4 text-xs text-[#e6edf3] overflow-x-auto font-mono">
          {code}
          {error && <div className="mt-2 text-rose-400">渲染提示：{error}</div>}
        </pre>
      ) : (
        <div
          className="p-4 flex justify-center overflow-x-auto bg-[#141414]"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
};
