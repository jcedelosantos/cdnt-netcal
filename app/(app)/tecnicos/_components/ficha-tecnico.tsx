'use client';

// Ficha de un técnico: los proyectos donde ha trabajado y sus recibos de pago (aprobado / pagado),
// con enlace directo a la sección "Recibos de técnicos" de cada proyecto.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Loader2, FolderOpen, Receipt, CheckCircle2, Clock, Banknote, ChevronRight } from 'lucide-react';

interface Resumen {
  tecnico: { id: string; nombre: string; telefono: string | null };
  proyectos: { id: string; nombre: string; cliente: string | null; asignado: boolean; dias: number; ultimaFecha: string | null }[];
  recibos: {
    id: string; numero: string; periodo: string | null; fechaEmision: string; neto: number; aprobado: boolean; aprobadoEn: string | null;
    pagado: boolean; pagadoEn: string | null; projectId: string | null; proyecto: string | null;
  }[];
}

const rd = (n: number) => `RD$ ${Math.round(n).toLocaleString('es-DO')}`;
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Santo_Domingo' });

export default function FichaTecnico({ tecnicoId, nombre, onClose }: { tecnicoId: string; nombre: string; onClose: () => void }) {
  const [datos, setDatos] = useState<Resumen | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch(`/api/tecnicos/${tecnicoId}/resumen`).then(async (r) => (r.ok ? setDatos(await r.json()) : setError(true))).catch(() => setError(true));
  }, [tecnicoId]);

  const porPagar = datos?.recibos.filter((r) => !r.pagado).reduce((s, r) => s + r.neto, 0) ?? 0;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{nombre}</DialogTitle>
          <DialogDescription>Proyectos donde ha trabajado y sus recibos de pago.</DialogDescription>
        </DialogHeader>
        {!datos && !error && <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>}
        {error && <p className="text-sm text-destructive">No se pudo cargar.</p>}
        {datos && (
          <div className="space-y-5 text-sm">
            <section>
              <h3 className="mb-2 flex items-center gap-2 font-semibold"><FolderOpen className="h-4 w-4 text-primary" /> Proyectos ({datos.proyectos.length})</h3>
              {datos.proyectos.length === 0 && <p className="text-muted-foreground">Todavía no tiene proyectos.</p>}
              <ul className="divide-y rounded-lg border">
                {datos.proyectos.map((p) => (
                  <li key={p.id}>
                    <Link href={`/proyecto/${p.id}`} className="flex items-center gap-2 px-3 py-2 hover:bg-muted/50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{p.nombre}</p>
                        <p className="text-xs text-muted-foreground">
                          {[p.cliente, p.dias ? `${p.dias.toLocaleString('es-DO')} ${p.dias === 1 ? 'día' : 'días'}` : null, p.ultimaFecha ? `último ${fecha(p.ultimaFecha)}` : null, p.asignado ? 'asignado ahora' : null].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-2 flex items-center gap-2 font-semibold"><Receipt className="h-4 w-4 text-primary" /> Recibos ({datos.recibos.length}){porPagar > 0 ? <span className="ml-auto text-xs font-normal text-amber-700">Por pagar {rd(porPagar)}</span> : null}</h3>
              {datos.recibos.length === 0 && <p className="text-muted-foreground">Todavía no tiene recibos.</p>}
              <ul className="divide-y rounded-lg border">
                {datos.recibos.map((r) => {
                  const fila = (
                    <div className="flex items-center gap-2 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{r.proyecto ?? r.periodo ?? r.numero}</p>
                        <p className="text-xs text-muted-foreground">{r.numero}{r.periodo && r.proyecto ? ` · ${r.periodo}` : ''}</p>
                        <p className="flex flex-wrap gap-x-3 text-xs">
                          {r.aprobado
                            ? <span className="flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Aprobó</span>
                            : <span className="flex items-center gap-1 text-amber-700"><Clock className="h-3 w-3" /> Falta su aprobación</span>}
                          {r.pagado
                            ? <span className="flex items-center gap-1 text-emerald-700"><Banknote className="h-3 w-3" /> Pagado{r.pagadoEn ? ` el ${fecha(r.pagadoEn)}` : ''}</span>
                            : <span className="text-muted-foreground">Por pagar</span>}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums">{rd(r.neto)}</span>
                      {r.projectId && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    </div>
                  );
                  return <li key={r.id}>{r.projectId ? <Link href={`/proyecto/${r.projectId}#recibos-tecnicos`} className="block hover:bg-muted/50">{fila}</Link> : fila}</li>;
                })}
              </ul>
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
