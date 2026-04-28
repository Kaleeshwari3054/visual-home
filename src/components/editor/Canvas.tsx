import { useRef, useCallback, useEffect, forwardRef } from "react";
import { useDroppable } from "@dnd-kit/core";
import { CatalogItem, FetchedProduct, PlacedItem, RoomData } from "@/lib/editor-types";
import { MousePointer2, Move, RotateCw, Undo2, Redo2, Plus, Minus, Maximize } from "lucide-react";

interface Props {
  room: RoomData;
  items: PlacedItem[];
  fetched: FetchedProduct[];
  catalog: CatalogItem[];
  selectedId: string | null;
  zoom: number;
  setZoom: (z: number) => void;
  onSelect: (id: string | null) => void;
  onAdd: (opts: { catalog?: CatalogItem; product?: FetchedProduct; x: number; y: number }) => void;
  onUpdate: (id: string, patch: Partial<PlacedItem>, withHistory?: boolean) => void;
  onDelete: (id: string) => void;
  onPushHistory: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

type DragPayload =
  | { type: "catalog"; item: CatalogItem }
  | { type: "product"; product: FetchedProduct };

export function Canvas({
  room, items, fetched, selectedId, zoom, setZoom,
  onSelect, onUpdate, onDelete, onPushHistory, onUndo, onRedo, canUndo, canRedo,
  canvasRef,
}: Props & { canvasRef: React.RefObject<HTMLDivElement> }) {
  // Map fetched product image_url onto items for rendering
  const productMap = new Map(fetched.map((f) => [f.id, f] as const));

  // Keyboard delete & undo/redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) { e.preventDefault(); onDelete(selectedId); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); onUndo(); }
      else if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) { e.preventDefault(); onRedo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, onDelete, onUndo, onRedo]);

  return (
    <main className="flex-1 flex flex-col min-w-0 bg-background bg-gradient-canvas-glow relative">
      {/* Floating toolbar + scale */}
      <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-border surface-1">
        <Toolbar onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo}
          onResetView={() => setZoom(1)} onRotateSelected={() => selectedId && (() => {
            const it = items.find(i => i.id === selectedId);
            if (it) { onPushHistory(); onUpdate(selectedId, { rotation: (it.rotation + 15) % 360 }); }
          })()}
          hasSelection={!!selectedId}
        />
        <div className="text-xs text-foreground-dim">
          <span className="font-medium text-foreground">Living Room</span>
          <span className="text-foreground-muted mx-1.5">·</span>
          {room.width_ft}ft × {room.length_ft}ft
          <span className="text-foreground-muted mx-1.5">|</span>
          <span className="text-foreground-muted">Scale 1:{room.scale}</span>
        </div>
        <div className="flex items-center gap-1 surface-2 border border-border rounded-md p-0.5">
          <button onClick={() => setZoom(Math.max(0.4, zoom - 0.1))} className="p-1 hover:surface-3 rounded text-foreground-dim"><Minus className="w-3 h-3" /></button>
          <span className="text-[11px] font-mono w-10 text-center text-foreground-dim">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom(Math.min(2.5, zoom + 0.1))} className="p-1 hover:surface-3 rounded text-foreground-dim"><Plus className="w-3 h-3" /></button>
        </div>
      </div>

      {/* Canvas viewport */}
      <div
        className="flex-1 overflow-auto scrollbar-thin p-8 grid place-items-center"
        onMouseDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }}
      >
        <CanvasArea
          ref={canvasRef}
          room={room}
          items={items}
          productMap={productMap}
          zoom={zoom}
          selectedId={selectedId}
          onSelect={onSelect}
          onUpdate={onUpdate}
          onPushHistory={onPushHistory}
        />
      </div>
    </main>
  );
}

interface CanvasAreaProps {
  room: RoomData;
  items: PlacedItem[];
  productMap: Map<string, FetchedProduct>;
  zoom: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<PlacedItem>, withHistory?: boolean) => void;
  onPushHistory: () => void;
}

const CanvasArea = forwardRef<HTMLDivElement, CanvasAreaProps>(function CanvasArea(
  { room, items, productMap, zoom, selectedId, onSelect, onUpdate, onPushHistory }, ref
) {
    const { setNodeRef, isOver } = useDroppable({ id: "room-canvas" });

    // Approximate canvas size from feet * scale (px/ft)
    const PX_PER_FT = 40;
    const w = room.width_ft * PX_PER_FT;
    const h = room.length_ft * PX_PER_FT;

    const setRefs = useCallback((node: HTMLDivElement | null) => {
      setNodeRef(node);
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
    }, [setNodeRef, ref]);

    return (
      <div
        ref={setRefs}
        className={"relative bg-canvas rounded-lg overflow-hidden shadow-elevated transition-all " + (isOver ? "ring-2 ring-primary" : "")}
        style={{
          width: w * zoom, height: h * zoom,
          backgroundColor: room.wall_color,
          filter: `brightness(${0.6 + room.lighting * 0.6})`,
        }}
        onMouseDown={(e) => { if (e.target === e.currentTarget) { e.stopPropagation(); onSelect(null); } }}
      >
        <div style={{ width: w, height: h, transform: `scale(${zoom})`, transformOrigin: "top left", position: "relative" }}>
          {/* Room photo as base */}
          {room.room_photo_url && (
            <img src={room.room_photo_url} alt="Room" className="absolute inset-0 w-full h-full object-cover opacity-90" />
          )}
          {/* Grid overlay */}
          <div className="absolute inset-0 grid-bg opacity-30 pointer-events-none" />
          {/* Items */}
          {items.map((it) => {
            const product = it.fetched_product_id ? productMap.get(it.fetched_product_id) : undefined;
            return (
              <PlacedItemView
                key={it.id}
                item={it}
                imageUrl={product?.image_url ?? null}
                selected={it.id === selectedId}
                zoom={zoom}
                onSelect={(id) => { onSelect(id); }}
                onUpdate={onUpdate}
                onPushHistory={onPushHistory}
              />
            );
          })}
        </div>
      </div>
    );
});

function PlacedItemView({ item, imageUrl, selected, zoom, onSelect, onUpdate, onPushHistory }: {
  item: PlacedItem;
  imageUrl: string | null;
  selected: boolean;
  zoom: number;
  onSelect: (id: string) => void;
  onUpdate: (id: string, patch: Partial<PlacedItem>, withHistory?: boolean) => void;
  onPushHistory: () => void;
}) {
  const dragRef = useRef<{ x: number; y: number; itemX: number; itemY: number } | null>(null);
  const resizeRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  const onMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(item.id);
    const startX = e.clientX, startY = e.clientY;
    let pushed = false;
    dragRef.current = { x: startX, y: startY, itemX: item.x, itemY: item.y };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = (ev.clientX - dragRef.current.x) / zoom;
      const dy = (ev.clientY - dragRef.current.y) / zoom;
      if (!pushed && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) { onPushHistory(); pushed = true; }
      onUpdate(item.id, { x: dragRef.current.itemX + dx, y: dragRef.current.itemY + dy }, false);
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const onResizeDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    onPushHistory();
    resizeRef.current = { x: e.clientX, y: e.clientY, w: item.width, h: item.height };
    const onMove = (ev: MouseEvent) => {
      if (!resizeRef.current) return;
      const dx = (ev.clientX - resizeRef.current.x) / zoom;
      const dy = (ev.clientY - resizeRef.current.y) / zoom;
      onUpdate(item.id, {
        width: Math.max(20, resizeRef.current.w + dx),
        height: Math.max(20, resizeRef.current.h + dy),
      }, false);
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const onRotateDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    onPushHistory();
    const target = (e.currentTarget as HTMLElement).closest("[data-item]") as HTMLElement;
    const rect = target.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const onMove = (ev: MouseEvent) => {
      const angle = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      onUpdate(item.id, { rotation: Math.round(angle) }, false);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div
      data-item
      className={"absolute select-none cursor-move group " + (selected ? "z-50" : "")}
      style={{
        left: item.x, top: item.y, width: item.width, height: item.height,
        transform: `rotate(${item.rotation}deg)`, zIndex: item.z_index,
      }}
      onMouseDown={onMouseDown}
    >
      <div
        className={"w-full h-full rounded-md border-2 grid place-items-center text-xl overflow-hidden transition-shadow " +
          (selected ? "border-primary shadow-glow" : "border-foreground/20")}
        style={{
          backgroundColor: imageUrl ? "transparent" : item.color + "33",
          borderColor: selected ? undefined : item.color,
        }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={item.label ?? ""} className="w-full h-full object-cover" draggable={false} />
        ) : (
          <span style={{ color: item.color }}>{item.icon ?? "📦"}</span>
        )}
      </div>
      {selected && (
        <>
          <div className="absolute -top-6 left-0 text-[10px] font-medium text-foreground bg-primary px-1.5 py-0.5 rounded shadow-tile whitespace-nowrap">
            {item.label}
          </div>
          <button
            onMouseDown={onRotateDown}
            className="absolute -top-3 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-primary text-primary-foreground grid place-items-center cursor-grab shadow-glow"
            style={{ top: -28 }}
          >
            <RotateCw className="w-3 h-3" />
          </button>
          <div
            onMouseDown={onResizeDown}
            className="absolute -bottom-1 -right-1 w-3 h-3 rounded-sm bg-primary border-2 border-background cursor-nwse-resize"
          />
        </>
      )}
    </div>
  );
}

function Toolbar({ onUndo, onRedo, canUndo, canRedo, onResetView, onRotateSelected, hasSelection }: {
  onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean;
  onResetView: () => void; onRotateSelected: () => void; hasSelection: boolean;
}) {
  return (
    <div className="flex items-center gap-0.5 surface-2 border border-border rounded-md p-0.5">
      <ToolBtn icon={<MousePointer2 className="w-3.5 h-3.5" />} label="Select" active />
      <ToolBtn icon={<Move className="w-3.5 h-3.5" />} label="Move" />
      <ToolBtn icon={<RotateCw className="w-3.5 h-3.5" />} label="Rotate" disabled={!hasSelection} onClick={onRotateSelected} />
      <div className="w-px h-4 bg-border mx-0.5" />
      <ToolBtn icon={<Undo2 className="w-3.5 h-3.5" />} label="Undo" disabled={!canUndo} onClick={onUndo} />
      <ToolBtn icon={<Redo2 className="w-3.5 h-3.5" />} label="Redo" disabled={!canRedo} onClick={onRedo} />
      <div className="w-px h-4 bg-border mx-0.5" />
      <ToolBtn icon={<Maximize className="w-3.5 h-3.5" />} label="Reset view" onClick={onResetView} />
    </div>
  );
}
function ToolBtn({ icon, label, active, disabled, onClick }: { icon: React.ReactNode; label: string; active?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <button
      onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className={
        "p-1.5 rounded transition-colors " +
        (active ? "bg-primary text-primary-foreground" :
         disabled ? "text-foreground-muted/40 cursor-not-allowed" :
         "text-foreground-dim hover:surface-3 hover:text-foreground")
      }
    >
      {icon}
    </button>
  );
}
