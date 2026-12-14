'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, ChevronLeft, ChevronRight, ListChecks, Loader2, Plus, Star, ArrowRightCircle, Trash2, ListPlus, Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  DIAS, AreaId, LISTAS, ListaId, areasDe, esLista, lunesDe, sumarSemanas, etiquetaSemana, diaDeHoy, ordenarActividades,
} from '@/lib/semana';
import PagosRecurrentes from './pagos';

type Actividad = {
  id: string; semana: string; texto: string; area: AreaId; dia: number | null;
  prioridad: boolean; nota: string | null; hecha: boolean; hechaEn: string | null;
  orden: number; createdAt: string; recurrenteId: string | null;
};

type Filtro = 'pendientes' | 'todas' | 'hechas';

type Form = { id?: string; texto: string; area: AreaId; dia: number | null; prioridad: boolean; nota: string; repetir: boolean; eraRepetir?: boolean };


const COLOR_AREA: Record<AreaId, string> = {
  clientes: 'bg-blue-600',
  facturacion: 'bg-amber-500',
  ventas: 'bg-fuchsia-600',
  sistemas: 'bg-teal-600',
  personal: 'bg-slate-500',
  familia: 'bg-rose-500',
  salud: 'bg-emerald-600',
  casa: 'bg-orange-500',
  otros: 'bg-slate-500',
};

function horaCorta(iso: string) {
  const d = new Date(iso);
  return `${DIAS[(d.getDay() + 6) % 7]} ${d.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' })}`;
}

export default function SemanaPage() {
  const hoy = lunesDe();
  const [semana, setSemana] = useState(hoy);
  const [vista, setVista] = useState<ListaId | 'pagos'>('laboral');
  const listaId: ListaId = vista === 'pagos' ? 'laboral' : vista;
  const areas = areasDe(listaId);
  const [lista, setLista] = useState<Actividad[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('pendientes');
  const [form, setForm] = useState<Form | null>(null);
  const [varias, setVarias] = useState<{ texto: string; area: AreaId } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [confirmarPasar, setConfirmarPasar] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);

  // Recordar la última lista abierta en este equipo.
  useEffect(() => {
    try { const g = localStorage.getItem('semana.lista'); if (esLista(g) || g === 'pagos') setVista(g); } catch { /* sin almacenamiento */ }
  }, []);
  function cambiarLista(l: ListaId | 'pagos') {
    setVista(l);
    try { localStorage.setItem('semana.lista', l); } catch { /* sin almacenamiento */ }
  }

  const cargar = useCallback(async (s: string, l: ListaId) => {
    setLista(null);
    try {
      const r = await fetch(`/api/actividades?semana=${s}&lista=${l}`, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const j = await r.json();
      setLista(j.actividades);
    } catch {
      setLista([]);
      toast.error('No se pudo cargar la semana');
    }
  }, []);

  useEffect(() => { if (vista !== 'pagos') cargar(semana, vista); }, [semana, vista, cargar]);

  const total = lista?.length ?? 0;
  const hechas = lista?.filter(a => a.hecha).length ?? 0;
  const pct = total ? Math.round((hechas / total) * 100) : 0;
  const esEstaSemana = semana === hoy;
  const diaHoy = diaDeHoy();

  const grupos = useMemo(() => {
    const visibles = (lista ?? []).filter(a => filtro === 'todas' || (filtro === 'hechas' ? a.hecha : !a.hecha));
    return areas.map(area => {
      const delArea = (lista ?? []).filter(a => a.area === area.id);
      return {
        ...area,
        total: delArea.length,
        hechas: delArea.filter(a => a.hecha).length,
        items: ordenarActividades(visibles.filter(a => a.area === area.id)),
      };
    }).filter(g => g.total > 0);
  }, [lista, filtro, areas]);

  async function patch(id: string, data: Partial<Actividad>) {
    const r = await fetch(`/api/actividades/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error');
    return (await r.json()).actividad as Actividad;
  }

  async function marcar(a: Actividad) {
    const hecha = !a.hecha;
    // Al instante en pantalla; se revierte si falla.
    setLista(l => l?.map(x => x.id === a.id ? { ...x, hecha, hechaEn: hecha ? new Date().toISOString() : null } : x) ?? l);
    try {
      const nueva = await patch(a.id, { hecha });
      setLista(l => l?.map(x => x.id === a.id ? nueva : x) ?? l);
    } catch {
      setLista(l => l?.map(x => x.id === a.id ? a : x) ?? l);
      toast.error('No se guardó. Intenta de nuevo.');
    }
  }

  async function guardar() {
    if (!form || !form.texto.trim()) return;
    setGuardando(true);
    try {
      const datos: Record<string, unknown> = { texto: form.texto, area: form.area, dia: form.dia, prioridad: form.prioridad, nota: form.nota };
      if (!form.id ? form.repetir : form.repetir !== form.eraRepetir) datos.repetir = form.repetir;
      if (form.id) {
        const nueva = await patch(form.id, datos);
        setLista(l => l?.map(x => x.id === nueva.id ? nueva : x) ?? l);
      } else {
        const r = await fetch('/api/actividades', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ semana, lista: listaId, ...datos }),
        });
        if (!r.ok) throw new Error();
        const j = await r.json();
        setLista(l => [...(l ?? []), ...j.actividades]);
      }
      setForm(null);
    } catch {
      toast.error('No se guardó. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  }

  async function guardarVarias() {
    if (!varias) return;
    const lineas = varias.texto.split('\n').map(t => t.replace(/^[\s\-*•·\d.)]+/, '').trim()).filter(Boolean);
    if (!lineas.length) return;
    setGuardando(true);
    try {
      const r = await fetch('/api/actividades', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ semana, lista: listaId, actividades: lineas.map(texto => ({ texto, area: varias.area })) }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error');
      const j = await r.json();
      setLista(l => [...(l ?? []), ...j.actividades]);
      setVarias(null);
      toast.success(j.actividades.length === 1 ? "1 actividad agregada" : `${j.actividades.length} actividades agregadas`);
    } catch (e: any) {
      toast.error(e?.message && e.message !== 'Error' ? e.message : 'No se guardaron. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!form?.id) return;
    setGuardando(true);
    try {
      const r = await fetch(`/api/actividades/${form.id}`, { method: 'DELETE' });
      if (!r.ok) throw new Error();
      setLista(l => l?.filter(x => x.id !== form.id) ?? l);
      setForm(null);
      setConfirmarBorrar(false);
    } catch {
      toast.error('No se pudo borrar');
    } finally {
      setGuardando(false);
    }
  }

  async function moverUna() {
    if (!form?.id) return;
    setGuardando(true);
    try {
      await patch(form.id, { semana: sumarSemanas(semana, 1), dia: null } as any);
      setLista(l => l?.filter(x => x.id !== form.id) ?? l);
      setForm(null);
      toast.success('Pasada a la próxima semana');
    } catch {
      toast.error('No se pudo mover');
    } finally {
      setGuardando(false);
    }
  }

  async function pasarPendientes() {
    setGuardando(true);
    try {
      const r = await fetch('/api/actividades/pasar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ desde: semana, hasta: sumarSemanas(semana, 1), lista: listaId }),
      });
      if (!r.ok) throw new Error();
      const j = await r.json();
      setLista(l => l?.filter(x => x.hecha || x.recurrenteId) ?? l);
      setConfirmarPasar(false);
      toast.success(j.movidas === 1 ? "1 pendiente pasada a la próxima semana" : `${j.movidas} pendientes pasadas a la próxima semana`);
    } catch {
      toast.error('No se pudieron pasar');
    } finally {
      setGuardando(false);
    }
  }

  const pendientes = total - hechas;
  const porPasar = (lista ?? []).filter(a => !a.hecha && !a.recurrenteId).length;

  return (
    <main className="mx-auto max-w-2xl px-4 pb-28 pt-16 lg:pt-8">
      {/* Listas */}
      <div className="mb-3 flex gap-2" role="tablist" aria-label="Lista">
        {[...LISTAS.map(l => ({ id: l.id as ListaId | 'pagos', nombre: l.nombre as string })), { id: 'pagos' as const, nombre: 'Pagos' }].map(l => (
          <button key={l.id} role="tab" aria-selected={vista === l.id} onClick={() => cambiarLista(l.id)}
            className={`h-11 flex-1 rounded-full border text-sm font-semibold transition-colors ${vista === l.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground'}`}>
            {l.nombre}
          </button>
        ))}
      </div>

      {vista === 'pagos' ? <PagosRecurrentes /> : <>

      {/* Encabezado de la semana */}
      <section className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => setSemana(s => sumarSemanas(s, -1))} aria-label="Semana anterior"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="text-center">
            <p className="text-sm text-white/80">{esEstaSemana ? 'Esta semana' : semana < hoy ? 'Semana pasada' : 'Próxima semana'}</p>
            <h1 className="font-display text-xl font-bold leading-tight sm:text-2xl">{etiquetaSemana(semana)}</h1>
          </div>
          <button onClick={() => setSemana(s => sumarSemanas(s, 1))} aria-label="Semana siguiente"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex items-end justify-between gap-3">
          <p className="text-4xl font-bold leading-none">{hechas}<span className="text-xl font-medium text-white/70"> de {total}</span></p>
          <p className="text-sm text-white/85">{total === 0 ? 'Sin actividades' : pendientes === 0 ? '¡Todo hecho!' : `${pendientes} por hacer`}</p>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white transition-all" style={{ width: `${pct}%` }} />
        </div>
        {!esEstaSemana && (
          <button onClick={() => setSemana(hoy)} className="mt-3 text-sm font-medium underline underline-offset-2">
            Volver a esta semana
          </button>
        )}
      </section>

      {/* Filtro */}
      <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="tablist">
        {(['pendientes', 'todas', 'hechas'] as Filtro[]).map(f => (
          <button key={f} role="tab" aria-selected={filtro === f} onClick={() => setFiltro(f)}
            className={`h-10 rounded-lg text-sm font-medium capitalize transition-colors ${filtro === f ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
            {f}
          </button>
        ))}
      </div>

      {/* Lista */}
      {lista === null ? (
        <div className="flex min-h-[30vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : total === 0 ? (
        <div className="mt-6 rounded-2xl border bg-background p-6 text-center">
          <ListChecks className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-2 font-medium">No hay actividades esta semana</p>
          <p className="mt-1 text-sm text-muted-foreground">Agrega una, o pega varias de una vez (una por línea).</p>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {grupos.map(g => (
            <section key={g.id}>
              <div className="mb-2 flex items-center gap-2 px-1">
                <span className={`h-2.5 w-2.5 rounded-full ${COLOR_AREA[g.id]}`} />
                <h2 className="font-display text-base font-semibold">{g.nombre}</h2>
                <span className="ml-auto text-xs text-muted-foreground">{g.hechas}/{g.total}</span>
              </div>
              {g.items.length === 0 ? (
                <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
                  {filtro === 'pendientes' ? 'Todo hecho en esta área.' : 'Nada aquí.'}
                </p>
              ) : (
                <ul className="divide-y overflow-hidden rounded-xl border bg-background">
                  {g.items.map(a => (
                    <li key={a.id} className="flex items-start gap-1">
                      <button onClick={() => marcar(a)} aria-label={a.hecha ? 'Desmarcar' : 'Marcar como hecha'} aria-pressed={a.hecha}
                        className="grid h-14 w-14 shrink-0 place-items-center">
                        <span className={`grid h-7 w-7 place-items-center rounded-lg border-2 transition-colors ${a.hecha ? 'border-green-600 bg-green-600 text-white' : 'border-muted-foreground/40'}`}>
                          {a.hecha && <Check className="h-4 w-4" strokeWidth={3} />}
                        </span>
                      </button>
                      <button onClick={() => setForm({ id: a.id, texto: a.texto, area: a.area, dia: a.dia, prioridad: a.prioridad, nota: a.nota ?? '', repetir: !!a.recurrenteId, eraRepetir: !!a.recurrenteId })}
                        className="min-w-0 flex-1 py-3 pr-4 text-left">
                        <span className={`block text-[15px] leading-snug ${a.hecha ? 'text-muted-foreground line-through' : ''}`}>
                          {a.prioridad && !a.hecha && <Star className="-mt-0.5 mr-1 inline h-4 w-4 fill-amber-400 text-amber-400" />}
                          {a.texto}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          {a.dia !== null && (
                            <span className={`rounded px-1.5 py-0.5 ${!a.hecha && esEstaSemana && a.dia < diaHoy ? 'bg-red-100 text-red-700' : !a.hecha && esEstaSemana && a.dia === diaHoy ? 'bg-primary/10 text-primary' : 'bg-muted'}`}>
                              {esEstaSemana && a.dia === diaHoy ? 'Hoy' : DIAS[a.dia]}
                            </span>
                          )}
                          {a.recurrenteId && <span className="inline-flex items-center gap-1"><Repeat className="h-3 w-3" />Cada semana</span>}
                          {a.nota && <span className="truncate">{a.nota}</span>}
                          {a.hecha && a.hechaEn && <span>Hecha {horaCorta(a.hechaEn)}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {porPasar > 0 && (
            <button onClick={() => setConfirmarPasar(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border bg-background px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
              <ArrowRightCircle className="h-4 w-4" /> Pasar las {porPasar} pendientes a la próxima semana
            </button>
          )}
        </div>
      )}

      {/* Botones de agregar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-4 py-3 backdrop-blur lg:left-64"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto flex max-w-2xl gap-2">
          <Button className="h-12 flex-1 text-base" onClick={() => setForm({ texto: '', area: areas[0].id, dia: esEstaSemana ? diaHoy : null, prioridad: false, nota: '', repetir: false })}>
            <Plus className="mr-1 h-5 w-5" /> Agregar actividad
          </Button>
          <Button variant="outline" className="h-12" onClick={() => setVarias({ texto: '', area: areas[0].id })} aria-label="Agregar varias">
            <ListPlus className="h-5 w-5" /><span className="ml-1 hidden sm:inline">Varias</span>
          </Button>
        </div>
      </div>

      {/* Agregar / editar */}
      <Dialog open={!!form} onOpenChange={o => { if (!o) { setForm(null); setConfirmarBorrar(false); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Editar actividad' : 'Nueva actividad'}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <textarea autoFocus={!form.id} value={form.texto} rows={2} maxLength={500}
                onChange={e => setForm({ ...form, texto: e.target.value })}
                placeholder="¿Qué hay que hacer?"
                className="w-full rounded-lg border bg-background px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-primary" />

              <div>
                <p className="mb-1.5 text-sm font-medium">Área</p>
                <div className="flex flex-wrap gap-2">
                  {areas.map(a => (
                    <button key={a.id} type="button" onClick={() => setForm({ ...form, area: a.id })}
                      className={`flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm ${form.area === a.id ? 'border-primary bg-primary/10 font-medium text-primary' : ''}`}>
                      <span className={`h-2 w-2 rounded-full ${COLOR_AREA[a.id]}`} />{a.nombre}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-sm font-medium">Día</p>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  <button type="button" onClick={() => setForm({ ...form, dia: null })}
                    className={`h-10 rounded-lg border text-sm ${form.dia === null ? 'border-primary bg-primary/10 font-medium text-primary' : ''}`}>Cualquiera</button>
                  {DIAS.map((d, i) => (
                    <button key={d} type="button" onClick={() => setForm({ ...form, dia: i })}
                      className={`h-10 rounded-lg border text-sm ${form.dia === i ? 'border-primary bg-primary/10 font-medium text-primary' : ''}`}>{d}</button>
                  ))}
                </div>
              </div>

              <button type="button" onClick={() => setForm({ ...form, prioridad: !form.prioridad })}
                className={`flex h-11 w-full items-center gap-2 rounded-lg border px-3 text-sm ${form.prioridad ? 'border-amber-400 bg-amber-50 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200' : ''}`}>
                <Star className={`h-4 w-4 ${form.prioridad ? 'fill-amber-400 text-amber-400' : ''}`} />
                {form.prioridad ? 'Prioridad alta' : 'Marcar como prioridad'}
              </button>

              <button type="button" onClick={() => setForm({ ...form, repetir: !form.repetir })}
                className={`flex h-11 w-full items-center gap-2 rounded-lg border px-3 text-sm ${form.repetir ? 'border-primary bg-primary/10 font-medium text-primary' : ''}`}>
                <Repeat className="h-4 w-4" />
                {form.repetir ? 'Se repite cada semana' : 'Repetir cada semana'}
              </button>
              {form.eraRepetir && !form.repetir && (
                <p className="-mt-2 text-xs text-muted-foreground">Al guardar deja de aparecer desde la próxima semana.</p>
              )}

              <textarea value={form.nota} rows={2} maxLength={2000}
                onChange={e => setForm({ ...form, nota: e.target.value })}
                placeholder="Nota (opcional)"
                className="w-full rounded-lg border bg-background px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-primary" />

              {form.id && (
                confirmarBorrar ? (
                  <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
                    <span className="flex-1">{form.eraRepetir ? '¿Quitarla solo de esta semana?' : '¿Borrar esta actividad?'}</span>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmarBorrar(false)}>No</Button>
                    <Button size="sm" variant="destructive" onClick={borrar} disabled={guardando}>Borrar</Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    {!form.eraRepetir ? (
                      <Button type="button" variant="outline" className="h-11 flex-1" onClick={moverUna} disabled={guardando}>
                        <ArrowRightCircle className="mr-1 h-4 w-4" /> Próxima semana
                      </Button>
                    ) : <span className="flex-1" />}
                    <Button type="button" variant="outline" className="h-11 text-red-600" onClick={() => setConfirmarBorrar(true)} aria-label="Borrar">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="ghost" className="h-11" onClick={() => setForm(null)}>Cancelar</Button>
            <Button className="h-11" onClick={guardar} disabled={guardando || !form?.texto.trim()}>
              {guardando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Agregar varias */}
      <Dialog open={!!varias} onOpenChange={o => { if (!o) setVarias(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agregar varias</DialogTitle>
          </DialogHeader>
          {varias && (
            <div className="space-y-4">
              <textarea autoFocus value={varias.texto} rows={7}
                onChange={e => setVarias({ ...varias, texto: e.target.value })}
                placeholder={'Una actividad por línea\nLlamar a…\nEnviar cotización a…'}
                className="w-full rounded-lg border bg-background px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-primary" />
              <div className="flex flex-wrap gap-2">
                {areas.map(a => (
                  <button key={a.id} type="button" onClick={() => setVarias({ ...varias, area: a.id })}
                    className={`flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm ${varias.area === a.id ? 'border-primary bg-primary/10 font-medium text-primary' : ''}`}>
                    <span className={`h-2 w-2 rounded-full ${COLOR_AREA[a.id]}`} />{a.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="ghost" className="h-11" onClick={() => setVarias(null)}>Cancelar</Button>
            <Button className="h-11" onClick={guardarVarias} disabled={guardando || !varias?.texto.trim()}>
              {guardando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Agregar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pasar pendientes */}
      <Dialog open={confirmarPasar} onOpenChange={setConfirmarPasar}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pasar pendientes</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Las {porPasar} actividades sin tachar se mueven a la semana del {etiquetaSemana(sumarSemanas(semana, 1))}, sin día asignado.
            Las hechas se quedan aquí como historial, y las que se repiten ya tienen su copia.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="ghost" className="h-11" onClick={() => setConfirmarPasar(false)}>Cancelar</Button>
            <Button className="h-11" onClick={pasarPendientes} disabled={guardando}>
              {guardando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Pasar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>}
    </main>
  );
}
