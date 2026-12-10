'use client';

// Panel de avance de obra (oficina), pensado para el celular: % de cada proyecto, por zona y lo de hoy.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { HardHat, RefreshCw, ChevronDown, ChevronRight, Camera, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Registro {
  id: string; autor: string; cantidad: number; estado: string; nota: string | null; conFoto: boolean;
  deTecnico: boolean; createdAt: string; tarea: string; unidad: string | null; tareaTotal: number;
}
interface Proyecto {
  id: string; nombre: string; cliente: string | null; ubicacion: string | null; porcentaje: number;
  tareas: number; completas: number; porRevisar: number; devueltas: number; tecnicos: string[];
  zonas: { nombre: string; porcentaje: number; tareas: number }[]; ultimo: string | null; hoy: Registro[];
}

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Santo_Domingo' });
const hace = (iso: string | null) => {
  if (!iso) return 'Sin registros todavía';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `Último registro hace ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Último registro hace ${h} h`;
  return `Último registro hace ${Math.round(h / 24)} días`;
};

function Barra({ valor, alto = 'h-2' }: { valor: number; alto?: string }) {
  return (
    <div className={`${alto} w-full overflow-hidden rounded-full bg-muted`}>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${valor}%` }} />
    </div>
  );
}

function frase(r: Registro) {
  if (!r.deTecnico && r.estado === 'aprobada') return `aprobó ${r.tarea}`;
  if (!r.deTecnico && r.estado === 'devuelta') return `devolvió ${r.tarea}`;
  if (r.estado === 'completada' && r.tareaTotal <= 1) return `completó ${r.tarea}`;
  if (r.cantidad > 0) return `+${r.cantidad}${r.unidad ? ` ${r.unidad}` : ''} en ${r.tarea}${r.estado === 'completada' ? ' (completada)' : ''}`;
  return `comentó en ${r.tarea}`;
}

export default function PanelAvance() {
  const [datos, setDatos] = useState<{ proyectos: Proyecto[] } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [abierto, setAbierto] = useState<Record<string, boolean>>({});

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch('/api/avance', { cache: 'no-store' });
      if (res.ok) setDatos(await res.json());
    } finally {
      setCargando(false);
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  // Se actualiza solo cada 2 minutos mientras la página está abierta.
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === 'visible') cargar(); }, 120_000);
    return () => clearInterval(id);
  }, [cargar]);

  if (!datos) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-16 lg:pt-8">
      <header className="mb-5 flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-bold"><HardHat className="h-6 w-6 text-primary" /> Avance de obra</h1>
          <p className="text-sm text-muted-foreground">Proyectos con checklist, al día de hoy.</p>
        </div>
        <Button variant="outline" size="icon" onClick={cargar} disabled={cargando} aria-label="Actualizar">
          <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
        </Button>
      </header>

      {datos.proyectos.length === 0 && (
        <p className="rounded-xl border bg-background p-4 text-sm text-muted-foreground">
          Ningún proyecto tiene checklist todavía. Entra a un proyecto y toca "Generar desde la cotización" en Avance de obra.
        </p>
      )}

      <ul className="space-y-4">
        {datos.proyectos.map((p) => {
          const open = abierto[p.id] ?? datos.proyectos.length === 1;
          return (
            <li key={p.id} className="rounded-2xl border bg-background shadow-sm">
              <button type="button" className="w-full p-4 text-left" onClick={() => setAbierto({ ...abierto, [p.id]: !open })} aria-expanded={open}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold leading-tight">{p.nombre}</p>
                    <p className="text-xs text-muted-foreground">{[p.cliente, p.ubicacion].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className="font-display text-3xl font-bold tabular-nums text-primary">{p.porcentaje}%</span>
                </div>
                <div className="mt-3"><Barra valor={p.porcentaje} alto="h-3" /></div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{p.completas} de {p.tareas} tareas</span>
                  <span>Hoy: {p.hoy.length} registro{p.hoy.length === 1 ? '' : 's'}</span>
                  {p.porRevisar > 0 && <span className="text-emerald-700"><CheckCircle2 className="mr-0.5 inline h-3 w-3" />{p.porRevisar} por aprobar</span>}
                  {p.devueltas > 0 && <span className="text-red-600"><AlertTriangle className="mr-0.5 inline h-3 w-3" />{p.devueltas} devuelta{p.devueltas === 1 ? '' : 's'}</span>}
                  <span className="ml-auto">{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</span>
                </div>
              </button>

              {open && (
                <div className="space-y-4 border-t px-4 pb-4 pt-3 text-sm">
                  <p className="text-xs text-muted-foreground">{hace(p.ultimo)}{p.tecnicos.length ? ` · Técnicos: ${p.tecnicos.join(', ')}` : ''}</p>

                  {p.zonas.length > 1 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Por zona</p>
                      {p.zonas.map((z) => (
                        <div key={z.nombre} className="flex items-center gap-3">
                          <span className="w-28 shrink-0 truncate">{z.nombre}</span>
                          <Barra valor={z.porcentaje} />
                          <span className="w-10 shrink-0 text-right tabular-nums">{z.porcentaje}%</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hoy</p>
                    {p.hoy.length === 0 && <p className="text-muted-foreground">Nadie ha registrado avance hoy.</p>}
                    <ul className="space-y-2">
                      {p.hoy.map((r) => (
                        <li key={r.id} className="flex gap-2">
                          <span className="w-16 shrink-0 text-xs tabular-nums text-muted-foreground">{hora(r.createdAt)}</span>
                          <div className="min-w-0">
                            <p><span className="font-medium">{r.autor.split(' ')[0]}</span> {frase(r)} {r.conFoto && <Camera className="inline h-3.5 w-3.5 text-muted-foreground" aria-label="con foto" />}</p>
                            {r.nota && <p className="text-xs text-muted-foreground">{r.nota}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/proyecto/${p.id}#avance-obra`}>Ver checklist, fotos y aprobar</Link>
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
