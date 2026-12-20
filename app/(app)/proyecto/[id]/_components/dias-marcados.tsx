'use client';

// Días que marcaron los técnicos en este proyecto y que faltan por recibo. La oficina los valida;
// el viernes a las 6 p. m. se generan solos los recibos con los días validados.
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CalendarCheck, CheckCircle2, Clock, Trash2, Undo2, Receipt } from 'lucide-react';

interface Dia { id: string; tecnicoId: string; nombre: string; fecha: string; medio: boolean; validado: boolean }
interface Datos { viernes: string; dias: Dia[]; tarifas: Record<string, { tarifa: number; factor: number }> }

const rd = (n: number) => `RD$ ${Math.round(n).toLocaleString('es-DO')}`;
const corta = (dia: string) => new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-DO', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function DiasMarcados({ projectId, onGenerado }: { projectId: string; onGenerado: () => void }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const base = `/api/projects/${projectId}/dias`;
  const cargar = useCallback(async () => {
    const r = await fetch(base);
    if (r.ok) setDatos(await r.json());
  }, [base]);
  useEffect(() => { cargar(); }, [cargar]);

  if (!datos || datos.dias.length === 0) return null;

  const accion = async (ids: string[], a: 'validar' | 'desvalidar' | 'borrar') => {
    setOcupado(true);
    try {
      const r = await fetch(base, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, accion: a }) });
      if (!r.ok) { toast.error('No se pudo guardar'); return; }
      await cargar();
    } finally {
      setOcupado(false);
    }
  };
  const generar = async () => {
    setOcupado(true);
    try {
      const r = await fetch(base, { method: 'POST' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(d?.error ?? 'No se pudo generar'); return; }
      toast.success(`${d.recibos} recibo${d.recibos === 1 ? '' : 's'} creado${d.recibos === 1 ? '' : 's'}`);
      await cargar();
      onGenerado();
    } finally {
      setOcupado(false);
    }
  };

  const porTecnico = new Map<string, Dia[]>();
  datos.dias.forEach((d) => porTecnico.set(d.tecnicoId, [...(porTecnico.get(d.tecnicoId) ?? []), d]));
  const sinValidar = datos.dias.filter((d) => !d.validado);
  const validados = datos.dias.filter((d) => d.validado);
  const viernes = new Date(`${datos.viernes}T12:00:00Z`).toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });

  return (
    <section className="rounded-lg border border-primary/30 bg-primary/5">
      <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 font-semibold"><CalendarCheck className="h-4 w-4 text-primary" /> Días marcados por los técnicos</p>
          <p className="text-xs text-muted-foreground">Valídalos. El {viernes} a las 6:00 p. m. se crean los recibos con los días validados.</p>
        </div>
        <div className="flex gap-2">
          {sinValidar.length > 0 && <Button size="sm" disabled={ocupado} onClick={() => accion(sinValidar.map((d) => d.id), 'validar')}><CheckCircle2 className="mr-1 h-4 w-4" /> Validar todos</Button>}
          {validados.length > 0 && <Button size="sm" variant="outline" disabled={ocupado} onClick={generar}><Receipt className="mr-1 h-4 w-4" /> Generar recibo ya</Button>}
        </div>
      </div>
      <ul className="divide-y">
        {Array.from(porTecnico.entries()).map(([tid, ds]) => {
          const t = datos.tarifas[tid];
          const dias = ds.reduce((s, d) => s + (d.medio ? 0.5 : 1), 0);
          const diasVal = ds.filter((d) => d.validado).reduce((s, d) => s + (d.medio ? 0.5 : 1), 0);
          return (
            <li key={tid} className="px-3 py-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium">{ds[0].nombre}</p>
                <p className="text-xs text-muted-foreground">
                  {dias.toLocaleString('es-DO')} {dias === 1 ? 'día' : 'días'} · validados {diasVal.toLocaleString('es-DO')}
                  {t?.tarifa ? ` · ${rd(t.tarifa)}/día${t.factor !== 1 ? ` × ${t.factor}` : ''} = ${rd(diasVal * t.tarifa * (t.factor || 1))}` : ' · sin tarifa (ponla en su ficha)'}
                </p>
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {ds.map((d) => (
                  <span key={d.id} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${d.validado ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-amber-300 bg-amber-50 text-amber-800'}`}>
                    {d.validado ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    {corta(d.fecha)}{d.medio ? ' (½)' : ''}
                    {d.validado
                      ? <button type="button" disabled={ocupado} onClick={() => accion([d.id], 'desvalidar')} aria-label="Quitar validación" className="ml-0.5"><Undo2 className="h-3 w-3" /></button>
                      : <>
                          <button type="button" disabled={ocupado} onClick={() => accion([d.id], 'validar')} aria-label="Validar día" className="ml-0.5 font-semibold">✓</button>
                          <button type="button" disabled={ocupado} onClick={() => accion([d.id], 'borrar')} aria-label="Borrar día"><Trash2 className="h-3 w-3" /></button>
                        </>}
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
