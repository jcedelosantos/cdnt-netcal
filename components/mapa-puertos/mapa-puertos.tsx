'use client';

// Mapa de puertos (patcheo) editable: rack visual + lista por oficina. Lo usan la oficina (proyecto)
// y el técnico (/tecnico/proyecto/[id]/puertos). Sin precios. La oficina además importa, fija el plan
// y saca el PDF del reporte de entrega con los cambios hechos en obra.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import {
  AlertTriangle, ArrowDown, ArrowUp, Download, FileText, Loader2, Plus, Save, Search, Server, Trash2, Upload, Wand2,
} from 'lucide-react';
import {
  cambiosVsPlan, COLORES_CORD, compararOficina, conflictos, ESTADOS_PUERTO, estadoCorto, etiquetaCorta, HEX_CORD,
  ocupacion, posicionSwitch, resumen, sugerirEtiqueta, TIPOS_PUERTO, aCsv, type FilaRack, type Puerto, type PuertoDatos,
} from '@/lib/mapa-puertos';

interface Datos {
  activo: boolean;
  proyecto: { nombre: string; cliente: string | null; ubicacion: string | null } | null;
  rack: FilaRack[];
  puertos: Puerto[];
}

type Borrador = PuertoDatos & { id?: string };

const VACIO: Borrador = {
  etiqueta: '', oficina: null, oficinaNombre: null, ubicacion: null, tipo: 'data', panel: null, puertoPanel: null,
  switchNombre: null, puertoSwitch: null, colorCord: null, estado: 'por_hacer', nota: null,
};

const ESTADO_CLASE: Record<string, string> = {
  por_hacer: 'bg-amber-100 text-amber-800',
  patcheado: 'bg-emerald-100 text-emerald-800',
  sin_patch: 'bg-red-100 text-red-700',
  fuera_panel: 'bg-slate-200 text-slate-700',
};

const OSCUROS = ['Negro', 'Azul', 'Rojo', 'Verde', 'Morado'];

function CordPunto({ color }: { color: string | null }) {
  if (!color) return null;
  return <span className="inline-block h-3 w-3 shrink-0 rounded-full border border-gray-500" style={{ background: HEX_CORD[color] ?? '#ddd' }} title={`Patch cord ${color}`} />;
}

export default function MapaPuertos({
  api, modo, projectId, onSesionVencida, marco,
}: {
  api: string; modo: 'oficina' | 'tecnico'; projectId?: string; onSesionVencida?: () => void;
  /** Envoltura (ej. la tarjeta del proyecto); no se muestra nada si el mapa está apagado. */
  marco?: (contenido: React.ReactNode, info: { total: number }) => React.ReactNode;
}) {
  const oficina = modo === 'oficina';
  const [datos, setDatos] = useState<Datos | null>(null);
  const [vista, setVista] = useState<'rack' | 'lista'>('rack');
  const [filtro, setFiltro] = useState<string>('todos');
  const [buscar, setBuscar] = useState('');
  const [editando, setEditando] = useState<Borrador | null>(null);
  const [etiquetaAuto, setEtiquetaAuto] = useState(false);
  const [asignar, setAsignar] = useState<{ panel?: string; sw?: string; n: number } | null>(null);
  const [rackEdit, setRackEdit] = useState<FilaRack[] | null>(null);
  const [importar, setImportar] = useState<{ texto: string; reemplazar: boolean } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [pdf, setPdf] = useState<{ url: string; blob: Blob } | null>(null);
  const [generando, setGenerando] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    const r = await fetch(api, { cache: 'no-store' });
    if (r.status === 401) { onSesionVencida?.(); return; }
    if (!r.ok) { setDatos(null); return; }
    setDatos(await r.json());
  }, [api, onSesionVencida]);
  useEffect(() => { cargar(); }, [cargar]);

  const puertos = useMemo(() => datos?.puertos ?? [], [datos]);
  const rack = useMemo(() => datos?.rack ?? [], [datos]);
  const conf = useMemo(() => conflictos(puertos), [puertos]);
  const occ = useMemo(() => ocupacion(puertos), [puertos]);
  const res = useMemo(() => resumen(puertos), [puertos]);
  const conCambios = useMemo(() => new Set(puertos.filter((p) => !p.plan || cambiosVsPlan(p).length).map((p) => p.id)), [puertos]);
  const paneles = rack.filter((f) => f.tipo === 'panel');
  const switches = rack.filter((f) => f.tipo === 'switch');

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return puertos
      .filter((p) => filtro === 'todos' || (filtro === 'cambios' ? conCambios.has(p.id) : filtro === 'conflictos' ? conf.has(p.id) : p.estado === filtro))
      .filter((p) => !q || [p.etiqueta, p.oficina, p.oficinaNombre, p.ubicacion, p.panel && `${p.panel}-${p.puertoPanel}`, p.nota].some((v) => v?.toLowerCase().includes(q)));
  }, [puertos, filtro, buscar, conCambios, conf]);

  const grupos = useMemo(() => {
    const m = new Map<string, Puerto[]>();
    for (const p of [...visibles].sort((a, b) => compararOficina(a.oficina, b.oficina))) {
      const k = p.oficina ? `${p.oficina}${p.oficinaNombre ? ` · ${p.oficinaNombre}` : ''}` : 'Sin oficina';
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return Array.from(m.entries());
  }, [visibles]);

  if (!datos || !datos.activo) return null;

  const abrir = (p: Puerto | Borrador) => {
    const b: Borrador = { ...VACIO, ...p };
    setEtiquetaAuto(!!b.etiqueta && b.etiqueta === sugerirEtiqueta(b));
    setEditando(b);
  };
  const cambiar = (c: Partial<Borrador>) => setEditando((e) => {
    if (!e) return e;
    const n = { ...e, ...c };
    if (etiquetaAuto && ('panel' in c || 'puertoPanel' in c || 'oficina' in c)) n.etiqueta = sugerirEtiqueta(n);
    return n;
  });

  const llamar = async (url: string, method: string, body?: any) => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { onSesionVencida?.(); return null; }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(d?.error ?? 'No se pudo guardar'); return null; }
    return d;
  };

  const guardar = async () => {
    if (!editando) return;
    setGuardando(true);
    try {
      const { id, ...campos } = editando;
      const d = id ? await llamar(`${api}/${id}`, 'PATCH', campos) : await llamar(api, 'POST', { accion: 'crear', ...campos });
      if (!d) return;
      toast.success('Guardado');
      setEditando(null);
      await cargar();
    } finally { setGuardando(false); }
  };

  const borrar = async () => {
    if (!editando?.id) return;
    setGuardando(true);
    try {
      const d = await llamar(`${api}/${editando.id}`, 'DELETE');
      if (!d) return;
      toast.success('Cable quitado');
      setEditando(null);
      await cargar();
    } finally { setGuardando(false); }
  };

  const guardarRack = async () => {
    if (!rackEdit) return;
    setGuardando(true);
    try {
      const d = await llamar(api, 'POST', { accion: 'rack', rack: rackEdit });
      if (!d) return;
      toast.success('Rack guardado');
      setRackEdit(null);
      await cargar();
    } finally { setGuardando(false); }
  };

  const hacerImportar = async () => {
    if (!importar) return;
    setGuardando(true);
    try {
      const d = await llamar(api, 'POST', { accion: 'importar', texto: importar.texto, reemplazar: importar.reemplazar });
      if (!d) return;
      toast.success(`${d.importados} cables importados${d.rack ? ' y rack actualizado' : ''}`);
      setImportar(null);
      await cargar();
    } finally { setGuardando(false); }
  };

  const fijarPlan = async () => {
    const d = await llamar(api, 'POST', { accion: 'fijar_plan' });
    if (d) { toast.success('Lo que hay ahora quedó como plan'); await cargar(); }
  };

  const descargarCsv = () => {
    const blob = new Blob(['\uFEFF' + aCsv(puertos)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Mapa-puertos-${(datos.proyecto?.nombre ?? 'proyecto').replace(/[^\w-]+/g, '-')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const generarPdf = async () => {
    setGenerando(true);
    try {
      const [{ generarMapaPuertosPDF }, cfg] = await Promise.all([
        import('@/lib/mapa-puertos-pdf'),
        fetch('/api/configuracion').then((r) => r.json()).catch(() => ({})),
      ]);
      const blob = await generarMapaPuertosPDF({
        empresa: cfg?.config ?? {}, proyecto: datos.proyecto ?? { nombre: '', cliente: null, ubicacion: null }, rack, puertos,
      });
      if (pdf) URL.revokeObjectURL(pdf.url);
      setPdf({ url: URL.createObjectURL(blob), blob });
    } catch (e) {
      console.error(e);
      toast.error('No se pudo generar el PDF');
    } finally { setGenerando(false); }
  };

  const nombrePdf = `Reporte-entrega-mapa-de-puertos-${(datos.proyecto?.nombre ?? 'proyecto').replace(/[^\w-]+/g, '-')}.pdf`;

  const guardarEnReportes = async () => {
    if (!pdf || !projectId) return;
    const fd = new FormData();
    fd.append('archivos', new File([pdf.blob], nombrePdf, { type: 'application/pdf' }));
    const r = await fetch(`/api/projects/${projectId}/reportes`, { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(d?.error ?? 'No se pudo guardar'); return; }
    toast.success('Guardado en Reporte de entrega');
    window.dispatchEvent(new Event('reportes-entrega:recargar'));
  };

  // Cuadro de un puerto del panel.
  const celdaPanel = (f: FilaRack, n: number) => {
    const cab = occ.panel.get(`${f.nombre}#${n}`) ?? [];
    const p = cab[0];
    const choque = cab.length > 1;
    const clase = !p ? 'bg-gray-100 text-gray-400 border-gray-300'
      : choque ? 'bg-orange-200 text-orange-900 border-orange-500'
      : p.estado === 'sin_patch' ? 'bg-red-50 text-red-700 border-red-400'
      : p.estado === 'por_hacer' ? 'bg-amber-50 text-amber-800 border-amber-400'
      : p.tipo === 'ap' ? 'bg-violet-50 text-violet-800 border-violet-400'
      : 'bg-white text-gray-900 border-gray-500';
    return (
      <button
        key={n}
        type="button"
        onClick={() => (p ? abrir(p) : setAsignar({ panel: f.nombre, n }))}
        title={p ? `${p.etiqueta} · ${p.ubicacion ?? ''} · ${estadoCorto(p.estado)}` : `${f.nombre}-${n} libre`}
        className={`relative flex h-11 min-w-0 flex-col items-center justify-center overflow-hidden rounded border text-[10px] leading-tight ${clase} ${conCambios.has(p?.id ?? '') ? 'ring-2 ring-sky-400' : ''}`}
      >
        <span className="font-bold tabular-nums">{String(n).padStart(2, '0')}</span>
        <span className="max-w-full truncate px-0.5">{p ? etiquetaCorta(p) : 'libre'}</span>
        {p?.colorCord && p.estado === 'patcheado' && (
          <span className="absolute inset-x-0 bottom-0 h-1.5 border-t border-gray-500" style={{ background: HEX_CORD[p.colorCord] ?? '#ddd' }} />
        )}
      </button>
    );
  };

  const celdaSwitch = (f: FilaRack, n: number) => {
    const p = (occ.sw.get(`${f.nombre}#${n}`) ?? [])[0];
    const hex = p?.colorCord ? HEX_CORD[p.colorCord] : null;
    const oscuro = !!p?.colorCord && OSCUROS.includes(p.colorCord);
    const { col, fila } = posicionSwitch(n);
    return (
      <button
        key={n}
        type="button"
        onClick={() => (p ? abrir(p) : setAsignar({ sw: f.nombre, n }))}
        style={{ gridColumn: col + 1, gridRow: fila + 1, background: p ? hex ?? '#fff' : undefined, color: p ? (oscuro ? '#fff' : '#0d47a1') : undefined }}
        title={p ? `${f.nombre} puerto ${n}: ${p.etiqueta}` : `${f.nombre} puerto ${n} libre`}
        className={`flex h-8 min-w-0 flex-col items-center justify-center overflow-hidden rounded-sm border border-blue-900 text-[9px] leading-none ${p ? '' : 'bg-blue-50 text-blue-900/60'}`}
      >
        <span className="font-bold">{n}</span>
        {p && <span className="max-w-full truncate">{etiquetaCorta(p)}</span>}
      </button>
    );
  };

  const sinPanel = puertos.filter((p) => !p.panel || !p.puertoPanel);
  const sinSwitch = puertos.filter((p) => p.panel && (!p.switchNombre || !p.puertoSwitch) && p.estado !== 'sin_patch' && p.estado !== 'fuera_panel');

  const contenido = (
    <div className="space-y-4">
      {/* Resumen */}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {[
          { id: 'todos', label: `Todos ${res.total}` },
          ...ESTADOS_PUERTO.map((e) => ({ id: e.id, label: `${e.corto} ${res[e.id] ?? 0}` })),
          { id: 'cambios', label: `Cambios ${conCambios.size}` },
          ...(conf.size ? [{ id: 'conflictos', label: `Choques ${conf.size}` }] : []),
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFiltro(c.id)}
            className={`rounded-full border px-2.5 py-1 font-medium ${filtro === c.id ? 'border-primary bg-primary text-primary-foreground' : c.id === 'conflictos' ? 'border-orange-400 bg-orange-50 text-orange-800' : 'bg-background'}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5 text-sm">
          <button type="button" className={`rounded-md px-3 py-1 ${vista === 'rack' ? 'bg-primary text-primary-foreground' : ''}`} onClick={() => setVista('rack')}>Rack</button>
          <button type="button" className={`rounded-md px-3 py-1 ${vista === 'lista' ? 'bg-primary text-primary-foreground' : ''}`} onClick={() => setVista('lista')}>Lista</button>
        </div>
        <Button variant="outline" size="sm" onClick={() => abrir({ ...VACIO })}><Plus className="mr-1 h-4 w-4" /> Cable</Button>
        <Button variant="outline" size="sm" onClick={() => setRackEdit(rack.map((f) => ({ ...f })))}><Server className="mr-1 h-4 w-4" /> Filas del rack</Button>
        {oficina && (
          <>
            <Button variant="outline" size="sm" onClick={() => setImportar({ texto: '', reemplazar: puertos.length === 0 })}><Upload className="mr-1 h-4 w-4" /> Importar</Button>
            {puertos.length > 0 && <Button variant="outline" size="sm" onClick={descargarCsv}><Download className="mr-1 h-4 w-4" /> CSV</Button>}
            {puertos.length > 0 && <Button variant="outline" size="sm" onClick={fijarPlan} title="Lo que hay ahora pasa a ser el plan: los cambios se cuentan desde aquí">Fijar como plan</Button>}
            {puertos.length > 0 && (
              <Button size="sm" onClick={generarPdf} disabled={generando}>
                {generando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileText className="mr-1 h-4 w-4" />} Reporte PDF
              </Button>
            )}
          </>
        )}
      </div>

      {conf.size > 0 && (
        <p className="flex items-start gap-2 rounded-lg border border-orange-300 bg-orange-50 p-2 text-xs text-orange-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Hay {conf.size} cables en un puerto que ya usa otro cable. Toca &quot;Choques&quot; para verlos.
        </p>
      )}

      {puertos.length === 0 && (
        <p className="rounded-lg border bg-background p-4 text-sm text-muted-foreground">
          {oficina ? 'Este proyecto todavía no tiene mapa de puertos. Usa "Importar" (CSV o JSON) o agrega los cables uno a uno.' : 'La oficina todavía no ha cargado el mapa de puertos. Puedes agregar los cables con "+ Cable".'}
        </p>
      )}

      {vista === 'rack' && (
        <div className="space-y-2">
          {rack.length === 0 && <p className="text-sm text-muted-foreground">Agrega las filas del rack (patch panels y switches) con &quot;Filas del rack&quot;.</p>}
          {rack.map((f) => (
            <div key={f.id} className="rounded-lg border bg-background p-2">
              <div className="mb-1 flex items-baseline gap-2">
                <span className="font-semibold">{f.nombre}</span>
                {f.nota && <span className="text-xs text-muted-foreground">{f.nota}</span>}
              </div>
              {f.tipo === 'otro' && <div className="rounded bg-gray-400 px-2 py-1.5 text-xs font-medium text-white">{f.nombre}</div>}
              {f.tipo === 'panel' && (
                <div className="grid grid-cols-12 gap-0.5 xl:grid-cols-[repeat(24,minmax(0,1fr))]">
                  {Array.from({ length: f.puertos }, (_, i) => celdaPanel(f, i + 1))}
                </div>
              )}
              {f.tipo === 'switch' && (
                <div className="overflow-x-auto rounded bg-blue-700 p-1">
                  <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${Math.ceil(f.puertos / 2)}, minmax(2.1rem, 1fr))` }}>
                    {Array.from({ length: f.puertos }, (_, i) => celdaSwitch(f, i + 1))}
                  </div>
                </div>
              )}
            </div>
          ))}
          {rack.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              Panel: blanco = patcheado (la franja es el color del patch cord) · rojo = en el panel sin patch al switch · amarillo = por hacer · morado = AP · gris = libre · borde azul = cambiado respecto al plan. Toca un puerto para editarlo.
            </p>
          )}
          {(sinPanel.length > 0 || sinSwitch.length > 0) && (
            <div className="rounded-lg border bg-background p-2 text-xs">
              {sinPanel.length > 0 && (
                <p className="mb-1"><span className="font-semibold">Sin panel ({sinPanel.length}):</span>{' '}
                  {sinPanel.map((p) => <button key={p.id} type="button" className="mr-1.5 underline" onClick={() => abrir(p)}>{p.etiqueta}</button>)}
                </p>
              )}
              {sinSwitch.length > 0 && (
                <p><span className="font-semibold">En el panel, sin puerto de switch ({sinSwitch.length}):</span>{' '}
                  {sinSwitch.map((p) => <button key={p.id} type="button" className="mr-1.5 underline" onClick={() => abrir(p)}>{p.etiqueta}</button>)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {vista === 'lista' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar etiqueta, oficina, PPA-05…" className="pl-8" />
          </div>
          {grupos.length === 0 && puertos.length > 0 && <p className="text-sm text-muted-foreground">Nada con ese filtro.</p>}
          {grupos.map(([nombre, ps]) => (
            <div key={nombre}>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{nombre}</h3>
              <ul className="divide-y rounded-lg border bg-background">
                {ps.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => abrir(p)} className="flex w-full items-center gap-2 px-3 py-2 text-left active:bg-muted">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-semibold">{p.etiqueta}</span>
                          <CordPunto color={p.estado === 'patcheado' || p.estado === 'por_hacer' ? p.colorCord : null} />
                          {conf.has(p.id) && <AlertTriangle className="h-3.5 w-3.5 text-orange-600" />}
                          {conCambios.has(p.id) && <span className="rounded bg-sky-100 px-1 text-[10px] text-sky-800">{p.plan ? 'cambiado' : 'agregado'}</span>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {[p.ubicacion, p.panel && p.puertoPanel ? `${p.panel}-${String(p.puertoPanel).padStart(2, '0')}` : 'sin panel',
                            p.switchNombre && p.puertoSwitch && p.estado !== 'sin_patch' ? `${p.switchNombre} p${p.puertoSwitch}` : null, p.nota].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${ESTADO_CLASE[p.estado] ?? ''}`}>{estadoCorto(p.estado)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* PDF listo */}
      {pdf && oficina && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm">
          <FileText className="h-4 w-4 text-emerald-700" />
          <span className="flex-1">Reporte listo: rack, cables, cambios en obra y pendientes.</span>
          <Button size="sm" variant="outline" asChild><a href={pdf.url} target="_blank" rel="noreferrer">Ver</a></Button>
          <Button size="sm" variant="outline" asChild><a href={pdf.url} download={nombrePdf}>Descargar</a></Button>
          {projectId && <Button size="sm" onClick={guardarEnReportes}>Guardar en Reporte de entrega</Button>}
        </div>
      )}

      {/* Editar cable */}
      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          {editando && (() => {
            const original = editando.id ? puertos.find((p) => p.id === editando.id) : null;
            const plan = original?.plan;
            const cambios = original ? cambiosVsPlan({ ...editando, plan: original.plan ?? null } as any) : [];
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="font-mono">{editando.etiqueta || 'Cable nuevo'}</DialogTitle>
                  <DialogDescription>
                    {original?.actualizadoPor ? `Último cambio: ${original.actualizadoPor}` : 'Anota cómo queda el cable en el rack.'}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-1.5">
                    {ESTADOS_PUERTO.map((e) => (
                      <button key={e.id} type="button" onClick={() => cambiar({ estado: e.id })}
                        className={`rounded-lg border px-2 py-2 text-xs font-medium ${editando.estado === e.id ? 'border-primary ring-2 ring-primary ' + (ESTADO_CLASE[e.id] ?? '') : 'bg-background'}`}>
                        {e.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="col-span-1">
                      <span className="text-xs text-muted-foreground">Panel</span>
                      <select className="mt-0.5 h-9 w-full rounded-md border bg-background px-2" value={editando.panel ?? ''} onChange={(e) => cambiar({ panel: e.target.value || null })}>
                        <option value="">—</option>
                        {Array.from(new Set([...paneles.map((f) => f.nombre), ...(editando.panel ? [editando.panel] : [])])).map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <label>
                      <span className="text-xs text-muted-foreground">Puerto panel</span>
                      <Input type="number" inputMode="numeric" min={1} max={96} value={editando.puertoPanel ?? ''} onChange={(e) => cambiar({ puertoPanel: e.target.value ? Number(e.target.value) : null })} />
                    </label>
                    <label>
                      <span className="text-xs text-muted-foreground">Patch cord</span>
                      <select className="mt-0.5 h-9 w-full rounded-md border bg-background px-2" value={editando.colorCord ?? ''} onChange={(e) => cambiar({ colorCord: e.target.value || null })}>
                        <option value="">—</option>
                        {COLORES_CORD.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label>
                      <span className="text-xs text-muted-foreground">Switch</span>
                      <select className="mt-0.5 h-9 w-full rounded-md border bg-background px-2" value={editando.switchNombre ?? ''} onChange={(e) => cambiar({ switchNombre: e.target.value || null })}>
                        <option value="">—</option>
                        {Array.from(new Set([...switches.map((f) => f.nombre), ...(editando.switchNombre ? [editando.switchNombre] : [])])).map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <label>
                      <span className="text-xs text-muted-foreground">Puerto switch</span>
                      <Input type="number" inputMode="numeric" min={1} max={96} value={editando.puertoSwitch ?? ''} onChange={(e) => cambiar({ puertoSwitch: e.target.value ? Number(e.target.value) : null })} />
                    </label>
                    <label>
                      <span className="text-xs text-muted-foreground">Tipo</span>
                      <select className="mt-0.5 h-9 w-full rounded-md border bg-background px-2" value={editando.tipo} onChange={(e) => cambiar({ tipo: e.target.value })}>
                        {TIPOS_PUERTO.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="col-span-2">
                      <span className="text-xs text-muted-foreground">Etiqueta</span>
                      <div className="flex gap-1">
                        <Input value={editando.etiqueta} onChange={(e) => { setEtiquetaAuto(false); cambiar({ etiqueta: e.target.value }); }} className="font-mono" />
                        <Button type="button" variant="outline" size="icon" title="Etiqueta según la regla: panel-oficina-puerto"
                          onClick={() => { setEtiquetaAuto(true); cambiar({ etiqueta: sugerirEtiqueta(editando) }); }}>
                          <Wand2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </label>
                    <label>
                      <span className="text-xs text-muted-foreground">Oficina</span>
                      <Input value={editando.oficina ?? ''} onChange={(e) => cambiar({ oficina: e.target.value || null })} placeholder="O-01" />
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-xs text-muted-foreground">Ubicación</span>
                    <Input value={editando.ubicacion ?? ''} onChange={(e) => cambiar({ ubicacion: e.target.value || null })} placeholder="Escritorio, pared norte…" />
                  </label>
                  {oficina && (
                    <label className="block">
                      <span className="text-xs text-muted-foreground">Nombre de la oficina</span>
                      <Input value={editando.oficinaNombre ?? ''} onChange={(e) => cambiar({ oficinaNombre: e.target.value || null })} />
                    </label>
                  )}
                  <label className="block">
                    <span className="text-xs text-muted-foreground">Nota</span>
                    <Textarea rows={2} value={editando.nota ?? ''} onChange={(e) => cambiar({ nota: e.target.value || null })} placeholder="Ej. se movió al puerto 7 porque el 5 no daba continuidad" />
                  </label>
                  {plan && cambios.length > 0 && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-2 text-xs text-sky-900">
                      <p className="font-semibold">Cambios respecto al plan (salen en el reporte):</p>
                      <ul className="mt-0.5 list-disc pl-4">{cambios.map((c) => <li key={c.campo}>{c.campo}: {c.antes} → {c.ahora}</li>)}</ul>
                    </div>
                  )}
                  {editando.id && !plan && <p className="text-xs text-sky-800">Cable agregado en obra (no estaba en el plan).</p>}
                </div>
                <DialogFooter className="gap-2 sm:justify-between">
                  {oficina && editando.id ? (
                    <Button variant="ghost" size="sm" onClick={borrar} disabled={guardando}><Trash2 className="mr-1 h-4 w-4" /> Quitar</Button>
                  ) : <span />}
                  <Button onClick={guardar} disabled={guardando || !editando.etiqueta.trim()}>
                    {guardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />} Guardar
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Puerto libre: asignar un cable */}
      <Dialog open={!!asignar} onOpenChange={(o) => !o && setAsignar(null)}>
        <DialogContent className="sm:max-w-md">
          {asignar && (() => {
            const donde = asignar.panel ? `${asignar.panel}-${String(asignar.n).padStart(2, '0')}` : `${asignar.sw} puerto ${asignar.n}`;
            const candidatos = asignar.panel ? sinPanel : puertos.filter((p) => p.panel && !(p.switchNombre && p.puertoSwitch && p.estado === 'patcheado'));
            return (
              <>
                <DialogHeader>
                  <DialogTitle>{donde} está libre</DialogTitle>
                  <DialogDescription>Elige qué cable quedó aquí, o crea uno nuevo.</DialogDescription>
                </DialogHeader>
                <div className="max-h-[50vh] space-y-1 overflow-y-auto">
                  {candidatos.length === 0 && <p className="text-sm text-muted-foreground">No hay cables sin {asignar.panel ? 'panel' : 'switch'}.</p>}
                  {candidatos.map((p) => (
                    <button key={p.id} type="button" className="flex w-full items-center justify-between rounded border px-2 py-1.5 text-left text-sm active:bg-muted"
                      onClick={() => {
                        setAsignar(null);
                        abrir(asignar.panel ? { ...p, panel: asignar.panel, puertoPanel: asignar.n } : { ...p, switchNombre: asignar.sw!, puertoSwitch: asignar.n, estado: 'patcheado' });
                      }}>
                      <span className="font-mono">{p.etiqueta}</span>
                      <span className="truncate pl-2 text-xs text-muted-foreground">{p.ubicacion}</span>
                    </button>
                  ))}
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => {
                    setAsignar(null);
                    abrir(asignar.panel ? { ...VACIO, panel: asignar.panel, puertoPanel: asignar.n } : { ...VACIO, switchNombre: asignar.sw!, puertoSwitch: asignar.n, estado: 'patcheado' });
                  }}><Plus className="mr-1 h-4 w-4" /> Cable nuevo aquí</Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Filas del rack */}
      <Dialog open={!!rackEdit} onOpenChange={(o) => !o && setRackEdit(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Filas del rack</DialogTitle>
            <DialogDescription>De arriba hacia abajo. Los nombres de panel y switch (PPA, SW1…) son los que se eligen en cada cable.</DialogDescription>
          </DialogHeader>
          {rackEdit && (
            <div className="space-y-2">
              {rackEdit.map((f, i) => (
                <div key={f.id} className="flex flex-wrap items-center gap-1.5 rounded border p-1.5">
                  <select className="h-9 rounded-md border bg-background px-1 text-sm" value={f.tipo}
                    onChange={(e) => setRackEdit(rackEdit.map((x, j) => (j === i ? { ...x, tipo: e.target.value as FilaRack['tipo'], puertos: e.target.value === 'switch' ? 48 : e.target.value === 'panel' ? 24 : 0 } : x)))}>
                    <option value="panel">Patch panel</option>
                    <option value="switch">Switch</option>
                    <option value="otro">Otro equipo</option>
                  </select>
                  <Input className="h-9 w-28 flex-1" value={f.nombre} placeholder="PPA" onChange={(e) => setRackEdit(rackEdit.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} />
                  {f.tipo !== 'otro' && (
                    <Input className="h-9 w-16" type="number" min={1} max={96} value={f.puertos} title="Puertos"
                      onChange={(e) => setRackEdit(rackEdit.map((x, j) => (j === i ? { ...x, puertos: Number(e.target.value) } : x)))} />
                  )}
                  <Input className="h-9 w-full sm:w-40" value={f.nota ?? ''} placeholder="Nota (modelo, nivel…)" onChange={(e) => setRackEdit(rackEdit.map((x, j) => (j === i ? { ...x, nota: e.target.value } : x)))} />
                  <div className="ml-auto flex">
                    <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => { const r = [...rackEdit]; [r[i - 1], r[i]] = [r[i], r[i - 1]]; setRackEdit(r); }}><ArrowUp className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" disabled={i === rackEdit.length - 1} onClick={() => { const r = [...rackEdit]; [r[i + 1], r[i]] = [r[i], r[i + 1]]; setRackEdit(r); }}><ArrowDown className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => setRackEdit(rackEdit.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                {(['panel', 'switch', 'otro'] as const).map((t) => (
                  <Button key={t} variant="outline" size="sm" onClick={() => setRackEdit([...rackEdit, {
                    id: `n${Date.now()}`, tipo: t, puertos: t === 'switch' ? 48 : t === 'panel' ? 24 : 0,
                    nombre: t === 'panel' ? `PP${String.fromCharCode(65 + rackEdit.filter((x) => x.tipo === 'panel').length)}` : t === 'switch' ? `SW${rackEdit.filter((x) => x.tipo === 'switch').length + 1}` : '',
                  }])}>
                    <Plus className="mr-1 h-4 w-4" /> {t === 'panel' ? 'Patch panel' : t === 'switch' ? 'Switch' : 'Otro equipo'}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={guardarRack} disabled={guardando}>{guardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />} Guardar rack</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Importar (oficina) */}
      <Dialog open={!!importar} onOpenChange={(o) => !o && setImportar(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Importar mapa de puertos</DialogTitle>
            <DialogDescription>
              CSV con encabezados (etiqueta, oficina, oficinaNombre, ubicacion, tipo, panel, puertoPanel, switch, puertoSwitch, cord, estado, nota) o JSON {'{ rack, puertos }'}. Lo importado queda como plan.
            </DialogDescription>
          </DialogHeader>
          {importar && (
            <div className="space-y-2">
              <input ref={archivo} type="file" accept=".csv,.json,.txt,text/csv,application/json" className="hidden"
                onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImportar({ ...importar, texto: await f.text() }); e.target.value = ''; }} />
              <Button variant="outline" size="sm" onClick={() => archivo.current?.click()}><Upload className="mr-1 h-4 w-4" /> Elegir archivo</Button>
              <Textarea rows={8} className="font-mono text-xs" value={importar.texto} onChange={(e) => setImportar({ ...importar, texto: e.target.value })} placeholder="o pega aquí el CSV / JSON" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={importar.reemplazar} onChange={(e) => setImportar({ ...importar, reemplazar: e.target.checked })} />
                Reemplazar los {puertos.length} cables actuales
              </label>
            </div>
          )}
          <DialogFooter>
            <Button onClick={hacerImportar} disabled={guardando || !importar?.texto.trim()}>{guardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Upload className="mr-1 h-4 w-4" />} Importar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
  return marco ? <>{marco(contenido, { total: puertos.length })}</> : contenido;
}
