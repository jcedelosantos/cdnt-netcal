'use client';

// El técnico marca los días que trabajó (día completo o medio día) en cada proyecto.
// La oficina los valida; el viernes a las 6 p. m. salen en su recibo. Sin montos.
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CalendarCheck, Clock, CheckCircle2, Receipt, X, Loader2 } from 'lucide-react';

interface Dia { id: string; projectId: string; proyecto: string; fecha: string; medio: boolean; estado: 'por_validar' | 'validado' | 'en_recibo'; puedeQuitar: boolean }
interface Datos { hoy: string; viernes: string; proyectos: { id: string; nombre: string }[]; dias: Dia[] }

const fechaLarga = (dia: string) => {
  const t = new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export default function MisDias() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [projectId, setProjectId] = useState('');
  const [fecha, setFecha] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch('/api/tecnico/dias', { cache: 'no-store' });
    if (!r.ok) return;
    const d: Datos = await r.json();
    setDatos(d);
    setFecha((f) => f || d.hoy);
    setProjectId((p) => p || d.proyectos[0]?.id || '');
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  if (!datos || datos.proyectos.length === 0) return null;

  const marcar = async (medio: boolean) => {
    setOcupado(true);
    try {
      const r = await fetch('/api/tecnico/dias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, fecha, medio }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(d?.error ?? 'No se pudo marcar'); return; }
      toast.success(medio ? 'Medio día marcado' : 'Día marcado');
      await cargar();
    } finally {
      setOcupado(false);
    }
  };
  const quitar = async (d: Dia) => {
    const r = await fetch(`/api/tecnico/dias?id=${d.id}`, { method: 'DELETE' });
    const x = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(x?.error ?? 'No se pudo quitar'); return; }
    await cargar();
  };

  const viernes = new Date(`${datos.viernes}T12:00:00Z`).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const esHoy = fecha === datos.hoy;

  return (
    <section className="mb-5 rounded-xl border bg-background p-4 shadow-sm">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><CalendarCheck className="h-5 w-5 text-primary" /> Días trabajados</h2>
      <p className="mb-3 text-xs text-muted-foreground">Márcalos hasta el viernes {viernes} a las 5:00 p. m. La oficina los valida y salen en tu recibo.</p>
      <div className="space-y-2">
        {datos.proyectos.length > 1 && (
          <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Proyecto">
            {datos.proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        )}
        {datos.proyectos.length === 1 && <p className="text-sm font-medium">{datos.proyectos[0].nombre}</p>}
        <Input type="date" value={fecha} max={datos.hoy} onChange={(e) => setFecha(e.target.value)} aria-label="Fecha" className="h-11" />
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-12" disabled={ocupado || !projectId || !fecha} onClick={() => marcar(false)}>
            {ocupado ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}{esHoy ? 'Hoy trabajé' : 'Trabajé ese día'}
          </Button>
          <Button className="h-12" variant="outline" disabled={ocupado || !projectId || !fecha} onClick={() => marcar(true)}>Medio día</Button>
        </div>
      </div>
      {datos.dias.length > 0 && (
        <ul className="mt-4 divide-y rounded-lg border">
          {datos.dias.map((d) => (
            <li key={d.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{fechaLarga(d.fecha)}{d.medio ? ' · medio día' : ''}</p>
                <p className="truncate text-xs text-muted-foreground">{d.proyecto}</p>
              </div>
              {d.estado === 'por_validar' && <span className="flex items-center gap-1 text-xs text-amber-700"><Clock className="h-3 w-3" /> Por validar</span>}
              {d.estado === 'validado' && <span className="flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Validado</span>}
              {d.estado === 'en_recibo' && <span className="flex items-center gap-1 text-xs text-primary"><Receipt className="h-3 w-3" /> En recibo</span>}
              {d.puedeQuitar && <button type="button" onClick={() => quitar(d)} className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Quitar día"><X className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
