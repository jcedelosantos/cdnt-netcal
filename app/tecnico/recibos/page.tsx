'use client';

// Recibos de pago del técnico: lo que va a recibir (o recibió) por sus jornadas. Solo los suyos.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, CheckCircle2, Loader2, Printer, Receipt } from 'lucide-react';

interface Jornada {
  id: string; fecha: string; fechaFin: string | null; diasTrabajados: number; tipoJornada: string; tarifaDia: number; factor: number; factorMotivo: string | null;
  horasExtra: number; bonificacion: number; viaticos: number; transporte: number; alimentacion: number; descuento: number;
  totalJornada: number; actividades: string | null; proyecto: string | null;
}
interface Recibo {
  id: string; numero: string; fechaEmision: string; confirmado: boolean; confirmadoEn: string | null; pagado: boolean; pagadoEn?: string | null;
  periodo: { nombre: string; fechaInicio: string; fechaFin: string; fechaPago: string | null; metodoPago: string | null } | null;
  dias: number; jornadas: Jornada[]; reposicion: number; notaReposicion: string | null; bono: number; bonoConcepto?: string | null; concepto?: string | null; bruto: number; anticipos: number; descuentos: number; neto: number;
  empresa: { empresaNombre: string | null; empresaRNC: string | null; empresaTelefono: string | null } | null;
}

const rd = (n: number) => `RD$ ${Math.round(n).toLocaleString('es-DO')}`;
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const rango = (a: string, b?: string | null) => (b && b.slice(0, 10) !== a.slice(0, 10) ? `${fecha(a)} al ${fecha(b)}` : fecha(a));
const dias = (n: number) => `${n.toLocaleString('es-DO')} ${n === 1 ? 'día' : 'días'}`;
const TIPO: Record<string, string> = { completa: 'Jornada completa', media: 'Media jornada', horas: 'Por horas', nocturna: 'Nocturna', fin_semana: 'Fin de semana', feriado: 'Feriado' };

export default function TecnicoRecibos() {
  const router = useRouter();
  const [datos, setDatos] = useState<{ tecnico: { nombre: string }; recibos: Recibo[] } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    const res = await fetch('/api/tecnico/recibos', { cache: 'no-store' });
    if (res.status === 401) { router.replace('/tecnico'); return; }
    if (!res.ok) { toast.error('No se pudieron cargar los recibos'); return; }
    const d = await res.json();
    setDatos(d);
    // Desde el enlace del WhatsApp (#id) se abre ese recibo.
    const hash = window.location.hash.slice(1);
    setAbierto((prev) => prev ?? (d.recibos.some((r: Recibo) => r.id === hash) ? hash : d.recibos[0]?.id ?? null));
  }, [router]);
  useEffect(() => { cargar(); }, [cargar]);

  const confirmar = async (r: Recibo) => {
    setEnviando(true);
    try {
      const res = await fetch(`/api/tecnico/recibos/${r.id}`, { method: 'POST' });
      if (!res.ok) { toast.error('No se pudo guardar'); return; }
      toast.success('¡Gracias! La oficina ya ve que aprobaste el monto.');
      await cargar();
    } finally {
      setEnviando(false);
    }
  };

  if (!datos) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <main className="mx-auto max-w-lg px-4 pb-24 pt-4 print:max-w-none print:p-0">
      <Link href="/tecnico" className="mb-3 inline-flex items-center text-sm text-muted-foreground print:hidden"><ArrowLeft className="mr-1 h-4 w-4" /> Mis proyectos</Link>
      <h1 className="mb-4 font-display text-xl font-bold print:hidden">Mis recibos</h1>
      {datos.recibos.length === 0 && (
        <p className="rounded-lg border bg-background p-4 text-sm text-muted-foreground">Todavía no tienes recibos. Cuando la oficina cierre un pago, aparece aquí.</p>
      )}
      <ul className="space-y-3">
        {datos.recibos.map((r) => {
          const open = abierto === r.id;
          return (
            <li key={r.id} className={`rounded-xl border bg-background shadow-sm ${open ? '' : 'print:hidden'}`}>
              <button type="button" className="flex w-full items-center gap-3 p-4 text-left print:hidden" onClick={() => setAbierto(open ? null : r.id)}>
                <Receipt className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.periodo?.nombre ?? r.numero}</p>
                  <p className="text-xs text-muted-foreground">{dias(r.dias)} · {r.pagado ? 'Pagado' : 'Por pagar'}{r.confirmado ? ' · Aprobado por ti' : ' · Falta tu aprobación'}</p>
                </div>
                <span className="shrink-0 font-bold tabular-nums">{rd(r.neto)}</span>
              </button>
              {open && (
                <div className="space-y-4 border-t p-4 text-sm print:border-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-base font-bold">Recibo de pago</p>
                      <p className="text-xs text-muted-foreground">{r.empresa?.empresaNombre ?? ''}{r.empresa?.empresaRNC ? ` · RNC ${r.empresa.empresaRNC}` : ''}</p>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      <p className="font-mono">{r.numero}</p>
                      <p>{fecha(r.fechaEmision)}</p>
                    </div>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="font-semibold">{datos.tecnico.nombre}</p>
                    {r.periodo && <p className="text-xs text-muted-foreground">{r.periodo.nombre} · {rango(r.periodo.fechaInicio, r.periodo.fechaFin)}</p>}
                  </div>
                  <ul className="divide-y rounded-lg border">
                    {r.jornadas.map((j) => {
                      const extras = j.bonificacion + j.viaticos + j.transporte + j.alimentacion;
                      return (
                        <li key={j.id} className="flex items-start justify-between gap-3 px-3 py-2">
                          <div className="min-w-0">
                            <p className="font-medium">{rango(j.fecha, j.fechaFin)}</p>
                            <p className="text-xs text-muted-foreground">
                              {[j.proyecto, `${j.diasTrabajados} × ${TIPO[j.tipoJornada] ?? j.tipoJornada}`, `${rd(j.tarifaDia)}/día`, j.factor && j.factor !== 1 ? `×${j.factor}${j.factorMotivo ? ` (${j.factorMotivo})` : ''}` : null,
                                extras > 0 ? `+ ${rd(extras)} extras` : null, j.descuento > 0 ? `- ${rd(j.descuento)}` : null].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <span className="shrink-0 tabular-nums">{rd(j.totalJornada)}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="space-y-1">
                    {(r.reposicion > 0 || r.bono !== 0) && (
                      <>
                        <div className="flex justify-between"><span className="text-muted-foreground">{r.concepto ?? 'Salario'} ({dias(r.dias)})</span><span className="tabular-nums">{rd(r.bruto - r.reposicion - r.bono)}</span></div>
                        {r.bono !== 0 && <div className="flex justify-between"><span className="text-muted-foreground">{r.bonoConcepto ?? 'Ajuste'}</span><span className="tabular-nums">{r.bono > 0 ? '+' : '−'} {rd(Math.abs(r.bono))}</span></div>}
                        {r.reposicion > 0 && <div className="flex justify-between gap-3"><span className="text-muted-foreground">{r.notaReposicion ?? 'Reposición de compras'}</span><span className="shrink-0 tabular-nums">+ {rd(r.reposicion)}</span></div>}
                      </>
                    )}
                    <div className="flex justify-between"><span className="text-muted-foreground">Total{r.reposicion > 0 || r.bono !== 0 ? '' : ` (${dias(r.dias)})`}</span><span className="tabular-nums">{rd(r.bruto)}</span></div>
                    {r.anticipos > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Avances ya recibidos</span><span className="tabular-nums">- {rd(r.anticipos)}</span></div>}
                    {r.descuentos > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Descuentos</span><span className="tabular-nums">- {rd(r.descuentos)}</span></div>}
                    <div className="flex justify-between rounded-lg bg-primary px-3 py-2 text-base font-bold text-primary-foreground">
                      <span>{r.pagado ? 'Pagado' : 'A recibir'}</span><span className="tabular-nums">{rd(r.neto)}</span>
                    </div>
                    {r.pagado && (r.pagadoEn || r.periodo?.fechaPago) && (
                      <p className="text-xs text-muted-foreground">Pagado el {fecha((r.pagadoEn || r.periodo?.fechaPago) as string)}</p>
                    )}
                  </div>
                  {r.confirmado ? (
                    <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-emerald-700">
                      <CheckCircle2 className="h-5 w-5" /> Aprobaste el monto{r.confirmadoEn ? ` el ${fecha(r.confirmadoEn)}` : ''}.
                    </p>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-primary/40 p-3 print:hidden">
                      <input type="checkbox" className="h-7 w-7 shrink-0 accent-emerald-600" disabled={enviando} checked={false} onChange={() => confirmar(r)} />
                      <span className="font-medium">
                        {r.pagado ? `Confirmo que recibí ${rd(r.neto)}` : `Revisé el recibo y apruebo el monto de ${rd(r.neto)}`}
                      </span>
                    </label>
                  )}
                  <Button variant="outline" className="w-full print:hidden" onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" /> Guardar o imprimir
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
