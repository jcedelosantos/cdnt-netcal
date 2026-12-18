'use client';

// Mapa de puertos en el celular del técnico: rack visual y cada cable (panel, switch, patch cord). Sin precios.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Network } from 'lucide-react';
import MapaPuertos from '@/components/mapa-puertos/mapa-puertos';

export default function TecnicoMapaPuertos({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [nombre, setNombre] = useState('');
  const [apagado, setApagado] = useState(false);
  const vencida = useCallback(() => router.replace('/tecnico'), [router]);

  useEffect(() => {
    fetch(`/api/tecnico/proyectos/${params.id}/puertos`, { cache: 'no-store' }).then(async (r) => {
      if (r.status === 401) { vencida(); return; }
      if (!r.ok) { setApagado(true); return; }
      const d = await r.json();
      setNombre(d?.proyecto?.nombre ?? '');
    });
  }, [params.id, vencida]);

  return (
    <main className="mx-auto max-w-3xl px-3 pb-24 pt-4">
      <Link href={`/tecnico/proyecto/${params.id}`} className="mb-3 inline-flex items-center text-sm text-muted-foreground">
        <ArrowLeft className="mr-1 h-4 w-4" /> Checklist del proyecto
      </Link>
      <header className="mb-4 rounded-xl border bg-background p-4 shadow-sm">
        <h1 className="font-display flex items-center gap-2 text-lg font-bold"><Network className="h-5 w-5 text-primary" /> Mapa de puertos</h1>
        {nombre && <p className="text-xs text-muted-foreground">{nombre}</p>}
        <p className="mt-1 text-xs text-muted-foreground">Toca un puerto o un cable para anotar dónde quedó: panel, puerto del switch, color del patch cord y si quedó patcheado. Si cambias algo del plan, sale en el reporte de entrega.</p>
      </header>
      {apagado ? (
        <p className="rounded-lg border bg-background p-4 text-sm text-muted-foreground">El mapa de puertos no está disponible para este proyecto.</p>
      ) : (
        <MapaPuertos api={`/api/tecnico/proyectos/${params.id}/puertos`} modo="tecnico" onSesionVencida={vencida} />
      )}
    </main>
  );
}
