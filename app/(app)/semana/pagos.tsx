'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Bell, Check, CreditCard, Landmark, Loader2, Plus, Receipt, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { TIPOS_PAGO, TipoPago, fechaCorta, hoyRD, proximoCorte, proximoPago } from '@/lib/pagos';

type Pago = {
  id: string; nombre: string; tipo: TipoPago; diaPago: number; diaCorte: number | null;
  avisarDias: number; nota: string | null; ultimoPagado: string | null;
};

type Form = { id?: string; nombre: string; tipo: TipoPago; diaPago: string; diaCorte: string; avisarDias: string; nota: string };

const ICONO: Record<TipoPago, React.ElementType> = { tarjeta: CreditCard, impuesto: Landmark, otro: Receipt };

function cuando(dias: number) {
  if (dias < 0) return `Vencido hace ${-dias} ${dias === -1 ? 'día' : 'días'}`;
  if (dias === 0) return 'Vence hoy';
  if (dias === 1) return 'Vence mañana';
  return `Vence en ${dias} días`;
}

export default function PagosRecurrentes() {
  const [pagos, setPagos] = useState<Pago[] | null>(null);
  const [hoy, setHoy] = useState(hoyRD());
  const [form, setForm] = useState<Form | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/pagos-recurrentes', { cache: 'no-store' });
        if (!r.ok) throw new Error();
        const j = await r.json();
        setPagos(j.pagos);
        if (j.hoy) setHoy(j.hoy);
      } catch {
        setPagos([]);
        toast.error('No se pudieron cargar los pagos');
      }
    })();
  }, []);

  const filas = (pagos ?? [])
    .map(p => ({ p, prox: proximoPago(p, hoy), corte: p.diaCorte ? proximoCorte(p.diaCorte, hoy) : null }))
    .sort((a, b) => a.prox.fecha.localeCompare(b.prox.fecha));

  const urgentes = filas.filter(f => f.prox.estado !== 'ok').length;

  async function enviar(url: string, method: string, body?: unknown) {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Error');
    return j;
  }

  async function marcar(p: Pago, pagado: boolean) {
    try {
      const j = await enviar(`/api/pagos-recurrentes/${p.id}`, 'PATCH', { pagado });
      setPagos(l => l?.map(x => x.id === p.id ? j.pago : x) ?? l);
      if (pagado) toast.success(`${p.nombre}: pagado`, { action: { label: 'Deshacer', onClick: () => marcar(j.pago, false) } });
    } catch {
      toast.error('No se guardó. Intenta de nuevo.');
    }
  }

  async function guardar() {
    if (!form) return;
    const datos = {
      nombre: form.nombre, tipo: form.tipo, diaPago: parseInt(form.diaPago, 10),
      diaCorte: form.tipo === 'tarjeta' && form.diaCorte ? parseInt(form.diaCorte, 10) : null,
      avisarDias: form.avisarDias === '' ? 3 : parseInt(form.avisarDias, 10), nota: form.nota,
    };
    setGuardando(true);
    try {
      if (form.id) {
        const j = await enviar(`/api/pagos-recurrentes/${form.id}`, 'PATCH', datos);
        setPagos(l => l?.map(x => x.id === form.id ? j.pago : x) ?? l);
      } else {
        const j = await enviar('/api/pagos-recurrentes', 'POST', datos);
        setPagos(l => [...(l ?? []), ...j.pagos]);
      }
      setForm(null);
    } catch (e: any) {
      toast.error(e?.message && e.message !== 'Error' ? e.message : 'No se guardó. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!form?.id) return;
    setGuardando(true);
    try {
      await enviar(`/api/pagos-recurrentes/${form.id}`, 'DELETE');
      setPagos(l => l?.filter(x => x.id !== form.id) ?? l);
      setForm(null);
      setConfirmarBorrar(false);
    } catch {
      toast.error('No se pudo borrar');
    } finally {
      setGuardando(false);
    }
  }

  const input = 'h-11 w-full rounded-lg border bg-background px-3 text-base focus:outline-none focus:ring-2 focus:ring-primary';

  return (
    <>
      <section className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-sm">
        <p className="text-sm opacity-80">Pagos del mes</p>
        <h1 className="font-display text-xl font-bold leading-tight sm:text-2xl">
          {pagos === null ? '…' : urgentes === 0 ? 'Todo al día' : `${urgentes} por pagar pronto`}
        </h1>
        <p className="mt-2 flex items-center gap-1.5 text-sm opacity-85">
          <Bell className="h-4 w-4" /> Te aviso por correo antes del corte y de la fecha límite.
        </p>
      </section>

      {pagos === null ? (
        <div className="flex min-h-[30vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : filas.length === 0 ? (
        <div className="mt-6 rounded-2xl border bg-background p-6 text-center">
          <CreditCard className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-2 font-medium">Todavía no hay pagos</p>
          <p className="mt-1 text-sm text-muted-foreground">Agrega tus tarjetas (día de corte y de pago) y las fechas de la DGII.</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y overflow-hidden rounded-xl border bg-background">
          {filas.map(({ p, prox, corte }) => {
            const Icono = ICONO[p.tipo] ?? Receipt;
            const color = prox.estado === 'vencido' ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200'
              : prox.estado === 'pronto' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'bg-muted text-muted-foreground';
            return (
              <li key={p.id} className="flex items-center gap-2 pr-2">
                <button onClick={() => setForm({ id: p.id, nombre: p.nombre, tipo: p.tipo, diaPago: String(p.diaPago), diaCorte: p.diaCorte ? String(p.diaCorte) : '', avisarDias: String(p.avisarDias), nota: p.nota ?? '' })}
                  className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-4 text-left">
                  <Icono className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium leading-snug">{p.nombre}</span>
                    <span className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-xs">
                      <span className={`rounded px-1.5 py-0.5 ${color}`}>{cuando(prox.dias)} · {fechaCorta(prox.fecha)}</span>
                      {corte && <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">Corta {corte.dias === 0 ? 'hoy' : fechaCorta(corte.fecha)}</span>}
                    </span>
                    {p.nota && <span className="mt-1 block truncate text-xs text-muted-foreground">{p.nota}</span>}
                  </span>
                </button>
                <Button variant="outline" className="h-11 shrink-0 px-3" onClick={() => marcar(p, true)} aria-label={`Marcar ${p.nombre} como pagado`}>
                  <Check className="mr-1 h-4 w-4" /> Pagado
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-3 px-1 text-xs text-muted-foreground">
        Al marcar "Pagado" pasa al mes siguiente. Si te equivocas, abre el pago y toca "Desmarcar el último pago".
      </p>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-4 py-3 backdrop-blur lg:left-64"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto flex max-w-2xl">
          <Button className="h-12 flex-1 text-base" onClick={() => setForm({ nombre: '', tipo: 'tarjeta', diaPago: '', diaCorte: '', avisarDias: '3', nota: '' })}>
            <Plus className="mr-1 h-5 w-5" /> Agregar pago
          </Button>
        </div>
      </div>

      <Dialog open={!!form} onOpenChange={o => { if (!o) { setForm(null); setConfirmarBorrar(false); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{form?.id ? 'Editar pago' : 'Nuevo pago'}</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-4">
              <input value={form.nombre} maxLength={120} placeholder='Nombre, por ejemplo "Tarjeta APAP"'
                onChange={e => setForm({ ...form, nombre: e.target.value })} className={input} />
              <p className="-mt-2 text-xs text-muted-foreground">No escribas números de tarjeta: basta con un nombre para reconocerla.</p>
              <div className="flex flex-wrap gap-2">
                {TIPOS_PAGO.map(t => (
                  <button key={t.id} type="button" onClick={() => setForm({ ...form, tipo: t.id })}
                    className={`h-10 rounded-full border px-4 text-sm ${form.tipo === t.id ? 'border-primary bg-primary/10 font-medium text-primary' : ''}`}>{t.nombre}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium">Día límite de pago
                  <input type="number" inputMode="numeric" min={1} max={31} value={form.diaPago}
                    onChange={e => setForm({ ...form, diaPago: e.target.value })} className={`${input} mt-1`} />
                </label>
                {form.tipo === 'tarjeta' && (
                  <label className="text-sm font-medium">Día de corte
                    <input type="number" inputMode="numeric" min={1} max={31} value={form.diaCorte}
                      onChange={e => setForm({ ...form, diaCorte: e.target.value })} className={`${input} mt-1`} />
                  </label>
                )}
                <label className="text-sm font-medium">Avisar días antes
                  <input type="number" inputMode="numeric" min={0} max={15} value={form.avisarDias}
                    onChange={e => setForm({ ...form, avisarDias: e.target.value })} className={`${input} mt-1`} />
                </label>
              </div>
              <input value={form.nota} maxLength={500} placeholder="Nota (opcional)"
                onChange={e => setForm({ ...form, nota: e.target.value })} className={input} />

              {form.id && (confirmarBorrar ? (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
                  <span className="flex-1">¿Borrar este pago?</span>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmarBorrar(false)}>No</Button>
                  <Button size="sm" variant="destructive" onClick={borrar} disabled={guardando}>Borrar</Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => {
                    const p = pagos?.find(x => x.id === form.id); if (p) { marcar(p, false); setForm(null); }
                  }}>
                    <Undo2 className="mr-1 h-4 w-4" /> Desmarcar el último pago
                  </Button>
                  <Button type="button" variant="outline" className="h-11 text-red-600" onClick={() => setConfirmarBorrar(true)} aria-label="Borrar">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="ghost" className="h-11" onClick={() => setForm(null)}>Cancelar</Button>
            <Button className="h-11" onClick={guardar} disabled={guardando || !form?.nombre.trim() || !form?.diaPago}>
              {guardando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
