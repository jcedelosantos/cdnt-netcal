'use client';

// Sección "Avance de obra" del proyecto (oficina): checklist por zonas, técnicos con acceso y
// línea del tiempo por día. Aparece solo si el avance de obra está activado en Configuración.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { FadeIn } from '@/components/ui/animate';
import {
  HardHat, Plus, MoreVertical, CheckCircle2, Undo2, RotateCcw, Trash2, Edit, Sparkles, KeyRound,
  UserPlus, X, MessageCircle, Layers, Copy, Link2,
} from 'lucide-react';
import PreparacionObra from './preparacion-obra';
import RecibosTecnicos from './recibos-tecnicos';
import { ESTADO_LABEL, TIPOS_TAREA, diaRD, fraccionTarea, porcentajeAvance, tipoSiAporta } from '@/lib/avance-obra';

interface Tarea {
  id: string; zonaId: string | null; tipo: string; nombre: string; unidad: string | null;
  cantidadTotal: number; cantidadHecha: number; estado: string; notaRevision: string | null;
  tecnicoId: string | null; responsable: string | null;
}
interface Zona { id: string; nombre: string }
interface Avance {
  id: string; tareaId: string; tecnicoId: string | null; autor: string; cantidad: number;
  estado: string; nota: string | null; conFoto: boolean; createdAt: string;
}
interface Asignado { id: string; nombre: string; telefono: string | null; telefonoAcceso: string | null; accesoApp: boolean }
interface Datos {
  activo: boolean; zonas: Zona[]; tareas: Tarea[]; avances: Avance[];
  asignados: Asignado[]; tecnicos: { id: string; nombre: string; telefono: string | null }[];
}

const ESTADO_COLOR: Record<string, string> = {
  pendiente: 'bg-gray-100 text-gray-700',
  en_progreso: 'bg-blue-100 text-blue-700',
  completada: 'bg-emerald-100 text-emerald-700',
  aprobada: 'bg-emerald-600 text-white',
  devuelta: 'bg-red-100 text-red-700',
};

const selectCls = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

function Barra({ valor }: { valor: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${valor}%` }} />
    </div>
  );
}

const fmtDia = (dia: string) =>
  new Date(`${dia}T12:00:00-04:00`).toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtHora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Santo_Domingo' });

export default function AvanceObra({ projectId, nombreProyecto }: { projectId: string; nombreProyecto: string }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [tareaEdit, setTareaEdit] = useState<Partial<Tarea> & { nueva?: boolean } | null>(null);
  const [zonaDialog, setZonaDialog] = useState<{ id?: string; nombre: string; copiarDe: string } | null>(null);
  const [devolver, setDevolver] = useState<{ tarea: Tarea; nota: string } | null>(null);
  const [acceso, setAcceso] = useState<{ t: Asignado; telefono: string; pin: string; listo?: boolean } | null>(null);
  const [tecnicoNuevo, setTecnicoNuevo] = useState('');
  const [diasVisibles, setDiasVisibles] = useState(5);
  // Foto de evidencia abierta dentro de la página (en el celular, abrirla aparte dejaba sin forma de volver).
  const [foto, setFoto] = useState<string | null>(null);

  const base = `/api/projects/${projectId}/obra`;
  const cargar = useCallback(async () => {
    const res = await fetch(base);
    if (res.ok) setDatos(await res.json());
  }, [base]);
  useEffect(() => { cargar(); }, [cargar]);
  // Desde el panel /avance se llega con #avance-obra: bajar a la sección cuando ya cargó.
  const activo = !!datos?.activo;
  useEffect(() => {
    if (activo && window.location.hash === '#avance-obra') {
      setTimeout(() => document.getElementById('avance-obra')?.scrollIntoView({ behavior: 'smooth' }), 300);
    }
  }, [activo]);

  const llamar = async (url: string, method: string, body?: any, ok?: string) => {
    setOcupado(true);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error ?? 'No se pudo guardar'); return false; }
      if (ok) toast.success(ok);
      await cargar();
      return true;
    } finally {
      setOcupado(false);
    }
  };

  const grupos = useMemo(() => {
    if (!datos) return [];
    const g: { zona: Zona | null; tareas: Tarea[] }[] = [];
    const sinZona = datos.tareas.filter((t) => !t.zonaId || !datos.zonas.some((z) => z.id === t.zonaId));
    if (sinZona.length || !datos.zonas.length) g.push({ zona: null, tareas: sinZona });
    for (const z of datos.zonas) g.push({ zona: z, tareas: datos.tareas.filter((t) => t.zonaId === z.id) });
    return g;
  }, [datos]);

  const dias = useMemo(() => {
    if (!datos) return [];
    const porDia = new Map<string, Avance[]>();
    for (const a of datos.avances) {
      const d = diaRD(new Date(a.createdAt));
      porDia.set(d, [...(porDia.get(d) ?? []), a]);
    }
    return Array.from(porDia.entries());
  }, [datos]);

  if (!datos || !datos.activo) return null;

  const tareaPorId = new Map(datos.tareas.map((t) => [t.id, t]));
  const zonaPorId = new Map(datos.zonas.map((z) => [z.id, z.nombre]));
  const total = porcentajeAvance(datos.tareas);
  const libres = datos.tecnicos.filter((t) => !datos.asignados.some((a) => a.id === t.id));
  const urlTecnico = typeof window !== 'undefined' ? `${window.location.origin}/tecnico` : '/tecnico';

  const guardarTarea = async () => {
    if (!tareaEdit) return;
    const body = {
      nombre: tareaEdit.nombre, tipo: tareaEdit.tipo, zonaId: tareaEdit.zonaId ?? null, unidad: tareaEdit.unidad ?? '',
      cantidadTotal: tareaEdit.cantidadTotal ?? 1, tecnicoId: tareaEdit.tecnicoId ?? null,
      ...(tareaEdit.nueva ? {} : { cantidadHecha: tareaEdit.cantidadHecha }),
    };
    const ok = tareaEdit.nueva
      ? await llamar(base, 'POST', { accion: 'tarea', ...body }, 'Tarea agregada')
      : await llamar(`${base}/tareas/${tareaEdit.id}`, 'PATCH', body, 'Tarea guardada');
    if (ok) setTareaEdit(null);
  };

  const guardarZona = async () => {
    if (!zonaDialog) return;
    const ok = zonaDialog.id
      ? await llamar(`${base}/zonas/${zonaDialog.id}`, 'PATCH', { nombre: zonaDialog.nombre }, 'Zona guardada')
      : await llamar(base, 'POST', {
          accion: 'zona', nombre: zonaDialog.nombre,
          ...(zonaDialog.copiarDe !== 'no' ? { copiarDe: zonaDialog.copiarDe === 'general' ? null : zonaDialog.copiarDe } : {}),
        }, 'Zona agregada');
    if (ok) setZonaDialog(null);
  };

  const guardarAcceso = async (activo: boolean) => {
    if (!acceso) return;
    setOcupado(true);
    try {
      const res = await fetch(`/api/tecnicos/${acceso.t.id}/acceso`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activo, telefono: acceso.telefono, pin: acceso.pin }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error ?? 'No se pudo guardar'); return; }
      await cargar();
      if (!activo) { toast.success('Acceso quitado'); setAcceso(null); return; }
      toast.success('Acceso listo');
      setAcceso({ ...acceso, listo: true });
    } finally {
      setOcupado(false);
    }
  };

  const telLimpio = (t: string) => t.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const textoAcceso = (a: { t: Asignado; telefono: string; pin: string }) =>
    `Hola ${a.t.nombre.split(' ')[0]}, ya puedes marcar el avance de "${nombreProyecto}" desde tu celular.\n` +
    `Entra a ${urlTecnico} con tu número ${telLimpio(a.telefono)}` + (a.pin ? ` y el PIN ${a.pin}` : ' y tu PIN') + '.';
  const mensajeWhatsApp = (a: { t: Asignado; telefono: string; pin: string }) =>
    `https://wa.me/1${telLimpio(a.telefono)}?text=${encodeURIComponent(textoAcceso(a))}`;
  const copiar = async (texto: string, ok: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(ok);
    } catch {
      toast.error('No se pudo copiar; selecciónalo a mano.');
    }
  };

  return (
    <FadeIn>
      <PreparacionObra projectId={projectId} nombreProyecto={nombreProyecto} />
      <Card className="mb-6 scroll-mt-20" id="avance-obra">
        <CardHeader className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="font-display flex items-center gap-2">
              <HardHat className="w-5 h-5 text-primary" /> Avance de obra
            </CardTitle>
            <div className="grid grid-flow-col auto-cols-fr gap-2 sm:flex">
              <Button variant="outline" size="sm" onClick={() => setZonaDialog({ nombre: '', copiarDe: datos.tareas.length ? 'general' : 'no' })}>
                <Layers className="w-4 h-4 mr-1" /> Zona
              </Button>
              <Button variant="outline" size="sm" onClick={() => setTareaEdit({ nueva: true, tipo: 'otro', nombre: '', cantidadTotal: 1, zonaId: null })}>
                <Plus className="w-4 h-4 mr-1" /> Tarea
              </Button>
              {datos.tareas.length > 0 && datos.avances.length === 0 && (
                <Button variant="outline" size="sm" disabled={ocupado} onClick={() => {
                  if (confirm('¿Borrar las tareas actuales y generar el checklist de nuevo desde la cotización?')) {
                    llamar(base, 'POST', { accion: 'generar', reemplazar: true }, 'Checklist regenerado');
                  }
                }}>
                  <Sparkles className="w-4 h-4 mr-1" /> Regenerar
                </Button>
              )}
            </div>
          </div>
          {datos.tareas.length > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {datos.tareas.filter((t) => ['completada', 'aprobada'].includes(t.estado)).length} de {datos.tareas.length} tareas completas
                </span>
                <span className="font-semibold">{total}%</span>
              </div>
              <Barra valor={total} />
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Técnicos del proyecto */}
          <section className="space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-semibold">Técnicos en este proyecto</h3>
              <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => copiar(urlTecnico, 'Enlace copiado')}>
                <Link2 className="w-4 h-4 mr-1" /> Copiar enlace de técnicos
              </Button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {datos.asignados.length === 0 && <p className="text-sm text-muted-foreground">Nadie asignado todavía.</p>}
              {datos.asignados.map((a) => (
                <div key={a.id} className="flex w-full items-center gap-1 rounded-xl border bg-background py-1 pl-3 pr-1 text-sm sm:w-auto sm:rounded-full">
                  <span className="min-w-0 flex-1 truncate sm:flex-none">{a.nombre}</span>
                  <span className={`ml-1 shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${a.accesoApp ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                    {a.accesoApp ? 'con acceso' : 'sin acceso'}
                  </span>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Acceso de ${a.nombre}`}
                    onClick={() => setAcceso({ t: a, telefono: a.telefonoAcceso ?? a.telefono ?? '', pin: '' })}>
                    <KeyRound className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Quitar a ${a.nombre}`} disabled={ocupado}
                    onClick={() => llamar(base, 'POST', { accion: 'quitar', tecnicoId: a.id }, 'Técnico quitado del proyecto')}>
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
            {libres.length > 0 ? (
              <div className="flex gap-2 sm:max-w-md">
                <select className={selectCls} value={tecnicoNuevo} onChange={(e) => setTecnicoNuevo(e.target.value)} aria-label="Técnico a asignar">
                  <option value="">Asignar técnico…</option>
                  {libres.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </select>
                <Button size="sm" className="h-10" disabled={!tecnicoNuevo || ocupado}
                  onClick={async () => { if (await llamar(base, 'POST', { accion: 'asignar', tecnicoId: tecnicoNuevo }, 'Técnico asignado')) setTecnicoNuevo(''); }}>
                  <UserPlus className="w-4 h-4" />
                </Button>
              </div>
            ) : datos.tecnicos.length === 0 ? (
              <p className="text-xs text-muted-foreground">Primero registra a los técnicos en la sección Técnicos.</p>
            ) : null}
          </section>

          {/* Checklist */}
          {datos.tareas.length === 0 && (
            <div className="rounded-lg border border-dashed p-4 text-sm space-y-3">
              <p>Todavía no hay checklist. Puedes generarlo desde el alcance de la cotización y luego ajustarlo.</p>
              <Button size="sm" disabled={ocupado} onClick={() => llamar(base, 'POST', { accion: 'generar' }, 'Checklist generado')}>
                <Sparkles className="w-4 h-4 mr-1" /> Generar desde la cotización
              </Button>
            </div>
          )}

          {grupos.map(({ zona, tareas }) => (
            (tareas.length > 0 || zona) && (
              <section key={zona?.id ?? 'general'} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {zona?.nombre ?? (datos.zonas.length ? 'General' : 'Tareas')}
                    <span className="ml-2 font-normal text-muted-foreground">{porcentajeAvance(tareas)}%</span>
                  </h3>
                  {zona && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Opciones de ${zona.nombre}`}><MoreVertical className="w-4 h-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setZonaDialog({ id: zona.id, nombre: zona.nombre, copiarDe: 'no' })}><Edit className="w-4 h-4 mr-2" /> Renombrar</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setTareaEdit({ nueva: true, tipo: 'otro', nombre: '', cantidadTotal: 1, zonaId: zona.id })}><Plus className="w-4 h-4 mr-2" /> Agregar tarea aquí</DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600" onClick={() => {
                          if (confirm(`¿Borrar la zona "${zona.nombre}" y sus ${tareas.length} tareas?`)) llamar(`${base}/zonas/${zona.id}`, 'DELETE', undefined, 'Zona borrada');
                        }}><Trash2 className="w-4 h-4 mr-2" /> Borrar zona</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                {tareas.length === 0 && <p className="text-sm text-muted-foreground">Sin tareas en esta zona.</p>}
                {tareas.map((t) => {
                  const pct = Math.round(fraccionTarea(t) * 100);
                  return (
                    <div key={t.id} className="rounded-lg border p-3 text-sm space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium">{t.nombre}</p>
                          <p className="text-xs text-muted-foreground">
                            {[tipoSiAporta(t), t.responsable ? `Responsable: ${t.responsable}` : null].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`rounded-full px-2 py-0.5 text-xs ${ESTADO_COLOR[t.estado] ?? ''}`}>{ESTADO_LABEL[t.estado] ?? t.estado}</span>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Opciones de ${t.nombre}`}><MoreVertical className="w-4 h-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {t.estado !== 'aprobada' && (
                                <DropdownMenuItem onClick={() => llamar(`${base}/tareas/${t.id}`, 'PATCH', { accion: 'aprobar' }, 'Tarea aprobada')}>
                                  <CheckCircle2 className="w-4 h-4 mr-2" /> Aprobar
                                </DropdownMenuItem>
                              )}
                              {['completada', 'aprobada', 'en_progreso'].includes(t.estado) && (
                                <DropdownMenuItem onClick={() => setDevolver({ tarea: t, nota: '' })}><Undo2 className="w-4 h-4 mr-2" /> Devolver con nota</DropdownMenuItem>
                              )}
                              {['completada', 'aprobada', 'devuelta'].includes(t.estado) && (
                                <DropdownMenuItem onClick={() => llamar(`${base}/tareas/${t.id}`, 'PATCH', { accion: 'reabrir' }, 'Tarea reabierta')}><RotateCcw className="w-4 h-4 mr-2" /> Reabrir</DropdownMenuItem>
                              )}
                              <DropdownMenuItem onClick={() => setTareaEdit({ ...t })}><Edit className="w-4 h-4 mr-2" /> Editar</DropdownMenuItem>
                              <DropdownMenuItem className="text-red-600" onClick={() => {
                                if (confirm(`¿Borrar "${t.nombre}"?`)) llamar(`${base}/tareas/${t.id}`, 'DELETE', undefined, 'Tarea borrada');
                              }}><Trash2 className="w-4 h-4 mr-2" /> Borrar</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Barra valor={pct} />
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {t.cantidadTotal > 1 || t.unidad ? `${t.cantidadHecha}/${t.cantidadTotal} ${t.unidad ?? ''}` : `${pct}%`}
                        </span>
                      </div>
                      {t.estado === 'devuelta' && t.notaRevision && (
                        <p className="rounded bg-red-50 px-2 py-1 text-xs text-red-700">Corregir: {t.notaRevision}</p>
                      )}
                    </div>
                  );
                })}
              </section>
            )
          ))}

          {/* Avance por día */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Avance por día</h3>
            {dias.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay registros. Aquí verás lo que marquen los técnicos cada día.</p>}
            {dias.slice(0, diasVisibles).map(([dia, lista]) => {
              const unidades = lista.reduce((s, a) => s + Math.max(0, a.cantidad), 0);
              const completadas = lista.filter((a) => a.estado === 'completada').length;
              const personas = Array.from(new Set(lista.map((a) => a.autor)));
              return (
                <div key={dia} className="rounded-lg border">
                  <div className="border-b bg-muted/40 px-3 py-2 text-sm">
                    <p className="font-medium first-letter:uppercase">{fmtDia(dia)}</p>
                    <p className="text-xs text-muted-foreground">
                      {[`${lista.length} registro${lista.length === 1 ? '' : 's'}`, unidades ? `${unidades} unidades` : null,
                        completadas ? `${completadas} tarea${completadas === 1 ? '' : 's'} completada${completadas === 1 ? '' : 's'}` : null,
                        personas.join(', ')].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <ul className="divide-y">
                    {lista.map((a) => {
                      const t = tareaPorId.get(a.tareaId);
                      const zona = t?.zonaId ? zonaPorId.get(t.zonaId) : null;
                      return (
                        <li key={a.id} className="flex gap-3 px-3 py-2 text-sm">
                          <span className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">{fmtHora(a.createdAt)}</span>
                          <div className="min-w-0 flex-1">
                            <p>
                              <span className="font-medium">{a.autor}</span>{' '}
                              {a.estado === 'aprobada' && !a.cantidad ? 'aprobó' : a.estado === 'devuelta' && !a.tecnicoId ? 'devolvió' : a.estado === 'completada' && (t?.cantidadTotal ?? 1) <= 1 ? 'completó' : a.cantidad > 0 ? `+${a.cantidad}${t?.unidad ? ` ${t.unidad}` : ''} en` : a.estado === 'completada' ? 'completó' : 'comentó en'}{' '}
                              {t?.nombre ?? 'tarea borrada'}{zona ? ` (${zona})` : ''}
                              {a.estado === 'completada' && a.cantidad > 0 && (t?.cantidadTotal ?? 1) > 1 ? ' · completada' : ''}
                            </p>
                            {a.nota && <p className="text-xs text-muted-foreground">{a.nota}</p>}
                          </div>
                          {a.conFoto && (
                            <button type="button" onClick={() => setFoto(`${base}/fotos/${a.id}`)} className="shrink-0" aria-label="Ver foto">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={`${base}/fotos/${a.id}`} alt="Foto del avance" loading="lazy" className="h-14 w-14 rounded object-cover border" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {dias.length > diasVisibles && (
              <Button variant="outline" size="sm" onClick={() => setDiasVisibles((n) => n + 7)}>Ver días anteriores</Button>
            )}
          </section>
        </CardContent>
      </Card>

      <RecibosTecnicos projectId={projectId} />

      {/* Editar / nueva tarea */}
      <Dialog open={!!foto} onOpenChange={(o) => !o && setFoto(null)}>
        <DialogContent className="max-w-3xl p-2 sm:p-4">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 px-2">
            <DialogTitle className="text-base">Foto del avance</DialogTitle>
            <Button variant="outline" size="sm" className="mr-8" onClick={() => setFoto(null)}>Cerrar</Button>
          </DialogHeader>
          {foto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="Foto del avance" className="max-h-[75vh] w-full rounded object-contain" onClick={() => setFoto(null)} />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!tareaEdit} onOpenChange={(o) => !o && setTareaEdit(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{tareaEdit?.nueva ? 'Nueva tarea' : 'Editar tarea'}</DialogTitle>
          </DialogHeader>
          {tareaEdit && (
            <div className="space-y-3 text-sm">
              <label className="block space-y-1">
                <span>Tarea</span>
                <Input value={tareaEdit.nombre ?? ''} onChange={(e) => setTareaEdit({ ...tareaEdit, nombre: e.target.value })} placeholder="Ej. Ponchado de jacks" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span>Tipo</span>
                  <select className={selectCls} value={tareaEdit.tipo ?? 'otro'} onChange={(e) => setTareaEdit({ ...tareaEdit, tipo: e.target.value })}>
                    {TIPOS_TAREA.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span>Zona</span>
                  <select className={selectCls} value={tareaEdit.zonaId ?? ''} onChange={(e) => setTareaEdit({ ...tareaEdit, zonaId: e.target.value || null })}>
                    <option value="">General</option>
                    {datos.zonas.map((z) => <option key={z.id} value={z.id}>{z.nombre}</option>)}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span>Cantidad total</span>
                  <Input type="number" min={1} value={tareaEdit.cantidadTotal ?? 1} onChange={(e) => setTareaEdit({ ...tareaEdit, cantidadTotal: parseInt(e.target.value) || 1 })} />
                </label>
                <label className="block space-y-1">
                  <span>Unidad</span>
                  <Input value={tareaEdit.unidad ?? ''} onChange={(e) => setTareaEdit({ ...tareaEdit, unidad: e.target.value })} placeholder="puntos, und, m…" />
                </label>
                {!tareaEdit.nueva && (
                  <label className="block space-y-1">
                    <span>Hecho hasta ahora</span>
                    <Input type="number" min={0} max={tareaEdit.cantidadTotal ?? 1} value={tareaEdit.cantidadHecha ?? 0}
                      onChange={(e) => setTareaEdit({ ...tareaEdit, cantidadHecha: parseInt(e.target.value) || 0 })} />
                  </label>
                )}
                <label className="block space-y-1">
                  <span>Responsable</span>
                  <select className={selectCls} value={tareaEdit.tecnicoId ?? ''} onChange={(e) => setTareaEdit({ ...tareaEdit, tecnicoId: e.target.value || null })}>
                    <option value="">Cualquiera del equipo</option>
                    {datos.asignados.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                  </select>
                </label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTareaEdit(null)}>Cancelar</Button>
            <Button onClick={guardarTarea} disabled={ocupado || !tareaEdit?.nombre?.trim()}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Zona */}
      <Dialog open={!!zonaDialog} onOpenChange={(o) => !o && setZonaDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{zonaDialog?.id ? 'Renombrar zona' : 'Nueva zona'}</DialogTitle>
            <DialogDescription>Un área del sitio: oficina, almacén, cuarto de rack, nivel 2…</DialogDescription>
          </DialogHeader>
          {zonaDialog && (
            <div className="space-y-3 text-sm">
              <Input value={zonaDialog.nombre} onChange={(e) => setZonaDialog({ ...zonaDialog, nombre: e.target.value })} placeholder="Ej. Almacén" autoFocus />
              {!zonaDialog.id && datos.tareas.length > 0 && (
                <label className="block space-y-1">
                  <span>Tareas de la zona</span>
                  <select className={selectCls} value={zonaDialog.copiarDe} onChange={(e) => setZonaDialog({ ...zonaDialog, copiarDe: e.target.value })}>
                    <option value="no">Empezar vacía</option>
                    <option value="general">Copiar las tareas de General</option>
                    {datos.zonas.map((z) => <option key={z.id} value={z.id}>Copiar las tareas de {z.nombre}</option>)}
                  </select>
                  <span className="text-xs text-muted-foreground">Se copian con el avance en cero; luego ajusta las cantidades de esta zona.</span>
                </label>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setZonaDialog(null)}>Cancelar</Button>
            <Button onClick={guardarZona} disabled={ocupado || !zonaDialog?.nombre.trim()}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Devolver */}
      <Dialog open={!!devolver} onOpenChange={(o) => !o && setDevolver(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Devolver tarea</DialogTitle>
            <DialogDescription>{devolver?.tarea.nombre}. El técnico verá esta nota en su celular.</DialogDescription>
          </DialogHeader>
          <Textarea value={devolver?.nota ?? ''} onChange={(e) => devolver && setDevolver({ ...devolver, nota: e.target.value })} placeholder="Qué hay que corregir" rows={3} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDevolver(null)}>Cancelar</Button>
            <Button disabled={ocupado || !devolver?.nota.trim()} onClick={async () => {
              if (devolver && await llamar(`${base}/tareas/${devolver.tarea.id}`, 'PATCH', { accion: 'devolver', nota: devolver.nota }, 'Tarea devuelta')) setDevolver(null);
            }}>Devolver</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Acceso del técnico */}
      <Dialog open={!!acceso} onOpenChange={(o) => !o && setAcceso(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Acceso de {acceso?.t.nombre}</DialogTitle>
            <DialogDescription>
              Entra en <span className="font-mono">{urlTecnico}</span> con su celular y PIN. Solo ve los proyectos donde está asignado, sin precios.
            </DialogDescription>
          </DialogHeader>
          {acceso && !acceso.listo && (
            <div className="space-y-3 text-sm">
              <label className="block space-y-1">
                <span>Celular</span>
                <Input inputMode="tel" value={acceso.telefono} onChange={(e) => setAcceso({ ...acceso, telefono: e.target.value })} placeholder="809-555-1234" />
              </label>
              <label className="block space-y-1">
                <span>{acceso.t.accesoApp ? 'PIN nuevo (déjalo vacío para no cambiarlo)' : 'PIN (4 a 6 números)'}</span>
                <Input inputMode="numeric" maxLength={6} value={acceso.pin} onChange={(e) => setAcceso({ ...acceso, pin: e.target.value.replace(/\D/g, '') })} placeholder="Ej. 4821" />
              </label>
            </div>
          )}
          {acceso?.listo && (
            <div className="space-y-3 text-sm">
              <p>Listo. Envíale el enlace{acceso.pin ? ' y el PIN' : ''} por WhatsApp:</p>
              <Button asChild className="w-full">
                <a href={mensajeWhatsApp(acceso)} target="_blank" rel="noreferrer"><MessageCircle className="w-4 h-4 mr-2" /> Enviar por WhatsApp</a>
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => copiar(textoAcceso(acceso), 'Mensaje copiado')}>
                  <Copy className="w-4 h-4 mr-2" /> Copiar mensaje
                </Button>
                <Button variant="outline" onClick={() => copiar(urlTecnico, 'Enlace copiado')}>
                  <Link2 className="w-4 h-4 mr-2" /> Copiar enlace
                </Button>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            {acceso?.t.accesoApp && !acceso.listo && (
              <Button variant="outline" className="text-red-600" disabled={ocupado} onClick={() => guardarAcceso(false)}>Quitar acceso</Button>
            )}
            {acceso?.listo
              ? <Button variant="outline" onClick={() => setAcceso(null)}>Cerrar</Button>
              : <Button disabled={ocupado} onClick={() => guardarAcceso(true)}>{acceso?.t.accesoApp ? 'Guardar' : 'Dar acceso'}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FadeIn>
  );
}

