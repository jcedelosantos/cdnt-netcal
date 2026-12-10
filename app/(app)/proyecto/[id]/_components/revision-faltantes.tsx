'use client';

// Avisos de "ítem que falta" en la cotización según el diseño estándar. Cada aviso se confirma
// (abre el formulario de material ya lleno) o se descarta. Solo si está activado en Configuración.
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FadeIn } from '@/components/ui/animate';
import { ListChecks, Plus, X, RotateCcw } from 'lucide-react';
import { revisarFaltantes, type Faltante } from '@/lib/revision-faltantes';

interface Props {
  projectId: string;
  puntos: { tipo: string; cantidad: number }[];
  materiales: { nombre: string; descripcion?: string | null; cantidad: number; unidad?: string | null; categoria?: string | null }[];
  descartados: string[];
  onAgregar: (f: Faltante) => void;
  onCambio: () => void;
}

export default function RevisionFaltantes({ projectId, puntos, materiales, descartados, onAgregar, onCambio }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const todos = useMemo(() => revisarFaltantes({ puntos, materiales }), [puntos, materiales]);
  const visibles = todos.filter((f) => !descartados.includes(f.clave));
  const ocultos = todos.length - visibles.length;

  const descartar = async (body: Record<string, unknown>, ok: string) => {
    setOcupado(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/faltantes`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!res.ok) { toast.error('No se pudo guardar'); return; }
      toast.success(ok);
      onCambio();
    } finally {
      setOcupado(false);
    }
  };

  if (!visibles.length && !ocultos) return null;

  return (
    <FadeIn>
      <Card className={`mb-6 ${visibles.length ? 'border-amber-300 bg-amber-50/50 dark:bg-amber-950/10' : ''}`} id="revision-faltantes">
        <CardHeader className="pb-2">
          <CardTitle className="font-display text-base flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-amber-600" />
            {visibles.length ? `Revisa: ${visibles.length === 1 ? 'puede faltar 1 ítem' : `pueden faltar ${visibles.length} ítems`}` : 'Revisión de faltantes'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {visibles.map((f) => (
            <div key={f.clave} className="flex flex-col gap-2 rounded-lg border bg-background p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {f.nombre} <span className="font-normal text-muted-foreground">· {f.cantidad} {f.unidad}</span>
                </p>
                <p className="text-xs text-muted-foreground">{f.motivo}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" onClick={() => onAgregar(f)}><Plus className="w-4 h-4 mr-1" /> Agregar</Button>
                <Button size="sm" variant="outline" disabled={ocupado} onClick={() => descartar({ clave: f.clave }, 'Aviso descartado')}>
                  <X className="w-4 h-4 mr-1" /> No hace falta
                </Button>
              </div>
            </div>
          ))}
          {visibles.length === 0 && <p className="text-sm text-muted-foreground">No falta nada del diseño estándar.</p>}
          {ocultos > 0 && (
            <button type="button" className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground" disabled={ocupado}
              onClick={() => descartar({ todos: 'restaurar' }, 'Avisos restaurados')}>
              <RotateCcw className="w-3 h-3 mr-1" /> Volver a mostrar {ocultos === 1 ? '1 aviso descartado' : `${ocultos} avisos descartados`}
            </button>
          )}
        </CardContent>
      </Card>
    </FadeIn>
  );
}
