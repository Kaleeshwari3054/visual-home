import { useRef } from "react";
import { Upload, ImageIcon } from "lucide-react";
import { CatalogItem, RoomData } from "@/lib/editor-types";
import { useDraggable } from "@dnd-kit/core";

interface Props {
  room: RoomData;
  catalog: CatalogItem[];
  onUploadPhoto: (file: File) => void;
}

function CatalogTile({ item }: { item: CatalogItem }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `catalog-${item.id}`,
    data: { type: "catalog", item },
  });
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={
        "tile p-3 flex flex-col items-center justify-center gap-1.5 cursor-grab active:cursor-grabbing select-none aspect-square " +
        (isDragging ? "opacity-40" : "")
      }
    >
      <span className="text-2xl leading-none">{item.icon}</span>
      <span className="text-[11px] font-medium text-foreground-dim">{item.name}</span>
    </button>
  );
}

export function LeftPanel({ room, catalog, onUploadPhoto }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadPhoto(file);
  };

  return (
    <aside className="w-[280px] shrink-0 surface-1 border-r border-border flex flex-col overflow-hidden">
      {/* Room Photo */}
      <div className="p-4 border-b border-border">
        <div className="section-label mb-3">Room Photo</div>
        {room.room_photo_url ? (
          <button
            onClick={() => fileRef.current?.click()}
            className="tile w-full aspect-[16/10] overflow-hidden relative group"
          >
            <img src={room.room_photo_url} alt="Room" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-background/60 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center">
              <span className="text-xs font-medium">Replace photo</span>
            </div>
            <span className="absolute bottom-2 left-2 text-[10px] font-medium bg-primary text-primary-foreground px-1.5 py-0.5 rounded">Living</span>
          </button>
        ) : (
          <button
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            className="w-full aspect-[16/10] rounded-lg border border-dashed border-border-strong surface-2 hover:surface-3 hover:border-primary/50 transition-all grid place-items-center text-center p-3"
          >
            <div>
              <Upload className="w-5 h-5 mx-auto mb-1.5 text-foreground-muted" />
              <div className="text-xs font-medium text-foreground-dim">Upload a room photo</div>
              <div className="text-[10px] text-foreground-muted mt-0.5">PNG, JPG, HEIC</div>
            </div>
          </button>
        )}
        <input
          ref={fileRef} type="file" accept="image/png,image/jpeg,image/heic"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadPhoto(f); }}
        />
      </div>

      {/* Furniture & Decor */}
      <div className="flex-1 p-4 overflow-y-auto scrollbar-thin">
        <div className="section-label mb-3 flex items-center gap-1.5">
          <ImageIcon className="w-3 h-3" /> Furniture & Decor
        </div>
        <div className="grid grid-cols-2 gap-2">
          {catalog.map((it) => (<CatalogTile key={it.id} item={it} />))}
        </div>
      </div>
    </aside>
  );
}
