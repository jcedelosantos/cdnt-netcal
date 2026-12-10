'use client';

// "Preparación antes de salir" (oficina): herramientas, equipos de prueba, seguridad, consumibles y
// materiales que hay que llevar a la obra, para que nada se quede. Va dentro del Avance de obra.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Briefcase, Plus, Sparkles, Copy, MoreVertical, Edit, Trash2, RotateCcw, EyeOff, Eye } from 'lucide-react';
import { CATEGORIAS_PREP, listaEnTexto } from '@/lib/preparacion-obra';

interface Item {
  id: string; categoria: string; nombre: string; cantidad: number; unidad: string | null;
  nota: string | null; listo: boolean; listoPor: string | null; listoAt: string | null;
}

const selectCls = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

export default function PreparacionObra({ projectId, nombreProyecto }: { projectId: string; nombreProyecto: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [ocultarListos, setOcultarListos] = useState(false);
  const [edit, setEdit] = useState<(Partial<Item> & { nuevo?: boolean }) | null>(null);
  const [desmarcar, setDesmarcar] = useState(false);

  const base = `/api/projects/${projectId}/obra/preparacion`;
  const cargar = useCallback(async () => {
    const res = await fetch(base);
    if (res.ok) setItems((await res.json()).items);
  }, [base]);
  useEffect(() => { cargar(); }, [cargar]);

  const llamar = async (url: string, method: string, body?: any, ok?: string) => {
    setOcupado(true);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error ?? 'No se pudo guardar'); return null; }
      if (ok) toast.success(ok);
      await cargar();
      return d;
    } finally {
      setOcupado(false);
    }
  };

  const marcar = async (i: Item) => {
    // Al instante en pantalla; si falla se recarga.
    setItems((prev) => prev?.map((x) => (x.id === i.id ? { ...x, listo: !i.listo } : x)) ?? prev);
    const res = await fetch(`${base}/${i.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listo: !i.listo }) });
    if (!res.ok) toast.error('No se pudo guardar');
    await cargar();
  };

  const grupos = useMemo(() => {
    if (!items) return [];
    return CATEGORIAS_PREP
      .map((c) => ({ c, items: items.filter((i) => i.categoria === c.id || (c.id === 'otro' && !CATEGORIAS_PREP.some((x) => x.id === i.categoria))) }))
      .filter((g) => g.items.length);
  }, [items]);

  if (!items) return null;

  const listos = items.filter((i) => i.listo).length;
  const pct = items.length ? Math.round((listos / items.length) * 100) : 0;

  const generar = async () => {
    const d = await llamar(base, 'POST', { accion: 'generar' });
    if (d) toast.success(d.creados ? `Se agregaron ${d.creados} artículos` : 'La lista ya tenía todo lo sugerido');
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(listaEnTexto(nombreProyecto, items, false));
      toast.success('Lista copiada (sin materiales), lista para WhatsApp');
    } catch {
      toast.error('No se pudo copiar');
    }
  };

  const guardar = async () => {
    if (!edit) return;
    const body = { categoria: edit.categoria, nombre: edit.nombre, cantidad: edit.cantidad ?? 1, unidad: edit.unidad ?? '', nota: edit.nota ?? '' };
    const ok = edit.nuevo
      ? await llamar(base, 'POST', { accion: 'item', ...body }, 'Agregado')
      : await llamar(`${base}/${edit.id}`, 'PATCH', body, 'Guardado');
    if (ok) setEdit(null);
  };

  return (
    <Card className="mb-6 scroll-mt-20" id="preparacion-obra">
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="font-display flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-primary" /> Preparación antes de salir
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Herramientas y materiales que hay que llevar, para que nada se quede.</p>
          </div>
          <div className="grid grid-flow-col auto-cols-fr gap-2 sm:flex">
            <Button variant="outline" size="sm" onClick={() => setEdit({ nuevo: true, categoria: 'herramienta', nombre: '', cantidad: 1 })}>
              <Plus className="w-4 h-4 mr-1" /> Agregar
            </Button>
            {items.length > 0 && (
              <Button variant="outline" size="sm" onClick={copiar}><Copy className="w-4 h-4 mr-1" /> Copiar</Button>
            )}
            {items.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" aria-label="Más opciones"><MoreVertical className="w-4 h-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={generar} disabled={ocupado}><Sparkles className="w-4 h-4 mr-2" /> Completar con sugerencias</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setOcultarListos(!ocultarListos)}>
                    {ocultarListos ? <Eye className="w-4 h-4 mr-2" /> : <EyeOff className="w-4 h-4 mr-2" />}
                    {ocultarListos ? 'Mostrar lo cargado' : 'Ocultar lo cargado'}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setDesmarcar(true)}><RotateCcw className="w-4 h-4 mr-2" /> Desmarcar todo (nuevo viaje)</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
        {items.length > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{listos} de {items.length} cargados</span>
              <span className={`font-semibold ${pct === 100 ? 'text-emerald-600' : ''}`}>{pct === 100 ? 'Todo listo' : `${pct}%`}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className={`h-full rounded-full transition-all ${pct === 100 ? 'bg-emerald-600' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {items.length === 0 && (
          <div className="rounded-lg border border-dashed p-4 text-sm">
            <p className="text-muted-foreground">
              Genera la lista según el trabajo del proyecto (canalización, tendido, ponchado, equipos…) y los materiales de la cotización. Luego la ajustas.
            </p>
            <Button className="mt-3" size="sm" onClick={generar} disabled={ocupado}><Sparkles className="w-4 h-4 mr-1" /> Generar lista</Button>
          </div>
        )}

        {grupos.map(({ c, items: lista }) => {
          const visibles = ocultarListos ? lista.filter((i) => !i.listo) : lista;
          const hechos = lista.filter((i) => i.listo).length;
          return (
            <section key={c.id} className="space-y-2">
              <h3 className="flex items-center justify-between text-sm font-semibold">
                <span>{c.label}{!c.tecnico && <span className="ml-2 text-xs font-normal text-muted-foreground">(solo oficina)</span>}</span>
                <span className="text-xs font-normal text-muted-foreground tabular-nums">{hechos}/{lista.length}</span>
              </h3>
              {visibles.length === 0 ? (
                <p className="text-xs text-muted-foreground">Todo cargado.</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {visibles.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-3 py-2">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-emerald-600" checked={i.listo} onChange={() => marcar(i)} aria-label={`Cargado: ${i.nombre}`} />
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm ${i.listo ? 'text-muted-foreground line-through' : ''}`}>{i.nombre}</p>
                        {(i.nota || (i.listo && i.listoPor)) && (
                          <p className="text-xs text-muted-foreground">{[i.nota, i.listo && i.listoPor ? `Cargado por ${i.listoPor}` : null].filter(Boolean).join(' · ')}</p>
                        )}
                      </div>
                      {(i.cantidad > 1 || i.unidad) && (
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{i.cantidad} {i.unidad ?? ''}</span>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Opciones"><MoreVertical className="w-4 h-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setEdit({ ...i })}><Edit className="w-4 h-4 mr-2" /> Editar</DropdownMenuItem>
                          <DropdownMenuItem className="text-red-600" onClick={() => llamar(`${base}/${i.id}`, 'DELETE', undefined, 'Quitado de la lista')}>
                            <Trash2 className="w-4 h-4 mr-2" /> Quitar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
        {items.length > 0 && (
          <p className="text-xs text-muted-foreground">Los técnicos ven esta lista en su celular y pueden marcar lo cargado. No ven los materiales de la cotización.</p>
        )}
      </CardContent>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{edit?.nuevo ? 'Agregar a la lista' : 'Editar'}</DialogTitle>
            <DialogDescription>Algo que hay que llevar a la obra.</DialogDescription>
          </DialogHeader>
          {edit && (
            <div className="space-y-3 text-sm">
              <label className="block space-y-1">
                <span>Qué hay que llevar</span>
                <Input value={edit.nombre ?? ''} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} placeholder="Ej. Probador portátil de CCTV" autoFocus />
              </label>
              <label className="block space-y-1">
                <span>Grupo</span>
                <select className={selectCls} value={edit.categoria ?? 'herramienta'} onChange={(e) => setEdit({ ...edit, categoria: e.target.value })}>
                  {CATEGORIAS_PREP.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span>Cantidad</span>
                  <Input inputMode="numeric" value={edit.cantidad ?? 1} onChange={(e) => setEdit({ ...edit, cantidad: parseInt(e.target.value.replace(/\D/g, '')) || 1 })} />
                </label>
                <label className="block space-y-1">
                  <span>Unidad (opcional)</span>
                  <Input value={edit.unidad ?? ''} onChange={(e) => setEdit({ ...edit, unidad: e.target.value })} placeholder="und, cajas…" />
                </label>
              </div>
              <label className="block space-y-1">
                <span>Nota (opcional)</span>
                <Input value={edit.nota ?? ''} onChange={(e) => setEdit({ ...edit, nota: e.target.value })} placeholder="Ej. con baterías cargadas" />
              </label>
            </div>
          )}
          <DialogFooter>
            <Button onClick={guardar} disabled={ocupado || !edit?.nombre?.trim()}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={desmarcar} onOpenChange={setDesmarcar}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>¿Desmarcar todo?</DialogTitle>
            <DialogDescription>La lista queda igual, pero todo vuelve a "sin cargar" para revisar de nuevo antes del próximo viaje.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDesmarcar(false)}>Cancelar</Button>
            <Button disabled={ocupado} onClick={async () => { if (await llamar(base, 'POST', { accion: 'desmarcar' }, 'Lista desmarcada')) setDesmarcar(false); }}>Desmarcar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
