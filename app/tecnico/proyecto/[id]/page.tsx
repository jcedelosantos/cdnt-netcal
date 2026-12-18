'use client';

// Checklist del proyecto en el celular del técnico: marcar avance, nota y foto. Sin precios.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { ArrowLeft, Camera, CheckCircle2, Loader2, Minus, Plus, AlertTriangle, Briefcase, ChevronDown, Image as ImageIcon, Network, ChevronRight } from 'lucide-react';
import { CATEGORIAS_PREP } from '@/lib/preparacion-obra';
import { ESTADO_LABEL, fraccionTarea, tipoSiAporta } from '@/lib/avance-obra';

interface Tarea {
  id: string; zonaId: string | null; tipo: string; nombre: string; unidad: string | null;
  cantidadTotal: number; cantidadHecha: number; estado: string; notaRevision: string | null;
  responsable: string | null; mia: boolean;
}
interface ItemPrep { id: string; categoria: string; nombre: string; cantidad: number; unidad: string | null; nota: string | null; listo: boolean; listoPor: string | null }
interface Datos {
  tecnico: { id: string; nombre: string };
  mapaPuertos: { cables: number } | null;
  proyecto: { id: string; nombre: string; cliente: string | null; ubicacion: string | null; porcentaje: number };
  zonas: { id: string; nombre: string }[];
  preparacion: ItemPrep[];
  tareas: Tarea[];
  hoy: { id: string; tareaId: string; cantidad: number; estado: string; nota: string | null; conFoto: boolean; createdAt: string }[];
}

const ESTADO_COLOR: Record<string, string> = {
  pendiente: 'bg-gray-100 text-gray-700',
  en_progreso: 'bg-blue-100 text-blue-700',
  completada: 'bg-emerald-100 text-emerald-700',
  aprobada: 'bg-emerald-600 text-white',
  devuelta: 'bg-red-100 text-red-700',
};

/** Reduce la foto del celular (a menudo 4-8 MB) a JPEG de 1600 px antes de subirla. */
async function comprimirFoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    return blob ?? file;
  } catch {
    return file;
  }
}

export default function TecnicoProyecto({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [soloMias, setSoloMias] = useState(false);
  const [ocultarHechas, setOcultarHechas] = useState(false);
  const [abierta, setAbierta] = useState<Tarea | null>(null);
  const [cantidad, setCantidad] = useState(0);
  const [completada, setCompletada] = useState(false);
  const [nota, setNota] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [prepAbierta, setPrepAbierta] = useState<boolean | null>(null);

  const cargar = useCallback(async () => {
    const res = await fetch(`/api/tecnico/proyectos/${params.id}`, { cache: 'no-store' });
    if (res.status === 401) { router.replace('/tecnico'); return; }
    if (!res.ok) { toast.error('No se pudo abrir el proyecto'); router.replace('/tecnico'); return; }
    setDatos(await res.json());
  }, [params.id, router]);
  useEffect(() => { cargar(); }, [cargar]);

  const grupos = useMemo(() => {
    if (!datos) return [];
    const visibles = datos.tareas.filter((t) => (!soloMias || t.mia) && (!ocultarHechas || !['completada', 'aprobada'].includes(t.estado)));
    const g: { nombre: string; tareas: Tarea[] }[] = [];
    const sinZona = visibles.filter((t) => !t.zonaId || !datos.zonas.some((z) => z.id === t.zonaId));
    if (sinZona.length) g.push({ nombre: datos.zonas.length ? 'General' : 'Tareas', tareas: sinZona });
    for (const z of datos.zonas) {
      const ts = visibles.filter((t) => t.zonaId === z.id);
      if (ts.length) g.push({ nombre: z.nombre, tareas: ts });
    }
    return g;
  }, [datos, soloMias, ocultarHechas]);

  const marcarPrep = async (i: ItemPrep) => {
    setDatos((d) => d && { ...d, preparacion: d.preparacion.map((x) => (x.id === i.id ? { ...x, listo: !i.listo } : x)) });
    const res = await fetch(`/api/tecnico/preparacion/${i.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listo: !i.listo }),
    });
    if (res.status === 401) { router.replace('/tecnico'); return; }
    if (!res.ok) toast.error('No se pudo guardar');
    await cargar();
  };

  const abrir = (t: Tarea) => {
    if (t.estado === 'aprobada') { toast.info('Esta tarea ya fue aprobada por la oficina.'); return; }
    setAbierta(t); setCantidad(0); setCompletada(false); setNota(''); setFoto(null);
  };

  const enviar = async () => {
    if (!abierta) return;
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.set('cantidad', String(cantidad));
      if (completada) fd.set('completada', '1');
      if (nota.trim()) fd.set('nota', nota.trim());
      if (foto) fd.set('foto', await comprimirFoto(foto), 'foto.jpg');
      const res = await fetch(`/api/tecnico/tareas/${abierta.id}/avance`, { method: 'POST', body: fd });
      const d = await res.json().catch(() => ({}));
      if (res.status === 401) { router.replace('/tecnico'); return; }
      if (!res.ok) { toast.error(d?.error ?? 'No se pudo guardar'); return; }
      toast.success(d.estado === 'completada' ? '¡Tarea completada!' : 'Avance guardado');
      setAbierta(null);
      await cargar();
    } finally {
      setEnviando(false);
    }
  };

  if (!datos) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  const p = datos.proyecto;
  const tareaPorId = new Map(datos.tareas.map((t) => [t.id, t]));
  const multiple = abierta ? abierta.cantidadTotal > 1 : false;
  const restante = abierta ? Math.max(0, abierta.cantidadTotal - abierta.cantidadHecha) : 0;

  return (
    <main className="mx-auto max-w-lg px-4 pb-24 pt-4">
      <Link href="/tecnico" className="mb-3 inline-flex items-center text-sm text-muted-foreground"><ArrowLeft className="mr-1 h-4 w-4" /> Mis proyectos</Link>
      <header className="mb-4 rounded-xl border bg-background p-4 shadow-sm">
        <h1 className="font-display text-lg font-bold">{p.nombre}</h1>
        {(p.cliente || p.ubicacion) && <p className="text-xs text-muted-foreground">{[p.cliente, p.ubicacion].filter(Boolean).join(' · ')}</p>}
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${p.porcentaje}%` }} /></div>
          <span className="font-semibold tabular-nums">{p.porcentaje}%</span>
        </div>
      </header>

      {datos.mapaPuertos && (
        <Link href={`/tecnico/proyecto/${p.id}/puertos`} className="mb-4 flex items-center gap-3 rounded-xl border bg-background p-4 shadow-sm active:bg-muted">
          <Network className="h-5 w-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Mapa de puertos</span>
            <span className="block text-xs text-muted-foreground">
              {datos.mapaPuertos.cables ? `${datos.mapaPuertos.cables} cables: panel, switch y patch cord de cada uno` : 'Rack y patcheo: anota cómo queda cada cable'}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </Link>
      )}

      {datos.preparacion.length > 0 && (() => {
        const prep = datos.preparacion;
        const listos = prep.filter((i) => i.listo).length;
        const completa = listos === prep.length;
        // Abierta mientras falte algo por cargar; se puede abrir/cerrar a mano.
        const abiertaPrep = prepAbierta ?? !completa;
        return (
          <section className={`mb-4 rounded-xl border bg-background shadow-sm ${completa ? 'border-emerald-300' : ''}`}>
            <button type="button" className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setPrepAbierta(!abiertaPrep)}>
              <Briefcase className={`h-5 w-5 shrink-0 ${completa ? 'text-emerald-600' : 'text-primary'}`} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Antes de salir</p>
                <p className="text-xs text-muted-foreground">{completa ? 'Todo cargado' : `${listos} de ${prep.length} cargados: revisa que todo vaya en el vehículo`}</p>
              </div>
              <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${abiertaPrep ? 'rotate-180' : ''}`} />
            </button>
            {abiertaPrep && (
              <div className="space-y-3 border-t px-4 pb-4 pt-3">
                {CATEGORIAS_PREP.map((c) => {
                  const de = prep.filter((i) => i.categoria === c.id);
                  if (!de.length) return null;
                  return (
                    <div key={c.id}>
                      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.label}</h3>
                      <ul className="space-y-1">
                        {de.map((i) => (
                          <li key={i.id}>
                            <label className="flex items-center gap-3 rounded-lg px-1 py-2 active:bg-muted">
                              <input type="checkbox" className="h-6 w-6 shrink-0 accent-emerald-600" checked={i.listo} onChange={() => marcarPrep(i)} />
                              <span className="min-w-0 flex-1">
                                <span className={`block text-sm ${i.listo ? 'text-muted-foreground line-through' : ''}`}>{i.nombre}</span>
                                {i.nota && <span className="block text-xs text-muted-foreground">{i.nota}</span>}
                              </span>
                              {i.cantidad > 1 && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{i.cantidad} {i.unidad ?? ''}</span>}
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })()}

      <div className="mb-4 flex gap-2 text-sm">
        <Button variant={soloMias ? 'default' : 'outline'} size="sm" onClick={() => setSoloMias(!soloMias)}>Solo las mías</Button>
        <Button variant={ocultarHechas ? 'default' : 'outline'} size="sm" onClick={() => setOcultarHechas(!ocultarHechas)}>Ocultar hechas</Button>
      </div>

      {datos.tareas.length === 0 && <p className="rounded-lg border bg-background p-4 text-sm text-muted-foreground">La oficina aún no ha cargado el checklist de este proyecto.</p>}
      {datos.tareas.length > 0 && grupos.length === 0 && <p className="text-sm text-muted-foreground">No hay tareas con ese filtro.</p>}

      {grupos.map((g) => (
        <section key={g.nombre} className="mb-5">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{g.nombre}</h2>
          <ul className="space-y-2">
            {g.tareas.map((t) => {
              const pct = Math.round(fraccionTarea(t) * 100);
              const hecha = ['completada', 'aprobada'].includes(t.estado);
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => abrir(t)}
                    className={`w-full rounded-xl border bg-background p-4 text-left shadow-sm active:bg-muted ${t.estado === 'devuelta' ? 'border-red-300' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className={`font-medium ${hecha ? 'text-muted-foreground line-through' : ''}`}>{t.nombre}</p>
                        <p className="text-xs text-muted-foreground">
                          {[tipoSiAporta(t), t.mia ? 'A tu cargo' : t.responsable].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      {hecha ? <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                        : <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${ESTADO_COLOR[t.estado] ?? ''}`}>{ESTADO_LABEL[t.estado]}</span>}
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {t.cantidadTotal > 1 || t.unidad ? `${t.cantidadHecha}/${t.cantidadTotal} ${t.unidad ?? ''}` : `${pct}%`}
                      </span>
                    </div>
                    {t.estado === 'devuelta' && t.notaRevision && (
                      <p className="mt-2 flex gap-1 rounded bg-red-50 px-2 py-1 text-xs text-red-700"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {t.notaRevision}</p>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {datos.hoy.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Lo que registraste hoy</h2>
          <ul className="divide-y rounded-xl border bg-background text-sm">
            {datos.hoy.map((a) => {
              const t = tareaPorId.get(a.tareaId);
              return (
                <li key={a.id} className="px-4 py-2">
                  <span className="text-xs text-muted-foreground">
                    {new Date(a.createdAt).toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Santo_Domingo' })}
                  </span>{' '}
                  {a.cantidad > 0 && (t?.cantidadTotal ?? 1) > 1 ? `+${a.cantidad} ${t?.unidad ?? ''} · ` : ''}{t?.nombre ?? 'Tarea'}
                  {a.estado === 'completada' ? ' · completada' : ''}{a.conFoto ? ' · 📷' : ''}
                  {a.nota && <p className="text-xs text-muted-foreground">{a.nota}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Dialog open={!!abierta} onOpenChange={(o) => !o && setAbierta(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{abierta?.nombre}</DialogTitle>
            <DialogDescription>
              {multiple ? `Van ${abierta?.cantidadHecha} de ${abierta?.cantidadTotal} ${abierta?.unidad ?? ''}.` : 'Marca cuando la termines.'}
            </DialogDescription>
          </DialogHeader>
          {abierta && (
            <div className="space-y-4 text-sm">
              {multiple && !completada && (
                <div className="space-y-1">
                  <span>¿Cuántos {abierta.unidad ?? ''} hiciste ahora?</span>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="icon" className="h-12 w-12" onClick={() => setCantidad(Math.max(0, cantidad - 1))} aria-label="Menos"><Minus /></Button>
                    <Input inputMode="numeric" value={cantidad} className="h-12 text-center text-xl"
                      onChange={(e) => setCantidad(Math.min(restante, Math.max(0, parseInt(e.target.value.replace(/\D/g, '')) || 0)))} aria-label="Cantidad" />
                    <Button type="button" variant="outline" size="icon" className="h-12 w-12" onClick={() => setCantidad(Math.min(restante, cantidad + 1))} aria-label="Más"><Plus /></Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Faltan {restante - cantidad}.</p>
                </div>
              )}
              <label className="flex items-center gap-3 rounded-lg border p-3">
                <input type="checkbox" className="h-6 w-6 accent-emerald-600" checked={completada} onChange={(e) => setCompletada(e.target.checked)} />
                <span className="font-medium">Terminé esta tarea completa</span>
              </label>
              <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota (opcional): qué hiciste, qué falta, algún problema" rows={3} />
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">{foto ? `Foto: ${foto.name}` : 'Foto (opcional)'}</span>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3">
                    <Camera className="h-5 w-5 text-primary" /> <span>Tomar foto</span>
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3">
                    <ImageIcon className="h-5 w-5 text-primary" /> <span>De la galería</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
                  </label>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button className="h-12 w-full text-base" onClick={enviar} disabled={enviando || (!cantidad && !completada && !nota.trim() && !foto)}>
              {enviando ? 'Guardando…' : 'Guardar avance'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
