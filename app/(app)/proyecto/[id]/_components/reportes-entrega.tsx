'use client';

// "Reportes de entrega" del proyecto: se sube el reporte final (PDF, mapa de puertos, fotos) y se le
// envía al cliente desde aquí, con su propio texto y sin la cotización. Queda el historial de envíos.
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { FileCheck2, Upload, Send, Eye, Download, Trash2, Loader2 } from 'lucide-react';

interface Archivo { id: string; nombre: string; tipo: string; tamano: number; enviadoEn: string | null; createdAt: string }
interface Envio { id: string; para: string; cc: string | null; asunto: string; adjuntos: string; estado: string; error: string | null; enviadoPor: string; createdAt: string }
interface Datos { proyecto: { nombre: string; cliente: string | null }; paraSugerido: string; archivos: Archivo[]; envios: Envio[] }

const CC_FIJO = 'cedanets@gmail.com';
const fecha = (iso: string) => new Date(iso).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santo_Domingo' });

export default function ReportesEntrega({ projectId }: { projectId: string }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [envio, setEnvio] = useState<{ ids: string[]; para: string; cc: string; asunto: string; mensaje: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const base = `/api/projects/${projectId}/reportes`;

  const cargar = useCallback(async () => {
    const r = await fetch(base);
    if (r.ok) setDatos(await r.json());
  }, [base]);
  useEffect(() => { cargar(); }, [cargar]);
  // El mapa de puertos guarda aquí su PDF: recargar la lista cuando avisa.
  useEffect(() => {
    const f = () => { cargar(); };
    window.addEventListener('reportes-entrega:recargar', f);
    return () => window.removeEventListener('reportes-entrega:recargar', f);
  }, [cargar]);

  const subir = async (files: File[]) => {
    if (!files.length) return;
    const fd = new FormData();
    files.forEach((f) => fd.append('archivos', f));
    setSubiendo(true);
    try {
      const r = await fetch(base, { method: 'POST', body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(d?.error ?? 'No se pudo subir'); return; }
      toast.success('Reporte guardado');
      await cargar();
    } finally {
      setSubiendo(false);
    }
  };

  const borrar = async (a: Archivo) => {
    const r = await fetch(`/api/projects/${projectId}/archivos/${a.id}`, { method: 'DELETE' });
    if (!r.ok) { toast.error('No se pudo quitar'); return; }
    toast.success('Quitado');
    await cargar();
  };

  const abrirEnvio = () => {
    if (!datos) return;
    const nombre = datos.proyecto.nombre;
    setEnvio({
      ids: datos.archivos.map((a) => a.id),
      para: datos.paraSugerido,
      cc: CC_FIJO,
      asunto: `Reporte de entrega - ${nombre}`,
      mensaje: [
        'Saludos,',
        '',
        `Le compartimos el reporte de entrega del proyecto "${nombre}", con el detalle de los trabajos realizados.`,
        '',
        'Quedamos a su disposición para cualquier consulta.',
      ].join('\n'),
    });
  };

  const enviar = async () => {
    if (!envio) return;
    setEnviando(true);
    try {
      const r = await fetch(`${base}/enviar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archivoIds: envio.ids, para: envio.para, cc: envio.cc, asunto: envio.asunto, mensaje: envio.mensaje }),
      });
      const d = await r.json().catch(() => ({}));
      await cargar();
      if (!r.ok) { toast.error(d?.error ?? 'No se pudo enviar'); return; }
      toast.success('Reporte enviado al cliente');
      setEnvio(null);
    } finally {
      setEnviando(false);
    }
  };

  if (!datos) return null;

  return (
    <Card className="mb-6 scroll-mt-20" id="reportes-entrega">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <CardTitle className="font-display flex items-center gap-2"><FileCheck2 className="w-5 h-5 text-primary" /> Reportes de entrega</CardTitle>
          <CardDescription>El reporte final del trabajo. Se envía al cliente desde aquí, sin la cotización.</CardDescription>
        </div>
        <div className="flex shrink-0 gap-2">
          <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg" multiple className="hidden"
            onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; subir(fs); }} />
          <Button variant="outline" size="sm" disabled={subiendo} onClick={() => input.current?.click()}>
            {subiendo ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />} Subir
          </Button>
          {datos.archivos.length > 0 && <Button size="sm" onClick={abrirEnvio}><Send className="w-4 h-4 mr-1" /> Enviar</Button>}
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {datos.archivos.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay reporte. Súbelo con "Subir".</p>}
        {datos.archivos.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
            <div className="min-w-0">
              <a href={`/api/projects/${projectId}/archivos/${a.id}`} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline break-all">{a.nombre}</a>
              <p className="text-xs text-muted-foreground">
                {[a.enviadoEn ? `Enviado ${fecha(a.enviadoEn)}` : 'Sin enviar', `${(a.tamano / 1024 / 1024).toFixed(1)} MB`].join(' · ')}
              </p>
            </div>
            <div className="flex shrink-0">
              <Button variant="ghost" size="sm" asChild><a href={`/api/projects/${projectId}/archivos/${a.id}`} target="_blank" rel="noopener noreferrer" aria-label={`Ver ${a.nombre}`}><Eye className="w-4 h-4" /></a></Button>
              <Button variant="ghost" size="sm" asChild><a href={`/api/projects/${projectId}/archivos/${a.id}?descargar=1`} aria-label={`Descargar ${a.nombre}`}><Download className="w-4 h-4" /></a></Button>
              {!a.enviadoEn && <Button variant="ghost" size="sm" onClick={() => borrar(a)} aria-label={`Quitar ${a.nombre}`}><Trash2 className="w-4 h-4" /></Button>}
            </div>
          </div>
        ))}
        {datos.envios.length > 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Envíos</p>
            {datos.envios.map((e) => (
              <div key={e.id} className={`rounded-lg border p-3 text-sm ${e.estado === 'error' ? 'border-red-200 bg-red-50' : ''}`}>
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{e.estado === 'error' ? 'No se envió' : 'Enviado'} a {e.para}</span>
                  <span className="text-xs text-muted-foreground">{fecha(e.createdAt)}</span>
                </div>
                {e.cc && <p className="text-xs text-muted-foreground">CC: {e.cc}</p>}
                <p className="text-xs text-muted-foreground">{e.asunto} · Adjuntos: {e.adjuntos}</p>
                {e.error && <p className="mt-1 text-xs text-red-700">{e.error}</p>}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={!!envio} onOpenChange={(o) => { if (!o && !enviando) setEnvio(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Enviar reporte de entrega</DialogTitle>
            <DialogDescription>Se envía por correo al cliente, sin la cotización.</DialogDescription>
          </DialogHeader>
          {envio && datos && (
            <div className="space-y-3 text-sm">
              <label className="block space-y-1"><span>Para</span><Input type="email" multiple placeholder="cliente@empresa.com" value={envio.para} onChange={(e) => setEnvio({ ...envio, para: e.target.value })} /></label>
              <label className="block space-y-1"><span>CC</span><Input value={envio.cc} onChange={(e) => setEnvio({ ...envio, cc: e.target.value })} /></label>
              <label className="block space-y-1"><span>Asunto</span><Input value={envio.asunto} onChange={(e) => setEnvio({ ...envio, asunto: e.target.value })} /></label>
              <label className="block space-y-1"><span>Mensaje</span><Textarea rows={7} value={envio.mensaje} onChange={(e) => setEnvio({ ...envio, mensaje: e.target.value })} /></label>
              <div className="space-y-1">
                <span>Adjuntos</span>
                {datos.archivos.map((a) => (
                  <label key={a.id} className="flex items-center gap-2">
                    <input type="checkbox" className="h-4 w-4" checked={envio.ids.includes(a.id)}
                      onChange={(e) => setEnvio({ ...envio, ids: e.target.checked ? [...envio.ids, a.id] : envio.ids.filter((x) => x !== a.id) })} />
                    <span className="break-all">{a.nombre}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={enviando} onClick={() => setEnvio(null)}>Cancelar</Button>
            <Button disabled={enviando || !envio?.ids.length || !envio?.para.trim()} onClick={enviar}>
              {enviando ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Send className="w-4 h-4 mr-1" />} Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
