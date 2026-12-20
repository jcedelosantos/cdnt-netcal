'use client';

// Entrada de los técnicos (teléfono + PIN) y lista de sus proyectos asignados. Sin precios.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { HardHat, LogOut, MapPin, ChevronRight, Loader2, Receipt } from 'lucide-react';
import MisDias from './_components/mis-dias';

interface Proyecto { id: string; nombre: string; cliente: string | null; ubicacion: string | null; porcentaje: number; tareas: number; pendientes: number; mias: number }

export default function TecnicoInicio() {
  const [estado, setEstado] = useState<'cargando' | 'login' | 'listo'>('cargando');
  const [nombre, setNombre] = useState('');
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [telefono, setTelefono] = useState('');
  const [pin, setPin] = useState('');
  const [entrando, setEntrando] = useState(false);

  const cargar = useCallback(async () => {
    const res = await fetch('/api/tecnico/proyectos', { cache: 'no-store' });
    if (!res.ok) { setEstado('login'); return; }
    const d = await res.json();
    setNombre(d.tecnico?.nombre ?? '');
    setProyectos(d.proyectos ?? []);
    setEstado('listo');
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntrando(true);
    try {
      const res = await fetch('/api/tecnico/sesion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telefono, pin }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error ?? 'No se pudo entrar'); setPin(''); return; }
      await cargar();
    } finally {
      setEntrando(false);
    }
  };

  const salir = async () => {
    await fetch('/api/tecnico/sesion', { method: 'DELETE' });
    setProyectos([]); setPin(''); setEstado('login');
  };

  if (estado === 'cargando') {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  if (estado === 'login') {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-10">
        <div className="mb-8 text-center">
          <HardHat className="mx-auto mb-3 h-10 w-10 text-primary" />
          <h1 className="font-display text-2xl font-bold">Avance de obra</h1>
          <p className="text-sm text-muted-foreground">Entra con tu celular y el PIN que te dio la oficina.</p>
        </div>
        <form onSubmit={entrar} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span>Celular</span>
            <Input inputMode="tel" autoComplete="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="809-555-1234" className="h-12 text-lg" required />
          </label>
          <label className="block space-y-1 text-sm">
            <span>PIN</span>
            <Input type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••" className="h-12 text-lg tracking-widest" required />
          </label>
          <Button type="submit" className="h-12 w-full text-base" disabled={entrando || !telefono || pin.length < 4}>
            {entrando ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-6">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">Hola,</p>
          <h1 className="font-display text-xl font-bold">{nombre}</h1>
        </div>
        <Button variant="ghost" size="sm" onClick={salir}><LogOut className="mr-1 h-4 w-4" /> Salir</Button>
      </header>
      <MisDias />
      <Link href="/tecnico/recibos" className="mb-5 flex items-center gap-3 rounded-xl border bg-background p-4 shadow-sm active:bg-muted">
        <Receipt className="h-5 w-5 text-primary" />
        <span className="flex-1 font-semibold">Mis recibos de pago</span>
        <ChevronRight className="h-5 w-5 text-muted-foreground" />
      </Link>
      <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Mis proyectos</h2>
      {proyectos.length === 0 && (
        <p className="rounded-lg border bg-background p-4 text-sm text-muted-foreground">No tienes proyectos asignados. Avísale a la oficina.</p>
      )}
      <ul className="space-y-3">
        {proyectos.map((p) => (
          <li key={p.id}>
            <Link href={`/tecnico/proyecto/${p.id}`} className="block rounded-xl border bg-background p-4 shadow-sm active:bg-muted">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{p.nombre}</p>
                  {(p.cliente || p.ubicacion) && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" /> {[p.cliente, p.ubicacion].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${p.porcentaje}%` }} />
                </div>
                <span className="text-sm font-semibold tabular-nums">{p.porcentaje}%</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {p.tareas === 0 ? 'La oficina aún no ha cargado el checklist.' : `${p.pendientes} pendiente${p.pendientes === 1 ? '' : 's'}${p.mias ? ` · ${p.mias} a tu cargo` : ''}`}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
