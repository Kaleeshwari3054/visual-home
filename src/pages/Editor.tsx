import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { DndContext, DragEndEvent, DragStartEvent, DragOverlay, MouseSensor, useSensor, useSensors } from "@dnd-kit/core";
import { TopBar } from "@/components/editor/TopBar";
import { LeftPanel } from "@/components/editor/LeftPanel";
import { RightPanel } from "@/components/editor/RightPanel";
import { Canvas } from "@/components/editor/Canvas";
import { CatalogItem, FetchedProduct, PlacedItem, ProjectData, RoomData } from "@/lib/editor-types";

type DragPayload =
  | { type: "catalog"; item: CatalogItem }
  | { type: "product"; product: FetchedProduct };

type Tab = "design" | "3d" | "materials" | "export";

export default function Editor() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>("design");
  const [project, setProject] = useState<ProjectData | null>(null);
  const [room, setRoom] = useState<RoomData | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [items, setItems] = useState<PlacedItem[]>([]);
  const [fetched, setFetched] = useState<FetchedProduct[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [history, setHistory] = useState<PlacedItem[][]>([]);
  const [future, setFuture] = useState<PlacedItem[][]>([]);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("saved");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }));

  const handleDragStart = (e: DragStartEvent) => {
    setDragging(e.active.data.current as DragPayload);
  };
  const handleDragEnd = (e: DragEndEvent) => {
    const data = dragging;
    setDragging(null);
    if (!data || e.over?.id !== "room-canvas" || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const ev = e.activatorEvent as MouseEvent;
    const dropX = (ev.clientX + e.delta.x - rect.left) / zoom;
    const dropY = (ev.clientY + e.delta.y - rect.top) / zoom;
    if (data.type === "catalog") {
      addItem({ catalog: data.item, x: dropX - data.item.default_width / 2, y: dropY - data.item.default_height / 2 });
    } else {
      addItem({ product: data.product, x: dropX - 50, y: dropY - 40 });
    }
  };

  // ---- Initial load ----
  useEffect(() => {
    if (!projectId) return;
    document.title = "Editor — RoomCraft Studio";
    (async () => {
      const [{ data: pData, error: pErr }, { data: rData }, { data: cData }, { data: iData }, { data: fData }] = await Promise.all([
        supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
        supabase.from("rooms").select("*").eq("project_id", projectId).maybeSingle(),
        supabase.from("furniture_catalog").select("*").order("sort_order"),
        supabase.from("placed_items").select("*").eq("project_id", projectId).order("z_index"),
        supabase.from("fetched_products").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
      ]);
      if (pErr || !pData) { toast.error("Project not found"); navigate("/projects"); return; }
      setProject(pData as ProjectData);
      document.title = `${pData.name} — RoomCraft Studio`;

      // Ensure room row exists
      let roomRow = rData as RoomData | null;
      if (!roomRow) {
        const { data: created } = await supabase.from("rooms").insert({ project_id: projectId }).select().single();
        roomRow = created as RoomData;
      }
      setRoom(roomRow);
      setCatalog((cData ?? []) as CatalogItem[]);
      setItems((iData ?? []) as PlacedItem[]);
      setFetched((fData ?? []) as FetchedProduct[]);
    })();
  }, [projectId, navigate]);

  // ---- Auto-save (debounced) ----
  const scheduleSave = useCallback((nextItems: PlacedItem[], nextRoom?: RoomData) => {
    setSaveStatus("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        if (nextRoom) {
          const { id, project_id, ...rest } = nextRoom;
          await supabase.from("rooms").update(rest).eq("id", id);
        }
        // bulk upsert: simplest is per-item update for changed rows; we just update all positions.
        await Promise.all(nextItems.map((it) => {
          const { id, image_url: _ignored, ...rest } = it;
          return supabase.from("placed_items").update(rest).eq("id", id);
        }));
        if (projectId) await supabase.from("projects").update({ updated_at: new Date().toISOString() }).eq("id", projectId);
        setSaveStatus("saved");
      } catch (err) {
        console.error("save error", err);
        setSaveStatus("idle");
      }
    }, 500);
  }, [projectId]);

  // ---- Item mutations with history ----
  const pushHistory = useCallback(() => {
    setHistory((h) => [...h.slice(-49), items]);
    setFuture([]);
  }, [items]);

  const updateItems = useCallback((updater: (prev: PlacedItem[]) => PlacedItem[], skipHistory = false) => {
    setItems((prev) => {
      const next = updater(prev);
      if (!skipHistory) setHistory((h) => [...h.slice(-49), prev]);
      if (!skipHistory) setFuture([]);
      scheduleSave(next);
      return next;
    });
  }, [scheduleSave]);

  const undo = () => {
    if (!history.length) return;
    setHistory((h) => {
      const prev = h[h.length - 1];
      setFuture((f) => [items, ...f]);
      setItems(prev);
      scheduleSave(prev);
      return h.slice(0, -1);
    });
  };
  const redo = () => {
    if (!future.length) return;
    setFuture((f) => {
      const next = f[0];
      setHistory((h) => [...h, items]);
      setItems(next);
      scheduleSave(next);
      return f.slice(1);
    });
  };

  // ---- Add item (from catalog or fetched product) ----
  const addItem = async (opts: {
    catalog?: CatalogItem;
    product?: FetchedProduct;
    x: number;
    y: number;
  }) => {
    if (!projectId) return;
    const z = (items.reduce((m, it) => Math.max(m, it.z_index), 0) || 0) + 1;
    const base = opts.catalog
      ? {
          catalog_item_id: opts.catalog.id,
          fetched_product_id: null,
          label: opts.catalog.name,
          icon: opts.catalog.icon,
          width: opts.catalog.default_width,
          height: opts.catalog.default_height,
          color: opts.catalog.default_color,
        }
      : {
          catalog_item_id: null,
          fetched_product_id: opts.product!.id,
          label: opts.product!.product_name ?? "Product",
          icon: "📦",
          width: 100,
          height: 80,
          color: "#7c6cf3",
        };
    const insertRow = {
      project_id: projectId,
      ...base,
      x: opts.x, y: opts.y, rotation: 0, z_index: z,
    };
    const { data, error } = await supabase.from("placed_items").insert(insertRow).select().single();
    if (error || !data) { toast.error(error?.message ?? "Failed"); return; }
    const newItem: PlacedItem = data as PlacedItem;
    if (opts.product) newItem.image_url = opts.product.image_url;
    pushHistory();
    setItems((prev) => [...prev, newItem]);
    setSelectedId(newItem.id);
  };

  const updateItem = (id: string, patch: Partial<PlacedItem>, withHistory = true) => {
    updateItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)), !withHistory);
  };

  const deleteItem = async (id: string) => {
    pushHistory();
    setItems((prev) => prev.filter((it) => it.id !== id));
    setSelectedId(null);
    await supabase.from("placed_items").delete().eq("id", id);
    setSaveStatus("saved");
  };

  const updateRoom = (patch: Partial<RoomData>) => {
    if (!room) return;
    const next = { ...room, ...patch };
    setRoom(next);
    scheduleSave(items, next);
  };

  // ---- Photo upload ----
  const uploadPhoto = async (file: File) => {
    if (!user || !projectId || !room) return;
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${user.id}/${projectId}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("room-photos").upload(path, file, { upsert: true });
    if (upErr) { toast.error(upErr.message); return; }
    const { data: pub } = supabase.storage.from("room-photos").getPublicUrl(path);
    updateRoom({ room_photo_url: pub.publicUrl });
    toast.success("Room photo uploaded");
  };

  // ---- Fetch product from URL ----
  const fetchProduct = async (url: string) => {
    if (!projectId) return;
    const { data, error } = await supabase.functions.invoke("scrape-product", { body: { url } });
    if (error || !data?.success) {
      toast.error(error?.message ?? data?.error ?? "Failed to fetch product");
      return;
    }
    const scraped = data.data;
    const { data: row, error: insErr } = await supabase.from("fetched_products").insert({
      project_id: projectId,
      url,
      product_name: scraped.product_name ?? null,
      image_url: scraped.image_url ?? null,
      price: scraped.price ?? null,
      brand: scraped.brand ?? null,
      dimensions: scraped.dimensions ?? null,
      source_site: scraped.source_site ?? null,
      raw_metadata: scraped.raw_metadata ?? null,
    }).select().single();
    if (insErr || !row) { toast.error(insErr?.message ?? "Failed"); return; }
    setFetched((prev) => [row as FetchedProduct, ...prev]);
    toast.success("Product fetched");
  };

  // ---- Project rename ----
  const renameProject = async (name: string) => {
    if (!project) return;
    setProject({ ...project, name });
    await supabase.from("projects").update({ name }).eq("id", project.id);
  };

  if (!project || !room) {
    return <div className="min-h-screen grid place-items-center text-foreground-muted text-sm">Loading editor…</div>;
  }

  const selected = items.find((it) => it.id === selectedId) ?? null;

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="h-screen w-screen flex flex-col overflow-hidden bg-background text-foreground">
        <TopBar
          project={project}
          tab={tab}
          onTabChange={setTab}
          onRename={renameProject}
          onBack={() => navigate("/projects")}
          saveStatus={saveStatus}
          itemCount={items.length}
        />
        <div className="flex-1 flex min-h-0">
          <LeftPanel
            room={room}
            catalog={catalog}
            onUploadPhoto={uploadPhoto}
          />
          <Canvas
            room={room}
            items={items}
            fetched={fetched}
            catalog={catalog}
            selectedId={selectedId}
            zoom={zoom}
            setZoom={setZoom}
            onSelect={setSelectedId}
            onAdd={addItem}
            onUpdate={updateItem}
            onDelete={deleteItem}
            onPushHistory={pushHistory}
            onUndo={undo}
            onRedo={redo}
            canUndo={history.length > 0}
            canRedo={future.length > 0}
            canvasRef={canvasRef}
          />
          <RightPanel
            selected={selected}
            room={room}
            fetched={fetched}
            onUpdateItem={updateItem}
            onDeleteItem={deleteItem}
            onUpdateRoom={updateRoom}
            onFetchProduct={fetchProduct}
          />
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging?.type === "catalog" && (
          <div className="tile w-16 h-16 grid place-items-center text-2xl shadow-elevated rounded-md surface-2 border border-border">{dragging.item.icon}</div>
        )}
        {dragging?.type === "product" && (
          <div className="tile w-24 h-16 overflow-hidden shadow-elevated rounded-md surface-2 border border-border">
            {dragging.product.image_url ? (
              <img src={dragging.product.image_url} alt="" className="w-full h-full object-cover" />
            ) : (<div className="w-full h-full grid place-items-center text-xl">📦</div>)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
