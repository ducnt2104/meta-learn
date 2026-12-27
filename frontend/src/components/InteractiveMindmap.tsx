import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Minus,
  Network,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import { getWasmSync } from '@/lib/wasmRuntime';
import type { MindmapNode } from '@/types';

export interface InteractiveMindmapProps {
  data?: MindmapNode | null;
  title?: string;
  height?: number;
  className?: string;
}

interface PaletteColor {
  bg: string;
  border: string;
  text: string;
  edge: string;
  badgeBg: string;
}

interface ComputedMindmapNode {
  id: string;
  node: MindmapNode;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  palette: PaletteColor;
  hasHiddenChildren: boolean;
  totalChildCount: number;
  path: string[];
  lines: string[];
}

interface ComputedMindmapEdge {
  id: string;
  color: string;
  strokeWidth: number;
  d: string;
}

interface MindmapLayoutResult {
  nodes: ComputedMindmapNode[];
  edges: ComputedMindmapEdge[];
  contentWidth: number;
  contentHeight: number;
  expandableIds: string[];
}

export function parseLegacyDiagramToTree(raw: string): MindmapNode {
  return JSON.parse(getWasmSync().mindmap_parse_legacy_json(raw || '')) as MindmapNode;
}

export function normalizeMindmapNode(
  raw: Partial<MindmapNode> | null | undefined,
  fallbackId = 'root'
): MindmapNode {
  return JSON.parse(
    getWasmSync().mindmap_normalize_json(JSON.stringify(raw ?? null), fallbackId)
  ) as MindmapNode;
}

export function InteractiveMindmap({
  data,
  title,
  height = 420,
  className = '',
}: InteractiveMindmapProps) {
  const tree = useMemo(() => normalizeMindmapNode(data), [data]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [expandedFull, setExpandedFull] = useState(false);
  const [exporting, setExporting] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const layout = useMemo<MindmapLayoutResult>(
    () =>
      JSON.parse(
        getWasmSync().mindmap_compute_layout_json(
          JSON.stringify(tree),
          JSON.stringify(Array.from(collapsed))
        )
      ) as MindmapLayoutResult,
    [tree, collapsed]
  );

  const selectedLayoutNode = useMemo(
    () => (selectedId ? layout.nodes.find((n) => n.id === selectedId) || null : null),
    [layout.nodes, selectedId]
  );

  const toggleCollapse = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-interactive="true"]')) return;
    setDragging(true);
    dragOriginRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragOriginRef.current) return;
    setPan({
      x: dragOriginRef.current.panX + (e.clientX - dragOriginRef.current.x),
      y: dragOriginRef.current.panY + (e.clientY - dragOriginRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragOriginRef.current = null;
  };

  const handleExportPng = () => {
    setExporting(true);
    try {
      const svgString = getWasmSync().mindmap_export_svg(
        JSON.stringify(tree),
        JSON.stringify(Array.from(collapsed)),
        title || tree.label
      );
      const w = Math.ceil(layout.contentWidth);
      const h = Math.ceil(layout.contentHeight);
      const url = URL.createObjectURL(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }));
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = w * 2;
        canvas.height = h * 2;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(2, 2);
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob((blob) => {
            if (blob) {
              const dlUrl = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = dlUrl;
              a.download = `${(title || tree.label || 'so-do-tu-duy').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'so-do-tu-duy'}.png`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
            }
            setExporting(false);
          }, 'image/png');
        } else {
          setExporting(false);
        }
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setExporting(false);
      };
      img.src = url;
    } catch {
      setExporting(false);
    }
  };

  return (
    <div
      className={
        expandedFull
          ? 'fixed inset-4 z-[85] flex flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl'
          : `overflow-hidden rounded-xl border border-line bg-surface ${className}`
      }
    >
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-muted/60 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Network className="h-4 w-4 shrink-0 text-accent-600" />
          <span className="truncate text-sm font-semibold text-ink">{title || tree.label}</span>
          <span className="badge-neutral hidden sm:inline-flex">{layout.nodes.length} nút</span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))} className="btn-ghost px-2 py-1 text-xs" title="Thu nhỏ" aria-label="Thu nhỏ sơ đồ">
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center font-mono text-xs text-ink-secondary tabular-nums">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))} className="btn-ghost px-2 py-1 text-xs" title="Phóng to" aria-label="Phóng to sơ đồ">
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="btn-ghost px-2 py-1 text-xs" title="Đặt lại góc nhìn" aria-label="Đặt lại góc nhìn">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => setCollapsed(collapsed.size > 0 ? new Set() : new Set(layout.expandableIds))} className="btn-secondary min-h-[30px] px-2.5 py-1 text-xs">
            {collapsed.size > 0 ? 'Mở tất cả' : 'Thu gọn nhánh'}
          </button>
          <button type="button" onClick={handleExportPng} disabled={exporting} className="btn-accent min-h-[30px] px-2.5 py-1 text-xs">
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Đang xuất...' : 'Xuất ảnh PNG'}
          </button>
          <button type="button" onClick={() => setExpandedFull((v) => !v)} className="btn-ghost px-2 py-1 text-xs" title={expandedFull ? 'Thu nhỏ' : 'Toàn màn hình'} aria-label={expandedFull ? 'Thu nhỏ' : 'Toàn màn hình'}>
            {expandedFull ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div
        className={`relative select-none overflow-hidden bg-canvas/70 ${dragging ? 'cursor-grabbing' : 'cursor-grab'} ${expandedFull ? 'flex-1' : ''}`}
        style={expandedFull ? undefined : { height: `${height}px` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <svg className="h-full w-full" viewBox={`0 0 ${layout.contentWidth} ${layout.contentHeight}`} preserveAspectRatio="xMinYMid meet">
          <g data-pan-group="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {layout.edges.map((edge) => (
              <path key={edge.id} d={edge.d} fill="none" stroke={edge.color} strokeWidth={edge.strokeWidth} strokeOpacity={0.82} />
            ))}
            {layout.nodes.map((item) => {
              const isSelected = selectedId === item.id;
              const cy = item.y + item.height / 2;
              return (
                <g key={item.id} data-node-interactive="true" className="cursor-pointer">
                  <rect
                    x={item.x}
                    y={item.y}
                    width={item.width}
                    height={item.height}
                    rx={item.depth === 0 ? 14 : 10}
                    fill={item.palette.bg}
                    stroke={isSelected ? '#4f46e5' : item.palette.border}
                    strokeWidth={isSelected ? 3 : item.depth === 0 ? 2.2 : 1.6}
                    onClick={() => setSelectedId(item.id)}
                  />
                  <text
                    x={item.x + 14}
                    y={item.lines.length === 1 ? cy + 4.5 : cy - 3}
                    fill={item.palette.text}
                    fontSize={item.depth === 0 ? 13 : 12}
                    fontWeight={item.depth === 0 ? 700 : 600}
                    fontFamily="Inter, system-ui, sans-serif"
                    onClick={() => setSelectedId(item.id)}
                  >
                    {item.lines.map((ln, li) => (
                      <tspan key={li} x={item.x + 14} dy={li === 0 ? 0 : 15}>
                        {ln}
                      </tspan>
                    ))}
                  </text>
                  {item.totalChildCount > 0 && (
                    <g
                      data-node-interactive="true"
                      transform={`translate(${item.x + item.width + 2}, ${cy})`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        toggleCollapse(item.id);
                      }}
                    >
                      <circle cx={10} cy={0} r={10} fill={item.hasHiddenChildren ? item.palette.border : '#ffffff'} stroke={item.palette.border} strokeWidth={1.6} />
                      <text x={10} y={3.5} textAnchor="middle" fontSize={10} fontWeight={700} fontFamily="Inter, system-ui, sans-serif" fill={item.hasHiddenChildren ? '#ffffff' : item.palette.border}>
                        {item.hasHiddenChildren ? `+${item.totalChildCount}` : '−'}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        <div className="pointer-events-none absolute bottom-2.5 left-3 rounded-lg border border-line bg-surface/90 px-2.5 py-1 text-[11px] text-ink-muted">
          Kéo để di chuyển • Nhấn vào ô bất kỳ để xem tóm tắt • Bấm nút (− / +) để thu gọn nhánh
        </div>

        {selectedLayoutNode && (
          <div data-node-interactive="true" className="absolute right-3 top-3 z-20 max-h-[85%] w-72 overflow-y-auto rounded-xl border border-line-strong bg-surface p-4 shadow-xl sm:w-80">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1 text-[11px] text-ink-muted">
                  {selectedLayoutNode.path.slice(0, -1).map((seg, i) => (
                    <React.Fragment key={i}>
                      <span className="max-w-[95px] truncate">{seg}</span>
                      <ChevronRight className="h-3 w-3 shrink-0" />
                    </React.Fragment>
                  ))}
                </div>
                <h4 className="mt-1 text-sm font-bold text-ink">{selectedLayoutNode.node.label}</h4>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink" aria-label="Đóng thẻ chi tiết">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="reading-prose mt-3 rounded-lg border border-line bg-surface-muted/50 p-3 text-ink-secondary">
              {selectedLayoutNode.node.summary ? (
                <MathText text={selectedLayoutNode.node.summary} block />
              ) : (
                <p className="text-sm text-ink-muted">
                  Nhánh kiến thức thuộc chủ đề <strong>{tree.label}</strong>
                  {selectedLayoutNode.totalChildCount > 0 ? `, gồm ${selectedLayoutNode.totalChildCount} ý nhỏ liên kết trực tiếp.` : '.'}
                </p>
              )}
            </div>
            {selectedLayoutNode.totalChildCount > 0 && (
              <div className="mt-3 space-y-1.5">
                <p className="text-xs font-semibold text-ink-muted">Các nhánh con ({selectedLayoutNode.totalChildCount}):</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedLayoutNode.node.children.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        if (collapsed.has(selectedLayoutNode.id)) toggleCollapse(selectedLayoutNode.id);
                        setSelectedId(ch.id);
                      }}
                      className="rounded-lg border border-line bg-surface-muted px-2.5 py-1 text-left text-xs font-medium text-ink transition-colors hover:border-accent-500 hover:text-accent-600"
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default InteractiveMindmap;
