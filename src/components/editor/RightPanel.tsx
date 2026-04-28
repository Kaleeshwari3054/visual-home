import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { Globe, Loader2, Lightbulb } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { PlacedItem, RoomData, FetchedProduct, COLOR_SWATCHES, FLOORING_OPTIONS } from "@/lib/editor-types";
import { Trash2 } from "lucide-react";

interface Props {
  selected: PlacedItem | null;
  room: RoomData;
  fetched: FetchedProduct[];
  onUpdateItem: (id: string, patch: Partial<PlacedItem>, withHistory?: boolean) => void;
  onDeleteItem: (id: string) => void;
  onUpdateRoom: (patch: Partial<RoomData>) => void;
  onFetchProduct: (url: string) => Promise<void>;
}

function ProductTile({ p }: { p: FetchedProduct }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `product-${p.id}`,
    data: { type: "product", product: p },
  });
  return (
    <div
      ref={setNodeRef} {...attributes} {...listeners}
      className={"tile overflow-hidden cursor-grab active:cursor-grabbing select-none " + (isDragging ? "opacity-40" : "")}
    >
      <div className="aspect-[5/3] surface-3 grid place-items-center overflow-hidden">
        {p.image_url ? (
          <img src={p.image_url} alt={p.product_name ?? ""} className="w-full h-full object-cover" />
        ) : (
          <span className="text-2xl">📦</span>
        )}
      </div>
      <div className="p-2.5">
        <div className="text-xs font-medium truncate">{p.product_name ?? "Product"}</div>
        <div className="text-[11px] text-primary mt-0.5">{p.price ?? "—"}{p.brand ? ` · ${p.brand}` : ""}</div>
        <div className="text-[10px] text-foreground-muted mt-0.5 truncate">{p.source_site ?? ""}</div>
      </div>
    </div>
  );
}

export function RightPanel({ selected, room, fetched, onUpdateItem, onDeleteItem, onUpdateRoom, onFetchProduct }: Props) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const submitFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    try { await onFetchProduct(url.trim()); setUrl(""); }
    finally { setBusy(false); }
  };

  return (
    <aside className="w-[300px] shrink-0 surface-1 border-l border-border flex flex-col overflow-y-auto scrollbar-thin">
      {/* Selected Item */}
      <section className="p-4 border-b border-border">
        <div className="section-label mb-3">Selected Item</div>
        {selected ? (
          <div className="space-y-3">
            <Row label="Name">
              <Input value={selected.label ?? ""} onChange={(e) => onUpdateItem(selected.id, { label: e.target.value }, false)} className="h-7 text-xs" />
            </Row>
            <Row label="Size">
              <div className="flex items-center gap-1">
                <Input type="number" min={20} value={Math.round(selected.width)} onChange={(e) => onUpdateItem(selected.id, { width: Math.max(20, +e.target.value) })} className="h-7 text-xs w-14" />
                <span className="text-foreground-muted text-xs">×</span>
                <Input type="number" min={20} value={Math.round(selected.height)} onChange={(e) => onUpdateItem(selected.id, { height: Math.max(20, +e.target.value) })} className="h-7 text-xs w-14" />
                <span className="text-[10px] text-foreground-muted ml-1">in</span>
              </div>
            </Row>
            <Row label="Rotation">
              <div className="flex items-center gap-1.5">
                <Input type="number" value={Math.round(selected.rotation)} onChange={(e) => onUpdateItem(selected.id, { rotation: +e.target.value })} className="h-7 text-xs w-16" />
                <span className="text-[10px] text-foreground-muted">°</span>
              </div>
            </Row>
            <div>
              <div className="text-[11px] text-foreground-muted mb-1.5">Color</div>
              <div className="flex gap-1.5">
                {COLOR_SWATCHES.map((c) => (
                  <button key={c}
                    onClick={() => onUpdateItem(selected.id, { color: c })}
                    className={"w-6 h-6 rounded-full border-2 transition-transform " + (selected.color === c ? "border-foreground scale-110" : "border-border hover:scale-105")}
                    style={{ backgroundColor: c }} aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>
            <Button variant="outline" size="sm" className="w-full text-destructive hover:text-destructive" onClick={() => onDeleteItem(selected.id)}>
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete item
            </Button>
          </div>
        ) : (
          <div className="text-xs text-foreground-muted py-4 text-center">Select an item on the canvas to edit it.</div>
        )}
      </section>

      {/* Room Settings */}
      <section className="p-4 border-b border-border">
        <div className="section-label mb-3">Room Settings</div>
        <div className="space-y-3.5">
          <Row label="Flooring">
            <select
              value={room.flooring}
              onChange={(e) => onUpdateRoom({ flooring: e.target.value })}
              className="h-7 text-xs surface-2 border border-border rounded-md px-2 text-foreground"
            >
              {FLOORING_OPTIONS.map((f) => (<option key={f.value} value={f.value}>{f.label}</option>))}
            </select>
          </Row>
          <div>
            <div className="text-[11px] text-foreground-muted mb-1.5 flex items-center gap-1.5">
              <Lightbulb className="w-3 h-3" /> Lighting
            </div>
            <Slider
              min={0} max={1} step={0.05}
              value={[room.lighting]}
              onValueChange={([v]) => onUpdateRoom({ lighting: v })}
              className="w-full"
            />
          </div>
        </div>
      </section>

      {/* Fetch From Web */}
      <section className="p-4 flex-1">
        <div className="section-label mb-3 flex items-center gap-1.5">
          <Globe className="w-3 h-3" /> Fetch From Web
        </div>
        <form onSubmit={submitFetch} className="flex gap-2 mb-3">
          <Input
            value={url} onChange={(e) => setUrl(e.target.value)}
            placeholder="ikea.com/sofa..." className="h-8 text-xs flex-1"
          />
          <Button type="submit" size="sm" disabled={busy} className="h-8">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Fetch"}
          </Button>
        </form>
        <div className="space-y-2">
          {fetched.length === 0 ? (
            <div className="text-xs text-foreground-muted text-center py-4">
              Paste any product URL to extract its details and drag it onto your canvas.
            </div>
          ) : (
            fetched.map((p) => (<ProductTile key={p.id} p={p} />))
          )}
        </div>
      </section>
    </aside>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-foreground-muted">{label}</span>
      {children}
    </div>
  );
}
