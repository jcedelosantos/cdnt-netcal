'use client';

// "Recibos de técnicos" del proyecto: días y tarifa de cada técnico, recibo para cada uno, enviarlo
// por WhatsApp y ver quién aprobó el monto desde su celular. Usa el módulo de pagos de Técnicos.
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import DiasMarcados from './dias-marcados';
import { Receipt, Plus, Send, Copy, MessageCircle, CheckCircle2, Clock, Trash2, Banknote, Undo2, FileText, SlidersHorizontal, Paperclip } from 'lucide-react';

interface Tec { id: string; nombre: string; telefono: string | null; tarifaDiaria: number; asignado: boolean }
interface ReciboFila {
  reciboId: string | null; numero: string | null; aprobado: boolean; aprobadoEn: string | null; tecnicoId: string; nombre: string;
  telefono: string | null; dias: number; tarifaDia: number; factor: number; factorMotivo: string | null; bruto: number; anticipos: number; neto: number; reposicion: number; notaReposicion: string | null; bono: number; bonoConcepto: string | null; concepto: string | null;
  pagado: boolean; pagadoEn: string | null; metodoPago: string | null; referencia: string | null; tieneComprobante: boolean;
}
interface Periodo {
  id: string; nombre: string; estado: string; fechaInicio: string; fechaFin: string; fechaPago: string | null; totalNeto: number;
  soloEsteProyecto: boolean; recibos: ReciboFila[];
}
interface Fila { tecnicoId: string; incluir: boolean; dias: string; tarifaDia: string; extra: string; reposicion: string; notaReposicion: string }

const rd = (n: number) => `RD$ ${Math.round(n).toLocaleString('es-DO')}`;
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo' }).format(new Date());
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'America/Santo_Domingo' });
const FACTORES = [
  { value: '1', label: 'Sin ajuste (×1)' },
  { value: '1.25', label: '×1.25' },
  { value: '1.5', label: '×1.5 (fuera de la ciudad / jornada extendida)' },
  { value: '2', label: '×2' },
];
// Total sin el ajuste, con la tarifa que se esté poniendo: neto − ajuste actual − salario viejo + salario nuevo.
const sinAjusteDe = (a: { r: { neto: number; bono: number; dias: number; tarifaDia: number; factor: number }; tarifa: string }) =>
  a.r.neto - a.r.bono + ((parseFloat(a.tarifa) || 0) - a.r.tarifaDia) * a.r.dias * a.r.factor;
const selectCls = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

export default function RecibosTecnicos({ projectId }: { projectId: string }) {
  const [datos, setDatos] = useState<{ tecnicos: Tec[]; periodos: Periodo[] } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nuevo, setNuevo] = useState<{ fechaInicio: string; fechaFin: string; factor: string; factorMotivo: string; filas: Fila[] } | null>(null);
  const [envio, setEnvio] = useState<{ tel: string; nombre: string; mensaje: string } | null>(null);
  const [borrar, setBorrar] = useState<Periodo | null>(null);
  // Ajustar el total de un técnico (ej. llevarlo a RD$8,000): guarda la diferencia como ajuste.
  const [ajuste, setAjuste] = useState<{ p: Periodo; r: ReciboFila; total: string; tarifa: string; concepto: string; bonoConcepto: string } | null>(null);
  // Registrar el pago de un técnico, con el comprobante (foto o PDF de la transferencia).
  const [pago, setPago] = useState<{ p: Periodo; r: ReciboFila; fecha: string; metodoPago: string; referencia: string; archivo: File | null } | null>(null);
  const [deshacer, setDeshacer] = useState<{ p: Periodo; r: ReciboFila } | null>(null);

  const base = `/api/projects/${projectId}/recibos`;
  const cargar = useCallback(async () => {
    const res = await fetch(base);
    if (res.ok) setDatos(await res.json());
  }, [base]);
  useEffect(() => { cargar(); }, [cargar]);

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

  const guardarPago = async () => {
    if (!pago) return;
    const f = new FormData();
    f.set('tecnicoId', pago.r.tecnicoId); f.set('fecha', pago.fecha); f.set('metodoPago', pago.metodoPago); f.set('referencia', pago.referencia);
    if (pago.archivo) f.set('archivo', pago.archivo);
    setOcupado(true);
    try {
      const res = await fetch(`${base}/${pago.p.id}/pago`, { method: 'POST', body: f });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error ?? 'No se pudo guardar'); return; }
      toast.success(`Pago de ${pago.r.nombre} registrado`);
      setPago(null);
      await cargar();
    } finally {
      setOcupado(false);
    }
  };

  if (!datos) return null;

  const abrirNuevo = () => setNuevo({
    fechaInicio: hoy(), fechaFin: hoy(), factor: '1', factorMotivo: '',
    filas: datos.tecnicos.map((t) => ({ tecnicoId: t.id, incluir: t.asignado, dias: '', tarifaDia: t.tarifaDiaria ? String(t.tarifaDiaria) : '', extra: '', reposicion: '', notaReposicion: '' })),
  });

  const totalFila = (f: Fila, factor: string) =>
    (parseFloat(f.dias) || 0) * (parseFloat(f.tarifaDia) || 0) * (parseFloat(factor) || 1) + (parseFloat(f.extra) || 0) + (parseFloat(f.reposicion) || 0);

  const crear = async () => {
    if (!nuevo) return;
    const tecnicos = nuevo.filas.filter((f) => f.incluir).map((f) => ({ tecnicoId: f.tecnicoId, dias: parseFloat(f.dias) || 0, tarifaDia: parseFloat(f.tarifaDia) || 0, extra: parseFloat(f.extra) || 0, reposicion: parseFloat(f.reposicion) || 0, notaReposicion: f.notaReposicion }));
    const ok = await llamar(base, 'POST', { fechaInicio: nuevo.fechaInicio, fechaFin: nuevo.fechaFin, factor: nuevo.factor, factorMotivo: nuevo.factorMotivo, tecnicos }, 'Recibos creados');
    if (ok) setNuevo(null);
  };

  const abrirEnvio = (p: Periodo, r: ReciboFila) => {
    const url = `${window.location.origin}/tecnico/recibos${r.reciboId ? `#${r.reciboId}` : ''}`;
    // Mensaje de solo texto con todo lo que se tomó en cuenta (para WhatsApp o copiar).
    const salario = r.neto + r.anticipos - r.reposicion - r.bono;
    const rango = (() => {
      const f = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      return p.fechaInicio.slice(0, 10) === p.fechaFin.slice(0, 10) ? f(p.fechaInicio) : `del ${f(p.fechaInicio)} al ${f(p.fechaFin)}`;
    })();
    const dias = `${r.dias.toLocaleString('es-DO')} ${r.dias === 1 ? 'día' : 'días'}${r.dias % 1 ? ' (incluye medio día)' : ''}`;
    const mensaje = [
      `Hola ${r.nombre.split(' ')[0]}, este es tu recibo de pago de *${p.nombre}*:`,
      '',
      `• Días trabajados: ${dias}, ${rango}.`,
      `• Tarifa base: ${rd(r.tarifaDia)} por día.`,
      ...(r.factor !== 1 ? [`• Ajuste ×${r.factor}${r.factorMotivo ? ` por ${r.factorMotivo.toLowerCase()}` : ''}: ${rd(r.tarifaDia * r.factor)} por día.`] : []),
      `• ${r.concepto ?? 'Salario'}: ${rd(salario)}.`,
      ...(r.bono !== 0 ? [`• ${r.bonoConcepto ?? 'Ajuste'}: ${r.bono > 0 ? '+' : '−'}${rd(Math.abs(r.bono))}.`] : []),
      ...(r.reposicion > 0 ? [`• ${r.notaReposicion ?? 'Reposición de compras'}: ${rd(r.reposicion)}.`] : []),
      ...(r.anticipos > 0 ? [`• Avances ya recibidos: −${rd(r.anticipos)}.`] : []),
      `*Total ${p.estado === 'pagado' ? 'pagado' : 'a recibir'}: ${rd(r.neto)}*`,
      '',
      'Revísalo y marca la casilla para aprobar el monto (entras con tu celular y tu PIN):',
      url,
    ].join('\n');
    const tel = String(r.telefono ?? '').replace(/\D/g, '');
    setEnvio({ tel: tel.length === 10 ? `1${tel}` : tel, nombre: r.nombre, mensaje });
  };

  // Mismo PDF de Técnicos > Pagos: logo y datos de la empresa, ficha del técnico, jornadas y firma.
  const descargarPDF = async (p: Periodo, r: ReciboFila) => {
    try {
      const [per, cfg, tecs] = await Promise.all([
        fetch(`/api/periodos-pago/${p.id}`).then((x) => x.json()),
        fetch('/api/configuracion').then((x) => x.json()),
        fetch('/api/tecnicos').then((x) => x.json()),
      ]);
      const lista = Array.isArray(tecs) ? tecs : tecs?.tecnicos ?? [];
      const d = (per.detalles ?? []).find((x: any) => x.tecnicoId === r.tecnicoId);
      if (!d) { toast.error('No se encontró el recibo'); return; }
      const { generarReciboTecnicoPDF } = await import('@/lib/recibo-pdf');
      await generarReciboTecnicoPDF({
        empresa: cfg?.config ?? {}, p: per, d,
        tec: lista.find((t: any) => t.id === r.tecnicoId) ?? { nombre: r.nombre },
        jornadasTec: (per.jornadas ?? []).filter((j: any) => j.tecnicoId === r.tecnicoId),
      });
    } catch {
      toast.error('No se pudo generar el PDF');
    }
  };

  const totalNuevo = nuevo ? nuevo.filas.filter((f) => f.incluir).reduce((s, f) => s + totalFila(f, nuevo.factor), 0) : 0;

  return (
    <Card className="mb-6 scroll-mt-20" id="recibos-tecnicos">
      <CardHeader className="space-y-1">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="font-display flex items-center gap-2"><Receipt className="w-5 h-5 text-primary" /> Recibos de técnicos</CardTitle>
          <Button size="sm" onClick={abrirNuevo}><Plus className="w-4 h-4 mr-1" /> Nuevo recibo</Button>
        </div>
        <p className="text-sm text-muted-foreground">Cada técnico ve su recibo en el celular y marca la casilla para aprobar el monto. Aquí ves quién aprobó.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <DiasMarcados projectId={projectId} onGenerado={cargar} />
        {datos.periodos.length === 0 && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Todavía no hay recibos en este proyecto.</p>}
        {datos.periodos.map((p) => {
          const aprobados = p.recibos.filter((r) => r.aprobado).length;
          const pagados = p.recibos.filter((r) => r.pagado).length;
          return (
            <section key={p.id} className="rounded-lg border">
              <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold">{p.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.estado === 'pagado' ? `Pagado${p.fechaPago ? ` el ${fechaCorta(p.fechaPago)}` : ''}` : pagados > 0 ? `${pagados} de ${p.recibos.length} pagados` : 'Por pagar'} · {aprobados} de {p.recibos.length} aprobados · Total {rd(p.totalNeto)}
                  </p>
                </div>
                {p.soloEsteProyecto && (
                  <div className="flex gap-2">
                    {p.estado === 'pagado' ? (
                      <Button size="sm" variant="outline" disabled={ocupado} onClick={() => llamar(`${base}/${p.id}`, 'PATCH', { pagado: false }, 'Marcado por pagar')}><Undo2 className="w-4 h-4 mr-1" /> Por pagar</Button>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" disabled={ocupado} onClick={() => llamar(`${base}/${p.id}`, 'PATCH', { pagado: true }, 'Marcado como pagado')}><Banknote className="w-4 h-4 mr-1" /> Todos pagados</Button>
                        <Button size="sm" variant="ghost" className="text-destructive" aria-label="Borrar recibos" onClick={() => setBorrar(p)}><Trash2 className="w-4 h-4" /></Button>
                      </>
                    )}
                  </div>
                )}
              </div>
              <ul className="divide-y">
                {p.recibos.map((r) => (
                  <li key={r.tecnicoId} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{r.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.concepto ? `${r.concepto}: ` : ''}{r.dias.toLocaleString('es-DO')} {r.dias === 1 ? 'día' : 'días'} × {rd(r.tarifaDia)}{r.factor !== 1 ? ` × ${r.factor}` : ''}{r.bono !== 0 ? ` ${r.bono > 0 ? '+' : '−'} ${(r.bonoConcepto ?? 'ajuste').toLowerCase()} ${rd(Math.abs(r.bono))}` : ''}{r.reposicion > 0 ? ` + compras ${rd(r.reposicion)}` : ''}{r.anticipos > 0 ? ` − avances ${rd(r.anticipos)}` : ''}
                      </p>
                      {r.aprobado
                        ? <p className="flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Aprobó el monto{r.aprobadoEn ? ` (${fechaCorta(r.aprobadoEn)})` : ''}</p>
                        : <p className="flex items-center gap-1 text-xs text-amber-700"><Clock className="h-3 w-3" /> Falta su aprobación</p>}
                      {r.pagado && (
                        <p className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-emerald-700">
                          <span className="flex items-center gap-1"><Banknote className="h-3 w-3" /> Pagado{r.pagadoEn ? ` el ${fechaCorta(r.pagadoEn)}` : ''}{r.metodoPago ? ` · ${r.metodoPago}` : ''}{r.referencia ? ` · ${r.referencia}` : ''}</span>
                          {r.tieneComprobante && (
                            <a className="flex items-center gap-1 underline" href={`${base}/${p.id}/pago?tecnicoId=${r.tecnicoId}`} target="_blank" rel="noopener noreferrer"><Paperclip className="h-3 w-3" /> Ver comprobante</a>
                          )}
                          {p.soloEsteProyecto && (
                            <button type="button" className="text-muted-foreground underline" onClick={() => setDeshacer({ p, r })}>Deshacer</button>
                          )}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">{rd(r.neto)}</span>
                    {!r.pagado && p.soloEsteProyecto && (
                      <Button size="sm" variant="outline" className="border-emerald-600 text-emerald-700" aria-label={`Registrar el pago de ${r.nombre}`}
                        onClick={() => setPago({ p, r, fecha: hoy(), metodoPago: 'Transferencia', referencia: '', archivo: null })}>
                        <Banknote className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">Registrar pago</span>
                      </Button>
                    )}
                    {!r.pagado && p.soloEsteProyecto && (
                      <Button size="sm" variant="ghost" onClick={() => setAjuste({ p, r, total: String(Math.round(r.neto)), tarifa: String(r.tarifaDia), concepto: r.concepto ?? '', bonoConcepto: r.bonoConcepto ?? '' })} aria-label={`Ajustar el total de ${r.nombre}`}>
                        <SlidersHorizontal className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">Ajustar</span>
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => descargarPDF(p, r)} aria-label={`PDF del recibo de ${r.nombre}`}><FileText className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">PDF</span></Button>
                    <Button size="sm" variant="outline" onClick={() => abrirEnvio(p, r)}><Send className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">Enviar</span></Button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </CardContent>

      {/* Nuevo recibo */}
      <Dialog open={!!nuevo} onOpenChange={(o) => !o && setNuevo(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nuevo recibo de técnicos</DialogTitle>
            <DialogDescription>Pon los días (puede ser 4.5) y la tarifa por día de cada uno. Se crea un recibo para cada técnico.</DialogDescription>
          </DialogHeader>
          {nuevo && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1"><span>Desde</span><Input type="date" value={nuevo.fechaInicio} onChange={(e) => setNuevo({ ...nuevo, fechaInicio: e.target.value })} /></label>
                <label className="space-y-1"><span>Hasta</span><Input type="date" value={nuevo.fechaFin} onChange={(e) => setNuevo({ ...nuevo, fechaFin: e.target.value })} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span>Ajuste de la tarifa</span>
                  <select className={selectCls} value={nuevo.factor} onChange={(e) => {
                    const v = e.target.value;
                    setNuevo({ ...nuevo, factor: v, factorMotivo: v === '1' ? '' : nuevo.factorMotivo || (v === '1.5' ? 'Fuera de la ciudad / jornada extendida' : '') });
                  }}>
                    {FACTORES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </label>
                {nuevo.factor !== '1' && (
                  <label className="space-y-1"><span>Motivo</span><Input value={nuevo.factorMotivo} onChange={(e) => setNuevo({ ...nuevo, factorMotivo: e.target.value })} /></label>
                )}
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr><th className="p-2 text-left">Técnico</th><th className="p-2 text-left w-20">Días</th><th className="p-2 text-left w-28">Tarifa/día</th><th className="p-2 text-left w-24">Bono</th><th className="p-2 text-left w-28" title="Lo que el técnico pagó de su bolsillo (materiales) y se le repone">Reposición compras</th><th className="p-2 text-right w-28">Total</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {nuevo.filas.map((f, i) => {
                      const t = datos.tecnicos.find((x) => x.id === f.tecnicoId);
                      const set = (cambio: Partial<Fila>) => setNuevo({ ...nuevo, filas: nuevo.filas.map((x, j) => (j === i ? { ...x, ...cambio } : x)) });
                      return (
                        <tr key={f.tecnicoId} className={f.incluir ? '' : 'opacity-50'}>
                          <td className="p-2">
                            <label className="flex items-center gap-2">
                              <input type="checkbox" className="h-4 w-4" checked={f.incluir} onChange={(e) => set({ incluir: e.target.checked })} />
                              <span>{t?.nombre}</span>
                            </label>
                          </td>
                          <td className="p-2"><Input inputMode="decimal" value={f.dias} disabled={!f.incluir} onChange={(e) => set({ dias: e.target.value.replace(',', '.') })} placeholder="4.5" aria-label={`Días de ${t?.nombre}`} /></td>
                          <td className="p-2"><Input inputMode="numeric" value={f.tarifaDia} disabled={!f.incluir} onChange={(e) => set({ tarifaDia: e.target.value.replace(/[^\d.]/g, '') })} aria-label={`Tarifa de ${t?.nombre}`} /></td>
                          <td className="p-2"><Input inputMode="numeric" value={f.extra} disabled={!f.incluir} onChange={(e) => set({ extra: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" aria-label={`Bono de ${t?.nombre}`} /></td>
                          <td className="p-2 space-y-1">
                            <Input inputMode="numeric" value={f.reposicion} disabled={!f.incluir} onChange={(e) => set({ reposicion: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0" aria-label={`Reposición de compras de ${t?.nombre}`} />
                            {(parseFloat(f.reposicion) || 0) > 0 && (
                              <Input value={f.notaReposicion} onChange={(e) => set({ notaReposicion: e.target.value })} placeholder="Qué compró" aria-label={`Qué compró ${t?.nombre}`} />
                            )}
                          </td>
                          <td className="p-2 text-right tabular-nums">{f.incluir ? rd(totalFila(f, nuevo.factor)) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">Bono: pago adicional al salario. Reposición de compras: lo que el técnico pagó de su bolsillo (materiales) y se le devuelve; sale aparte en su recibo.</p>
              <p className="text-right font-semibold">Total: {rd(totalNuevo)}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setNuevo(null)}>Cancelar</Button>
            <Button onClick={crear} disabled={ocupado || totalNuevo <= 0}>Crear recibos</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enviar */}
      <Dialog open={!!envio} onOpenChange={(o) => !o && setEnvio(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enviar recibo a {envio?.nombre}</DialogTitle>
            <DialogDescription>Lo ve en su celular, en "Mis recibos", y marca la casilla para aprobar el monto.</DialogDescription>
          </DialogHeader>
          {envio && <Textarea rows={8} value={envio.mensaje} onChange={(e) => setEnvio({ ...envio, mensaje: e.target.value })} />}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={async () => {
              try { await navigator.clipboard.writeText(envio?.mensaje ?? ''); toast.success('Mensaje copiado'); } catch { toast.error('No se pudo copiar'); }
            }}><Copy className="w-4 h-4 mr-1" /> Copiar mensaje</Button>
            {envio && (
              <Button asChild>
                <a href={`https://wa.me/${envio.tel}?text=${encodeURIComponent(envio.mensaje)}`} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="w-4 h-4 mr-1" /> Enviar por WhatsApp
                </a>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ajustar total */}
      <Dialog open={!!ajuste} onOpenChange={(o) => !o && setAjuste(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Ajustar el recibo de {ajuste?.r.nombre}</DialogTitle>
            <DialogDescription>
              Puedes cambiar su tarifa por día y poner el total que va a recibir. La diferencia sale en su recibo como "Ajuste" y tendrá que aprobar el monto de nuevo.
            </DialogDescription>
          </DialogHeader>
          {ajuste && (() => {
            const sinAjuste = sinAjusteDe(ajuste);
            const bono = (parseFloat(ajuste.total) || 0) - sinAjuste;
            return (
              <div className="space-y-2 text-sm">
                <label className="block space-y-1">
                  <span>Trabajo realizado (opcional)</span>
                  <Input value={ajuste.concepto} onChange={(e) => setAjuste({ ...ajuste, concepto: e.target.value })} placeholder="Ej. Instalación de extractor" />
                </label>
                <label className="block space-y-1">
                  <span>Tarifa por día (RD$)</span>
                  <Input inputMode="numeric" value={ajuste.tarifa} onChange={(e) => setAjuste({ ...ajuste, tarifa: e.target.value.replace(/[^\d.]/g, '') })} />
                </label>
                <p className="text-muted-foreground">{ajuste.r.dias.toLocaleString('es-DO')} días × {rd(parseFloat(ajuste.tarifa) || 0)}{ajuste.r.factor !== 1 ? ` × ${ajuste.r.factor}` : ''} = {rd((parseFloat(ajuste.tarifa) || 0) * ajuste.r.dias * ajuste.r.factor)}</p>
                <label className="block space-y-1">
                  <span>Total a recibir (RD$)</span>
                  <Input inputMode="numeric" value={ajuste.total} onChange={(e) => setAjuste({ ...ajuste, total: e.target.value.replace(/[^\d.]/g, '') })} autoFocus />
                </label>
                <p className="text-muted-foreground">Sin ajuste: {rd(sinAjuste)} · Ajuste: {bono >= 0 ? '+' : '−'}{rd(Math.abs(bono))}</p>
                {Math.abs(bono) >= 0.5 && (
                  <label className="block space-y-1">
                    <span>¿Qué es el ajuste? (opcional)</span>
                    <Input value={ajuste.bonoConcepto} onChange={(e) => setAjuste({ ...ajuste, bonoConcepto: e.target.value })} placeholder="Ej. Servicios logísticos (mensajería)" />
                  </label>
                )}
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAjuste(null)}>Cancelar</Button>
            <Button disabled={ocupado || !ajuste || !(parseFloat(ajuste.total) >= 0)} onClick={async () => {
              if (!ajuste) return;
              const bono = (parseFloat(ajuste.total) || 0) - sinAjusteDe(ajuste);
              const tarifa = parseFloat(ajuste.tarifa) || 0;
              const cuerpo = { tecnicoId: ajuste.r.tecnicoId, bono, concepto: ajuste.concepto, bonoConcepto: ajuste.bonoConcepto, ...(tarifa > 0 && tarifa !== ajuste.r.tarifaDia ? { tarifaDia: tarifa } : {}) };
              if (await llamar(`${base}/${ajuste.p.id}`, 'PATCH', { ajuste: cuerpo }, 'Recibo ajustado')) setAjuste(null);
            }}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Registrar pago de un técnico */}
      <Dialog open={!!pago} onOpenChange={(o) => !o && setPago(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Pago de {pago?.r.nombre}</DialogTitle>
            <DialogDescription>Marca su recibo como pagado ({pago ? rd(pago.r.neto) : ''}). Puedes subir la foto o el PDF de la transferencia.</DialogDescription>
          </DialogHeader>
          {pago && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1"><span>Fecha</span><Input type="date" value={pago.fecha} onChange={(e) => setPago({ ...pago, fecha: e.target.value })} /></label>
                <label className="space-y-1">
                  <span>Forma de pago</span>
                  <select className={selectCls} value={pago.metodoPago} onChange={(e) => setPago({ ...pago, metodoPago: e.target.value })}>
                    {['Transferencia', 'Efectivo', 'Cheque', 'Otro'].map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </label>
              </div>
              <label className="block space-y-1"><span>Referencia (opcional)</span><Input value={pago.referencia} onChange={(e) => setPago({ ...pago, referencia: e.target.value })} placeholder="No. de transferencia" /></label>
              <label className="block space-y-1">
                <span>Comprobante (opcional)</span>
                <Input type="file" accept="image/*,application/pdf" onChange={(e) => setPago({ ...pago, archivo: e.target.files?.[0] ?? null })} />
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPago(null)}>Cancelar</Button>
            <Button disabled={ocupado} onClick={guardarPago}><Banknote className="w-4 h-4 mr-1" /> Marcar pagado</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deshacer pago */}
      <Dialog open={!!deshacer} onOpenChange={(o) => !o && setDeshacer(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>¿Deshacer el pago de {deshacer?.r.nombre}?</DialogTitle>
            <DialogDescription>Vuelve a "Por pagar" y se quita el comprobante.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeshacer(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={ocupado} onClick={async () => {
              if (deshacer && await llamar(`${base}/${deshacer.p.id}/pago?tecnicoId=${deshacer.r.tecnicoId}`, 'DELETE', undefined, 'Pago deshecho')) setDeshacer(null);
            }}>Deshacer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Borrar */}
      <Dialog open={!!borrar} onOpenChange={(o) => !o && setBorrar(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>¿Borrar estos recibos?</DialogTitle>
            <DialogDescription>Se borran los recibos de {borrar?.nombre} y sus jornadas. Los técnicos dejan de verlos.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBorrar(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={ocupado} onClick={async () => { if (borrar && await llamar(`${base}/${borrar.id}`, 'DELETE', undefined, 'Recibos borrados')) setBorrar(null); }}>Borrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
