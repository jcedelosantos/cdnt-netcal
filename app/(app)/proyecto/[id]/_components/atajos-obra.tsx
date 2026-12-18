'use client';

// Atajos en la cabecera del proyecto para bajar directo a Avance de obra, Preparación y Recibos
// sin hacer scroll. Solo muestra los que existen en la página (dependen de Configuración).
// También baja a la sección cuando se llega con #recibos-tecnicos (ej. desde la ficha del técnico).
import { useEffect, useState } from 'react';
import { ClipboardCheck, PackageCheck, Receipt, FileCheck2, Network } from 'lucide-react';

const SECCIONES = [
  { id: 'avance-obra', label: 'Avance de obra', icon: ClipboardCheck },
  { id: 'preparacion-obra', label: 'Preparación', icon: PackageCheck },
  { id: 'recibos-tecnicos', label: 'Recibos', icon: Receipt },
  { id: 'mapa-puertos', label: 'Mapa de puertos', icon: Network },
  { id: 'reportes-entrega', label: 'Reporte de entrega', icon: FileCheck2 },
];

export default function AtajosObra() {
  const [hay, setHay] = useState<string[]>([]);
  useEffect(() => {
    let bajado = false;
    const revisar = () => {
      const ids = SECCIONES.map((s) => s.id).filter((id) => document.getElementById(id));
      setHay((prev) => (prev.join() === ids.join() ? prev : ids));
      const hash = window.location.hash.slice(1);
      if (!bajado && hash && ids.includes(hash)) {
        bajado = true;
        setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' }), 400);
      }
    };
    revisar();
    const obs = new MutationObserver(revisar);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  if (!hay.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {SECCIONES.filter((s) => hay.includes(s.id)).map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => {
            history.replaceState(null, '', `#${s.id}`);
            document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-muted"
        >
          <s.icon className="h-3.5 w-3.5 text-primary" /> {s.label}
        </button>
      ))}
    </div>
  );
}
