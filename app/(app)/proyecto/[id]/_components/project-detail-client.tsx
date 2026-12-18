'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { FadeIn, SlideIn } from '@/components/ui/animate';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Network, Cable, Server, Shield, Tag, Wrench, Zap,
  AlertTriangle, CheckCircle, Info, XCircle, ArrowLeft,
  Download, Copy, Trash2, Edit, Camera, DollarSign,
  ToggleLeft, ToggleRight, FileText, FileSpreadsheet, FileDown, FileType2, Save, Clock, Mail,
  Plus, PackagePlus, Receipt, Hash, Wallet, CreditCard,
  ChevronDown, ChevronRight, Eye, ExternalLink,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { exportarPDF, exportarExcel, exportarWord, pdfCotizacionBlob, type ExportData } from '@/lib/exporters';
import { lineasCotizacion } from '@/lib/cotizacion-lineas';
import AvanceObra from './avance-obra';
import RevisionFaltantes from './revision-faltantes';
import AtajosObra from './atajos-obra';
import ReportesEntrega from './reportes-entrega';
import SeccionMapaPuertos from './mapa-puertos';

const CATEGORIA_ICONS: Record<string, any> = {
  'Cableado Estructurado': Cable,
  'Gabinete/Rack': Server,
  'Canalización': Wrench,
  'CCTV': Camera,
  'Electricidad/Protección': Zap,
  'Identificación': Tag,
  'Consumibles': Shield,
};

const CATEGORIA_COLORS: Record<string, string> = {
  'Cableado Estructurado': 'bg-blue-100 text-blue-600',
  'Gabinete/Rack': 'bg-purple-100 text-purple-600',
  'Canalización': 'bg-orange-100 text-orange-600',
  'CCTV': 'bg-red-100 text-red-600',
  'Electricidad/Protección': 'bg-yellow-100 text-yellow-600',
  'Identificación': 'bg-teal-100 text-teal-600',
  'Consumibles': 'bg-gray-100 text-gray-600',
};

const ALERTA_ICONS: Record<string, any> = {
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle,
};

const ALERTA_COLORS: Record<string, string> = {
  error: 'bg-red-50 text-red-700 border-red-200',
  warning: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  success: 'bg-green-50 text-green-700 border-green-200',
};

interface Props {
  projectId: string;
}

const fmtFecha = (iso?: string | null) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-DO', { day: '2-digit', month: 'long', year: 'numeric' });
};

export default function ProjectDetailClient({ projectId }: Props) {
  const router = useRouter();
  const [project, setProject] = useState<any>(null);
  const [resultado, setResultado] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showPrices, setShowPrices] = useState(false);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [empresa, setEmpresa] = useState<any>(null);
  const [moneda, setMoneda] = useState<string>('DOP');
  const [tasaDolar, setTasaDolar] = useState<number>(60);
  const [cotizacion, setCotizacion] = useState({
    itbis: 18, margenGanancia: 0, costoManoObra: 0,
    costoTransporte: 0, costoConfiguracion: 0, costoCertificacion: 0,
    marca: '', descuentoPct: 0, descuentoConcepto: '',
  });
  // Enviar por correo (cotización + propuesta adjuntas) e historial de envíos
  const [envioAbierto, setEnvioAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [envio, setEnvio] = useState({ para: '', cc: '', asunto: '', mensaje: '', adjuntarCotizacion: true });
  const [archivosExtra, setArchivosExtra] = useState<File[]>([]);
  const [subidaAbierta, setSubidaAbierta] = useState(false);
  const [subida, setSubida] = useState<{ archivos: File[]; nota: string; enviadoEn: string }>({ archivos: [], nota: '', enviadoEn: '' });
  const [subiendo, setSubiendo] = useState(false);
  const [marcas, setMarcas] = useState<string[]>([]);
  // Producto de referencia usado al aplicar la marca, por id de material (solo informativo)
  const [modelos, setModelos] = useState<Record<string, string>>({});
  const [aplicandoMarca, setAplicandoMarca] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [newMaterial, setNewMaterial] = useState({ categoria: 'Adicionales', nombre: '', descripcion: '', cantidad: 1, unidad: 'und', precioUnit: 0 });
  const [savingMaterial, setSavingMaterial] = useState(false);
  const [precioSugerido, setPrecioSugerido] = useState<{ precio: number; suplidor: string | null; fecha: string } | null>(null);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [facturando, setFacturando] = useState(false);
  // Vista previa de la factura (PDF de INTEG sin NCF): la emisión solo se confirma desde ahí.
  const [vistaPrevia, setVistaPrevia] = useState<{ url: string; totalCents: number; especial: boolean; correo: string } | null>(null);
  const [enviandoFactura, setEnviandoFactura] = useState(false);
  // Ver la cotización o una propuesta guardada en pantalla, sin descargarla.
  const [verDoc, setVerDoc] = useState<{ url: string; titulo: string; nombre: string; descargar: string; local: boolean } | null>(null);
  const [armandoVista, setArmandoVista] = useState(false);
  // Proyecto exonerado de ITBIS: INTEG lo factura como E44 (régimen especial). Solo con ITBIS 0%.
  const [exonerado, setExonerado] = useState(false);
  const [editandoNcf, setEditandoNcf] = useState(false);
  const [ncfTipo, setNcfTipo] = useState('B01');
  const [ncfNumero, setNcfNumero] = useState('');
  const [savingNcf, setSavingNcf] = useState(false);
  const [newPago, setNewPago] = useState({ concepto: '', monto: 0, fecha: new Date().toISOString().slice(0, 10), metodoPago: 'Transferencia', referencia: '' });
  const [savingPago, setSavingPago] = useState(false);
  const [showPagos, setShowPagos] = useState(false);
  const [pagoTipo, setPagoTipo] = useState<'anticipo' | 'total' | null>(null);

  const fetchProject = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error ?? 'Error al cargar proyecto');
        return;
      }
      setProject(data?.project);
      setResultado(data?.resultado);
      // Cargar parámetros de cotización guardados
      const p = data?.project ?? {};
      setMoneda(p?.moneda ?? 'DOP');
      setCotizacion({
        itbis: p?.itbis ?? 18,
        margenGanancia: p?.margenGanancia ?? 0,
        costoManoObra: p?.costoManoObra ?? 0,
        costoTransporte: p?.costoTransporte ?? 0,
        costoConfiguracion: p?.costoConfiguracion ?? 0,
        costoCertificacion: p?.costoCertificacion ?? 0,
        marca: p?.marca ?? '',
        descuentoPct: p?.descuentoPct ?? 0,
        descuentoConcepto: p?.descuentoConcepto ?? '',
      });
      // Init prices and quantities from stored materials
      const storedPrices: Record<string, number> = {};
      const storedQtys: Record<string, number> = {};
      for (const m of (data?.project?.materiales ?? [])) {
        if (m?.id) {
          storedQtys[m.id] = m.cantidad ?? 0;
          if ((m?.precioUnit ?? 0) > 0) storedPrices[m.id] = m.precioUnit;
        }
      }
      setQuantities(storedQtys);
      if (Object.keys(storedPrices).length > 0 || p?.incluyeCotizacion) {
        setPrices(storedPrices);
        setShowPrices(true);
      }
    } catch {
      toast.error('Error al cargar proyecto');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchProject();
    // Cargar configuración de empresa para el membrete de los reportes
    fetch('/api/configuracion')
      .then((r) => r.json())
      .then((d) => setEmpresa(d?.config ?? null))
      .catch(() => {});
  }, [fetchProject]);

  const handleAddMaterial = async () => {
    if (!newMaterial.nombre.trim()) { toast.error('El nombre es requerido'); return; }
    setSavingMaterial(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/materiales`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMaterial),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data?.error ?? 'Error al agregar material'); return; }
      toast.success('Material agregado');
      setShowAddMaterial(false);
      setNewMaterial({ categoria: 'Adicionales', nombre: '', descripcion: '', cantidad: 1, unidad: 'und', precioUnit: 0 });
      setPrecioSugerido(null);
      fetchProject();
    } catch {
      toast.error('Error al agregar material');
    } finally {
      setSavingMaterial(false);
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!confirm('¿Eliminar este material?')) return;
    try {
      const res = await fetch(`/api/projects/${projectId}/materiales/${materialId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Material eliminado');
      setQuantities((prev) => { const n = { ...prev }; delete n[materialId]; return n; });
      setPrices((prev) => { const n = { ...prev }; delete n[materialId]; return n; });
      fetchProject();
    } catch {
      toast.error('Error al eliminar material');
    }
  };

  const handleToggleAprobado = async () => {
    const nuevo = !project?.aprobado;
    setProject((prev: any) => ({ ...(prev ?? {}), aprobado: nuevo }));
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aprobado: nuevo }),
      });
      if (!res.ok) throw new Error();
      const d = await res.json().catch(() => ({}));
      setProject((prev: any) => ({ ...(prev ?? {}), aprobado: nuevo, aprobadoEn: d?.aprobadoEn ?? null }));
      toast.success(nuevo ? 'Proyecto aprobado' : 'Aprobación retirada');
    } catch {
      setProject((prev: any) => ({ ...(prev ?? {}), aprobado: !nuevo }));
      toast.error('Error al actualizar estado');
    }
  };

  const handleFacturar = async () => {
    // Facturado desde INTEG: el NCF ya es de la secuencia real y no se anula desde acá; el botón
    // abre la factura tal como salió.
    if (project?.numeroFactura && project?.integFacturaId) {
      window.open(`/api/projects/${projectId}/factura-pdf`, '_blank', 'noopener');
      return;
    }
    if (project?.numeroFactura) {
      if (!confirm('Este proyecto ya tiene factura. ¿Deseas anular la factura?')) return;
      setFacturando(true);
      try {
        const res = await fetch(`/api/projects/${projectId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ facturar: false }),
        });
        if (!res.ok) throw new Error();
        toast.success('Factura anulada');
        fetchProject();
      } catch {
        toast.error('Error al anular factura');
      } finally {
        setFacturando(false);
      }
      return;
    }
    // Antes de emitir se ve la factura exacta que va a salir (vista previa de INTEG, sin NCF): un NCF
    // no se puede reusar, así que se confirma mirando el PDF y no un total en un aviso.
    const totales = calcularTotalesCotizacion();
    const totalCents = Math.round(totales.total * 100);
    const especial = exonerado && project?.itbis === 0;
    setFacturando(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/factura-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ regimenEspecial: especial, totalEsperadoCents: totalCents }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d?.error ?? 'No se pudo armar la vista previa');
        return;
      }
      const correo = res.headers.get('X-Cliente-Correo') ?? '';
      setVistaPrevia({ url: URL.createObjectURL(await res.blob()), totalCents, especial, correo });
    } catch {
      toast.error('No se pudo armar la vista previa');
    } finally {
      setFacturando(false);
    }
  };

  const cerrarVistaPrevia = () => {
    if (vistaPrevia) URL.revokeObjectURL(vistaPrevia.url);
    setVistaPrevia(null);
  };

  const confirmarFactura = async () => {
    if (!vistaPrevia) return;
    setFacturando(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facturar: true, enviar: true, regimenEspecial: vistaPrevia.especial, totalEsperadoCents: vistaPrevia.totalCents }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(d?.error ?? 'Error al facturar');
        return;
      }
      cerrarVistaPrevia();
      toast.success(`Factura ${d?.numeroFactura ?? ''} emitida en INTEG`);
      if (d?.envioError) toast.warning(`No se envió al cliente: ${d.envioError}. Usa "Enviar factura" cuando tenga correo.`, { duration: 10000 });
      fetchProject();
    } catch {
      toast.error('Error al facturar');
    } finally {
      setFacturando(false);
    }
  };

  // Envía (o reenvía) la factura ya emitida al correo de la ficha del cliente.
  const enviarFactura = async () => {
    setEnviandoFactura(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/factura-enviar`, { method: 'POST' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(d?.error ?? 'No se pudo enviar la factura');
        return;
      }
      toast.success(`Factura enviada a ${d?.enviadoA ?? 'el cliente'}`);
      fetchProject();
    } catch {
      toast.error('No se pudo enviar la factura');
    } finally {
      setEnviandoFactura(false);
    }
  };

  const handleSaveNcf = async () => {
    const digits = ncfNumero.replace(/\D/g, '').padStart(8, '0').slice(0, 8);
    const ncf = `${ncfTipo}-${digits}`;
    setSavingNcf(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numeroFactura: ncf }),
      });
      if (!res.ok) throw new Error();
      toast.success(`NCF actualizado: ${ncf}`);
      setProject((prev: any) => ({ ...(prev ?? {}), numeroFactura: ncf }));
      setEditandoNcf(false);
    } catch {
      toast.error('Error al actualizar NCF');
    } finally {
      setSavingNcf(false);
    }
  };

  const handleAddPago = async () => {
    if (!newPago.monto || newPago.monto <= 0) { toast.error('El monto debe ser mayor a cero'); return; }
    setSavingPago(true);
    try {
      // El monto se ingresa en la moneda visible; se guarda siempre en RD$
      const montoDOP = moneda === 'USD' ? newPago.monto * (tasaDolar > 0 ? tasaDolar : 1) : newPago.monto;
      const res = await fetch(`/api/projects/${projectId}/pagos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newPago, monto: montoDOP }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error ?? 'Error al registrar pago'); return; }
      toast.success('Pago registrado');
      setNewPago({ concepto: '', monto: 0, fecha: new Date().toISOString().slice(0, 10), metodoPago: 'Transferencia', referencia: '' });
      fetchProject();
    } catch {
      toast.error('Error al registrar pago');
    } finally {
      setSavingPago(false);
    }
  };

  const handleDeletePago = async (pagoId: string) => {
    if (!confirm('¿Eliminar este pago?')) return;
    try {
      const res = await fetch(`/api/projects/${projectId}/pagos/${pagoId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Pago eliminado');
      fetchProject();
    } catch {
      toast.error('Error al eliminar pago');
    }
  };

  const handleDuplicate = async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/duplicate`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        toast.success('Proyecto duplicado');
        router.push(`/proyecto/${data?.id}`);
      }
    } catch {
      toast.error('Error al duplicar');
    }
  };

  const handleDelete = async () => {
    if (!confirm('¿Está seguro que desea eliminar este proyecto?')) return;
    try {
      const res = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success('Proyecto eliminado');
        router.replace('/proyectos');
      }
    } catch {
      toast.error('Error al eliminar');
    }
  };

  const handleExportCSV = () => {
    const materiales = resultado?.materiales ?? [];
    const header = 'Categoría,Material,Cantidad,Unidad,Precio Unitario,Subtotal\n';
    const rows = materiales.map((m: any) => {
      const price = prices[findMaterialId(m)] ?? m?.precioUnit ?? 0;
      return `"${m?.categoria ?? ''}","${m?.nombre ?? ''}",${m?.cantidad ?? 0},"${m?.unidad ?? ''}",${price},${(m?.cantidad ?? 0) * price}`;
    }).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project?.nombre ?? 'proyecto'}_materiales.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildExportData = (): ExportData => {
    const resumen = resultado?.resumen ?? {};
    // Agrupar desde project.materiales (respeta eliminaciones y cambios de cantidad)
    // Con precios: las mismas líneas que la factura (precio de venta con margen, ver
    // lib/cotizacion-lineas.ts). Sin precios: la lista de materiales tal cual.
    const actuales = materialesActuales();
    const { lineas } = lineasCotizacion(actuales, cotizacion);
    const orden: string[] = [];
    const grupos: Record<string, any[]> = {};
    lineas.forEach((l, i) => {
      if (l.esServicios && !showPrices) return;
      const m = (project?.materiales ?? [])[i];
      const cat = l.esServicios ? 'Servicios' : (m?.categoria ?? (m?.esPersonalizado ? 'Adicionales' : 'Otros'));
      if (!grupos[cat]) { grupos[cat] = []; orden.push(cat); }
      grupos[cat].push({
        nombre: l.nombre,
        descripcion: l.descripcion,
        cantidad: l.cantidad,
        unidad: l.unidad,
        precioUnit: l.precioUnitCents / 100,
        subtotal: l.importeCents / 100,
      });
    });
    const t = showPrices ? calcularTotalesCotizacion() : null;
    return {
      moneda,
      validezCotizacion: empresa?.validezCotizacion ?? 30,
      empresa: empresa
        ? {
            nombre: empresa?.empresaNombre ?? undefined,
            rnc: empresa?.empresaRNC ?? undefined,
            telefono: empresa?.empresaTelefono ?? undefined,
            direccion: empresa?.empresaDireccion ?? undefined,
            email: empresa?.empresaEmail ?? undefined,
            logo: empresa?.empresaLogo ?? undefined,
            banco: empresa?.empresaBanco ?? undefined,
            cuenta: empresa?.empresaCuenta ?? undefined,
            tipoCuenta: empresa?.empresaTipoCuenta ?? undefined,
            nombreCuenta: empresa?.empresaNombreCuenta ?? undefined,
          }
        : undefined,
      project: {
        nombre: project?.nombre ?? 'Proyecto',
        cliente: project?.cliente ?? undefined,
        clienteRNC: project?.clienteRNC ?? undefined,
        ubicacion: project?.ubicacion ?? undefined,
        // Líneas libres: no es un cableado, no lleva "Categoría cable".
        categoriaCable: project?.soloLineas ? undefined : (project?.categoriaCable ?? 'Cat6'),
        marca: cotizacion?.marca || undefined,
        fecha: project?.fecha ?? undefined,
        facturadoEn: project?.facturadoEn ?? undefined,
        aprobado: !!project?.aprobado,
        numeroCotizacion: project?.numeroCotizacion ?? undefined,
        numeroFactura: project?.numeroFactura ?? undefined,
      },
      resumen: {
        totalPuntos: resumen?.totalPuntos ?? 0,
        totalCajas: resumen?.totalCajas ?? 0,
        totalCableMetros: resumen?.totalCableMetros ?? 0,
        puntosPoE: resumen?.puntosPoE ?? 0,
      },
      categorias: orden.map((nombre) => ({ nombre, items: grupos[nombre] })),
      showPrices,
      totales: t
        ? {
            subtotalMateriales: t.subtotalMateriales,
            margen: t.margen,
            margenPct: cotizacion?.margenGanancia ?? 0,
            costoManoObra: cotizacion?.costoManoObra ?? 0,
            costoTransporte: cotizacion?.costoTransporte ?? 0,
            costoConfiguracion: cotizacion?.costoConfiguracion ?? 0,
            costoCertificacion: cotizacion?.costoCertificacion ?? 0,
            subtotalGeneral: t.subtotalGeneral,
            descuentoPct: t.descuentoPct,
            descuentoValor: t.descuentoValor,
            descuentoConcepto: cotizacion?.descuentoConcepto?.trim() || undefined,
            itbisPct: cotizacion?.itbis ?? 18,
            itbisValor: t.itbisValor,
            total: t.total,
          }
        : null,
      pagos: (project?.pagos ?? []).map((p: any) => ({
        fecha: p?.fecha ?? undefined,
        concepto: p?.concepto ?? 'Pago',
        monto: p?.monto ?? 0,
      })),
      // Firma y sello de la empresa en toda cotización con precios
      firma: showPrices,
    };
  };

  useEffect(() => {
    fetch('/api/precios-referencia/marcas')
      .then((r) => r.json())
      .then((d) => setMarcas(d.marcas ?? []))
      .catch(() => {});
  }, []);

  // Llena el precio de los equipos con la marca elegida (se guardan con "Guardar precios")
  const handleAplicarMarca = async () => {
    if (!cotizacion.marca) { toast.error('Elige una marca'); return; }
    setAplicandoMarca(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/precios-marca`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ marca: cotizacion.marca }),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data?.error ?? 'Error al aplicar la marca'); return; }
      const lista: { id: string; precio: number; referencia: string }[] = data.precios ?? [];
      if (lista.length === 0) {
        toast.info(`No hay equipos de ${cotizacion.marca} para los materiales de este proyecto`);
        return;
      }
      setPrices((prev) => ({ ...prev, ...Object.fromEntries(lista.map((x) => [x.id, x.precio])) }));
      setModelos((prev) => ({ ...prev, ...Object.fromEntries(lista.map((x) => [x.id, x.referencia])) }));
      toast.success(`${lista.length} ${lista.length === 1 ? 'precio aplicado' : 'precios aplicados'} de ${cotizacion.marca}. Revisa y guarda.`);
    } catch {
      toast.error('Error al aplicar la marca');
    } finally {
      setAplicandoMarca(false);
    }
  };

  const handleSavePrices = async () => {
    setSaving(true);
    try {
      // Construir lista de materiales con id + cantidad y precio actuales
      const materialesPayload = (project?.materiales ?? [])
        .filter((m: any) => m?.id)
        .map((m: any) => ({
          id: m.id,
          cantidad: quantities[m.id] ?? m.cantidad ?? 0,
          precioUnit: prices[m.id] ?? m.precioUnit ?? 0,
        }));
      const res = await fetch(`/api/projects/${projectId}/materiales`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          materiales: materialesPayload,
          cotizacion: { ...cotizacion, moneda, incluyeCotizacion: true },
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d?.error ?? 'Error al guardar precios');
        return;
      }
      setProject((p: any) => ({ ...(p ?? {}), marca: cotizacion.marca || null }));
      toast.success('Precios y cotización guardados');
    } catch {
      toast.error('Error al guardar precios');
    } finally {
      setSaving(false);
    }
  };

  // Abre el formulario de envío con el correo del cliente y un mensaje listo para editar.
  const handleEnviarCorreo = () => {
    const t = showPrices ? calcularTotalesCotizacion() : null;
    const sim = moneda === 'USD' ? 'US$' : 'RD$';
    const num = project?.numeroCotizacion ? ` ${project.numeroCotizacion}` : '';
    const lineas: string[] = [];
    lineas.push(`Saludos${project?.cliente ? `, ${project.cliente}` : ''}:`);
    lineas.push('');
    lineas.push(`Le compartimos la ${showPrices ? 'cotización' : 'lista de materiales'}${num} del proyecto "${project?.nombre ?? ''}".${archivosExtra.length ? ' También va adjunta la propuesta.' : ''}`);
    if (t) {
      lineas.push('');
      lineas.push(`Total: ${sim} ${t.total.toLocaleString('es-DO', { minimumFractionDigits: 2 })} (ITBIS incluido).`);
    }
    lineas.push('');
    lineas.push('Quedamos atentos a cualquier pregunta.');
    setEnvio((e) => ({
      ...e,
      para: e.para || project?.inventoryClient?.email || '',
      cc: e.cc || 'cedanets@gmail.com',
      asunto: e.asunto || `${showPrices ? 'Cotización' : 'Materiales'}${num} - ${project?.nombre ?? 'Proyecto'}`,
      mensaje: e.mensaje || lineas.join('\n'),
    }));
    setEnvioAbierto(true);
  };

  const subirPropuestas = async () => {
    if (subida.archivos.length === 0) { toast.error('Elige al menos un archivo'); return; }
    setSubiendo(true);
    try {
      const fd = new FormData();
      for (const f of subida.archivos) fd.append('archivos', f);
      fd.append('nota', subida.nota);
      fd.append('enviadoEn', subida.enviadoEn);
      const res = await fetch(`/api/projects/${projectId}/archivos`, { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(data?.error ?? 'No se pudo subir'); return; }
      setProject((p: any) => ({ ...(p ?? {}), archivos: [...(data.archivos ?? []), ...((p?.archivos) ?? [])] }));
      toast.success(subida.archivos.length === 1 ? 'Propuesta guardada' : `${subida.archivos.length} archivos guardados`);
      setSubidaAbierta(false);
      setSubida({ archivos: [], nota: '', enviadoEn: '' });
    } catch {
      toast.error('No se pudo subir');
    } finally {
      setSubiendo(false);
    }
  };

  const borrarArchivo = async (a: any) => {
    if (!confirm(`¿Quitar "${a.nombre}" del proyecto?`)) return;
    const res = await fetch(`/api/projects/${projectId}/archivos/${a.id}`, { method: 'DELETE' });
    if (!res.ok) { toast.error('No se pudo quitar'); return; }
    setProject((p: any) => ({ ...(p ?? {}), archivos: ((p?.archivos) ?? []).filter((x: any) => x.id !== a.id) }));
  };

  const enviarPorCorreo = async () => {
    if (!envio.para.trim()) { toast.error('Escribe el correo del cliente'); return; }
    if (!envio.adjuntarCotizacion && archivosExtra.length === 0) { toast.error('No hay nada adjunto'); return; }
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.append('para', envio.para);
      fd.append('cc', envio.cc);
      fd.append('asunto', envio.asunto);
      fd.append('mensaje', envio.mensaje);
      if (showPrices) fd.append('totalCents', String(Math.round(calcularTotalesCotizacion().total * 100)));
      if (envio.adjuntarCotizacion) {
        const { blob, nombre } = await pdfCotizacionBlob(buildExportData());
        fd.append('adjuntos', new File([blob], nombre, { type: 'application/pdf' }));
      }
      for (const f of archivosExtra) fd.append('adjuntos', f);
      const res = await fetch(`/api/projects/${projectId}/enviar`, { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (data?.envio) setProject((p: any) => ({
        ...(p ?? {}),
        envios: [data.envio, ...((p?.envios) ?? [])],
        archivos: [...(data.archivos ?? []), ...((p?.archivos) ?? [])],
      }));
      if (!res.ok) { toast.error(data?.error ?? 'No se pudo enviar el correo'); return; }
      toast.success(`Enviado a ${data.envio?.para ?? envio.para}`);
      setEnvioAbierto(false);
      setArchivosExtra([]);
      setEnvio({ para: '', cc: '', asunto: '', mensaje: '', adjuntarCotizacion: true });
    } catch {
      toast.error('No se pudo enviar el correo');
    } finally {
      setEnviando(false);
    }
  };

  const verCotizacion = async () => {
    setArmandoVista(true);
    try {
      const { blob, nombre } = await pdfCotizacionBlob(buildExportData());
      const url = URL.createObjectURL(blob);
      setVerDoc({ url, titulo: `Cotización ${project?.numeroCotizacion ?? ''}`.trim(), nombre, descargar: url, local: true });
    } catch (err) {
      console.error('Vista previa error:', err);
      toast.error('No se pudo armar la vista previa');
    } finally {
      setArmandoVista(false);
    }
  };

  const verArchivo = (a: any) => {
    const url = `/api/projects/${projectId}/archivos/${a.id}`;
    setVerDoc({ url, titulo: a.nombre, nombre: a.nombre, descargar: `${url}?descargar=1`, local: false });
  };

  const cerrarVerDoc = () => {
    if (verDoc?.local) URL.revokeObjectURL(verDoc.url);
    setVerDoc(null);
  };

  const handleExport = async (formato: 'pdf' | 'excel' | 'word') => {
    try {
      const data = buildExportData();
      if (formato === 'pdf') await exportarPDF(data);
      else if (formato === 'excel') await exportarExcel(data);
      else await exportarWord(data);
      toast.success(`Exportado a ${formato.toUpperCase()}`);
    } catch (err) {
      console.error('Export error:', err);
      toast.error(`Error al exportar a ${formato.toUpperCase()}`);
    }
  };

  const findMaterialId = (material: any): string => {
    const stored = (project?.materiales ?? []).find((m: any) =>
      m?.nombre === material?.nombre && m?.categoria === material?.categoria
    );
    return stored?.id ?? '';
  };

  // Materiales con la cantidad y el precio que están en pantalla (aunque no se hayan guardado).
  const materialesActuales = () =>
    (project?.materiales ?? []).map((m: any) => ({
      nombre: m?.nombre ?? '',
      descripcion: m?.descripcion ?? null,
      cantidad: quantities[m.id] ?? m.cantidad ?? 0,
      unidad: m?.unidad ?? 'und',
      precioUnit: prices[m.id] ?? m.precioUnit ?? 0,
    }));

  // El total sale de las líneas de la cotización (ITBIS por línea), igual que la factura de INTEG.
  const calcularTotalesCotizacion = () => {
    const actuales = materialesActuales();
    const subtotalMateriales = actuales.reduce((acc: number, m: any) => acc + m.cantidad * m.precioUnit, 0);
    const margen = subtotalMateriales * ((cotizacion?.margenGanancia ?? 0) / 100);
    const costosAdicionales = (cotizacion?.costoManoObra ?? 0) + (cotizacion?.costoTransporte ?? 0) + (cotizacion?.costoConfiguracion ?? 0) + (cotizacion?.costoCertificacion ?? 0);
    const { subtotalCents, descuentoPct, descuentoCents, itbisCents, totalCents } = lineasCotizacion(actuales, cotizacion);
    return {
      subtotalMateriales: Math.round(subtotalMateriales * 100) / 100,
      margen: Math.round(margen * 100) / 100,
      costosAdicionales: Math.round(costosAdicionales * 100) / 100,
      subtotalGeneral: subtotalCents / 100,
      descuentoPct,
      descuentoValor: descuentoCents / 100,
      itbisValor: itbisCents / 100,
      total: totalCents / 100,
    };
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Proyecto no encontrado</p>
        <Button variant="outline" onClick={() => router.push('/proyectos')} className="mt-4">
          <ArrowLeft className="w-4 h-4 mr-2" /> Volver
        </Button>
      </div>
    );
  }

  const resumen = resultado?.resumen ?? {};
  const alertas = resultado?.alertas ?? [];
  const materiales = resultado?.materiales ?? [];

  // Group by category using stored project.materiales (includes custom + generated)
  const categorias: Record<string, any[]> = {};
  for (const m of (project?.materiales ?? [])) {
    const cat = m?.categoria ?? (m?.esPersonalizado ? 'Adicionales' : 'Otros');
    if (!categorias[cat]) categorias[cat] = [];
    categorias[cat].push(m);
  }

  const totalesCot = showPrices ? calcularTotalesCotizacion() : null;
  const simbolo = moneda === 'USD' ? 'US$' : 'RD$';
  const tasa = (tasaDolar > 0 ? tasaDolar : 1);
  const conv = (monto: number) => moneda === 'USD' ? monto / tasa : monto;
  const fmtMonto = (monto: number) => `${simbolo} ${conv(monto).toLocaleString('es-DO', { minimumFractionDigits: 2 })}`;

  return (
    <div className="p-4 lg:p-8 max-w-6xl mx-auto">
      {/* Header */}
      <FadeIn>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <Button variant="ghost" size="sm" onClick={() => router.push('/proyectos')} className="mb-2">
              <ArrowLeft className="w-4 h-4 mr-1" /> Proyectos
            </Button>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-display font-bold tracking-tight">{project?.nombre ?? 'Proyecto'}</h1>
              {project?.aprobado ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-green-100 text-green-700">
                  <CheckCircle className="w-3.5 h-3.5" /> Aprobado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-muted text-muted-foreground">
                  <Clock className="w-3.5 h-3.5" /> Pendiente
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap mt-1.5">
              {project?.marca && (
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-teal-50 text-teal-700">
                  Marca: {project.marca}
                </span>
              )}
              {project?.numeroCotizacion && (
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-mono">
                  <Hash className="w-3 h-3" /> {project.numeroCotizacion}
                </span>
              )}
              {project?.numeroFactura && !editandoNcf && (
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono">
                  <Receipt className="w-3 h-3" /> {project.numeroFactura}
                  {/* Solo facturas viejas numeradas en NetPlanner: el NCF de INTEG no se edita. */}
                  {!project?.integFacturaId && (
                  <button
                    className="ml-1 hover:text-indigo-900"
                    title="Editar NCF"
                    onClick={() => {
                      const val = project.numeroFactura ?? '';
                      // Detect NCF format: B01-00000001
                      const ncfMatch = val.match(/^(B\d{2})-(\d{8})$/);
                      setNcfTipo(ncfMatch ? ncfMatch[1] : 'B01');
                      setNcfNumero(ncfMatch ? ncfMatch[2] : '');
                      setEditandoNcf(true);
                    }}
                  >
                    <Edit className="w-3 h-3" />
                  </button>
                  )}
                </span>
              )}
              {project?.numeroFactura && editandoNcf && (
                <span className="inline-flex items-center gap-1 flex-wrap">
                  <select
                    value={ncfTipo}
                    onChange={(e) => setNcfTipo(e.target.value)}
                    className="text-xs border rounded px-1 py-0.5 font-mono bg-white"
                  >
                    <option value="B01">B01 – Crédito Fiscal</option>
                    <option value="B02">B02 – Consumidor Final</option>
                    <option value="B14">B14 – Régimen Especial</option>
                    <option value="B15">B15 – Gubernamental</option>
                  </select>
                  <Input
                    className="h-6 w-28 text-xs font-mono px-1"
                    placeholder="00000001"
                    maxLength={8}
                    value={ncfNumero}
                    onChange={(e) => setNcfNumero(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  />
                  <Button size="sm" className="h-6 text-xs px-2" onClick={handleSaveNcf} disabled={savingNcf}>
                    {savingNcf ? '...' : 'OK'}
                  </Button>
                  <Button size="sm" variant="ghost" className="h-6 text-xs px-1" onClick={() => setEditandoNcf(false)}>
                    ✕
                  </Button>
                </span>
              )}
              {showPrices && project?.estadoPago && (
                <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md ${
                  project.estadoPago === 'pagado' ? 'bg-green-50 text-green-700' :
                  project.estadoPago === 'parcial' ? 'bg-amber-50 text-amber-700' :
                  'bg-muted text-muted-foreground'
                }`}>
                  <Wallet className="w-3 h-3" /> {
                    project.estadoPago === 'pagado' ? 'Pagado' :
                    project.estadoPago === 'parcial' ? 'Pago parcial' : 'Pago pendiente'
                  }
                </span>
              )}
            </div>
            <AtajosObra />
            <p className="text-sm text-muted-foreground mt-1">
              {project?.cliente ?? ''}{project?.cliente && project?.ubicacion ? ' • ' : ''}{project?.ubicacion ?? ''}
              {!project?.soloLineas && <>{' • '}{project?.categoriaCable ?? 'Cat6'}</>}
            </p>
            {project?.aprobado && project?.aprobadoEn && (
              <p className="text-xs text-green-600 mt-0.5">Aprobado el {fmtFecha(project.aprobadoEn)}</p>
            )}
            {project?.numeroFactura && project?.facturadoEn && (
              <p className="text-xs text-indigo-600 mt-0.5">Facturado el {fmtFecha(project.facturadoEn)}</p>
            )}
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button
              variant={project?.aprobado ? 'outline' : 'default'}
              size="sm"
              onClick={handleToggleAprobado}
              className={project?.aprobado ? 'text-green-700 border-green-300 hover:bg-green-50' : 'bg-green-600 hover:bg-green-700'}
            >
              <CheckCircle className="w-4 h-4 mr-1" /> {project?.aprobado ? 'Aprobado' : 'Aprobar'}
            </Button>
            {!project?.numeroFactura && project?.itbis === 0 && (
              <label className="inline-flex items-center gap-1 text-xs text-gray-700" title="Cliente exonerado de ITBIS: INTEG emite un E44 (régimen especial) en vez de E31">
                <input type="checkbox" checked={exonerado} onChange={(e) => setExonerado(e.target.checked)} />
                Exonerado (E44)
              </label>
            )}
            <Button
              variant={project?.numeroFactura ? 'outline' : 'default'}
              size="sm"
              onClick={handleFacturar}
              disabled={facturando}
              className={project?.numeroFactura ? 'text-indigo-700 border-indigo-300 hover:bg-indigo-50' : 'bg-indigo-600 hover:bg-indigo-700'}
            >
              <Receipt className="w-4 h-4 mr-1" /> {facturando ? '...' : project?.numeroFactura ? (project?.integFacturaId ? 'Ver factura' : 'Facturado') : 'Facturar'}
            </Button>
            {project?.numeroFactura && project?.integFacturaId && (
              <Button variant="outline" size="sm" onClick={enviarFactura} disabled={enviandoFactura} className="text-indigo-700 border-indigo-300 hover:bg-indigo-50">
                <Mail className="w-4 h-4 mr-1" /> {enviandoFactura ? '...' : 'Enviar factura'}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={verCotizacion} disabled={armandoVista}>
              <Eye className="w-4 h-4 mr-1" /> {armandoVista ? '...' : 'Vista previa'}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <FileDown className="w-4 h-4 mr-1" /> Exportar
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => handleExport('pdf')}>
                  <FileText className="w-4 h-4 mr-2 text-red-600" /> PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport('excel')}>
                  <FileSpreadsheet className="w-4 h-4 mr-2 text-green-600" /> Excel (.xlsx)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport('word')}>
                  <FileType2 className="w-4 h-4 mr-2 text-blue-600" /> Word (.docx)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleExportCSV}>
                  <Download className="w-4 h-4 mr-2 text-gray-600" /> CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant={showPagos ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowPagos(v => !v)}
              className={showPagos ? 'bg-emerald-600 hover:bg-emerald-700' : 'text-emerald-700 border-emerald-300 hover:bg-emerald-50'}
            >
              <Wallet className="w-4 h-4 mr-1" /> Pagos
            </Button>
            <Button variant="outline" size="sm" onClick={handleEnviarCorreo}>
              <Mail className="w-4 h-4 mr-1" /> Enviar
            </Button>
            <Button variant="outline" size="sm" onClick={handleDuplicate}>
              <Copy className="w-4 h-4 mr-1" /> Duplicar
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push(`/proyecto/${projectId}/editar`)}>
              <Edit className="w-4 h-4 mr-1" /> Editar
            </Button>
            <Button variant="destructive" size="sm" onClick={handleDelete}>
              <Trash2 className="w-4 h-4 mr-1" /> Eliminar
            </Button>
          </div>
        </div>
      </FadeIn>

      {/* Resumen (no aplica a una cotización de líneas libres) */}
      {!project?.soloLineas && (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Puntos totales', value: resumen?.totalPuntos ?? 0, icon: Network, color: 'bg-blue-100 text-blue-600' },
          { label: 'Cajas de cable', value: resumen?.totalCajas ?? 0, icon: Cable, color: 'bg-teal-100 text-teal-600' },
          { label: 'Cable (metros)', value: Math.round(resumen?.totalCableMetros ?? 0), icon: Cable, color: 'bg-purple-100 text-purple-600' },
          { label: 'Puntos PoE', value: resumen?.puntosPoE ?? 0, icon: Zap, color: 'bg-orange-100 text-orange-600' },
        ].map((s, i) => {
          const Icon = s.icon;
          return (
            <SlideIn key={i} from="bottom" delay={i * 0.1}>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xl font-mono font-bold">{s.value}</p>
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </SlideIn>
          );
        })}
      </div>
      )}

      {/* Alertas */}
      {alertas.length > 0 && (
        <FadeIn delay={0.2}>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-base font-display flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-primary" />
                Alertas y Recomendaciones
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {alertas.map((a: any, i: number) => {
                const Icon = ALERTA_ICONS[a?.tipo] ?? Info;
                return (
                  <div key={i} className={`flex items-start gap-3 p-3 rounded-lg border ${ALERTA_COLORS[a?.tipo] ?? ALERTA_COLORS.info}`}>
                    <Icon className="w-5 h-5 shrink-0 mt-0.5" />
                    <p className="text-sm">{a?.mensaje ?? ''}</p>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </FadeIn>
      )}

      {/* Avisos de ítems que faltan (Configuración > Revisión de faltantes) */}
      {empresa?.revisionFaltantes && project && (
        <RevisionFaltantes
          projectId={projectId}
          puntos={project?.puntos ?? []}
          materiales={project?.materiales ?? []}
          descartados={project?.faltantesDescartados ?? []}
          onCambio={fetchProject}
          onAgregar={(f) => {
            const cats = Object.keys(categorias);
            const categoria = cats.includes(f.categoria) ? f.categoria : (cats[0] ?? 'Adicionales');
            setNewMaterial({ categoria, nombre: f.nombre, descripcion: '', cantidad: f.cantidad, unidad: f.unidad, precioUnit: 0 });
            setPrecioSugerido(null);
            fetch(`/api/precios-referencia/sugerido?nombre=${encodeURIComponent(f.buscar)}`)
              .then((r) => r.json())
              .then((d) => { if (d.sugerido) setPrecioSugerido({ precio: d.sugerido.precio, suplidor: d.sugerido.suplidor, fecha: d.sugerido.fecha }); })
              .catch(() => {});
            setShowAddMaterial(true);
            setTimeout(() => document.getElementById('form-material')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
          }}
        />
      )}

      {/* Toggle cotización */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-display font-bold">Listado de Materiales</h2>
        <div className="flex items-center gap-3">
          {showPrices && (
            <Button variant="default" size="sm" onClick={handleSavePrices} disabled={saving}>
              <Save className="w-4 h-4 mr-1" /> {saving ? 'Guardando...' : 'Guardar'}
            </Button>
          )}
          {(() => {
            const cats = Object.keys(categorias);
            const allCollapsed = cats.length > 0 && cats.every((c) => collapsedCats[c]);
            return (
              <Button variant="ghost" size="sm" onClick={() => {
                const next: Record<string, boolean> = {};
                if (!allCollapsed) cats.forEach((c) => { next[c] = true; });
                setCollapsedCats(next);
              }}>
                {allCollapsed ? <ChevronDown className="w-4 h-4 mr-1" /> : <ChevronRight className="w-4 h-4 mr-1" />}
                {allCollapsed ? 'Expandir todo' : 'Colapsar todo'}
              </Button>
            );
          })()}
          <Button variant="outline" size="sm" onClick={() => {
            const firstCat = Object.keys(categorias)[0] ?? 'Adicionales';
            setNewMaterial((p) => ({ ...p, categoria: firstCat }));
            setShowAddMaterial((v) => !v);
          }}>
            <PackagePlus className="w-4 h-4 mr-1" /> Agregar material
          </Button>
          <button onClick={() => setShowPrices(!showPrices)} className="flex items-center gap-2 text-sm font-medium text-primary">
            <DollarSign className="w-4 h-4" />
            {showPrices ? 'Ocultar precios' : 'Agregar precios'}
            {showPrices ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Formulario agregar material */}
      {showAddMaterial && (
        <FadeIn>
          <Card id="form-material" className="mb-4 border-dashed border-primary/40 bg-primary/5">
            <CardHeader className="py-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" /> Nuevo material adicional
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
                <div className="lg:col-span-2 space-y-1">
                  <label className="text-xs text-muted-foreground">Nombre *</label>
                  <Input placeholder="Ej: Caja de paso 4x4" value={newMaterial.nombre}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      const nombre = e.target.value;
                      setNewMaterial((p) => ({ ...p, nombre }));
                      setPrecioSugerido(null);
                      if (nombre.length >= 3) {
                        fetch(`/api/precios-referencia/sugerido?nombre=${encodeURIComponent(nombre)}`)
                          .then(r => r.json())
                          .then(d => { if (d.sugerido) setPrecioSugerido({ precio: d.sugerido.precio, suplidor: d.sugerido.suplidor, fecha: d.sugerido.fecha }); })
                          .catch(() => {});
                      }
                    }} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Categoría</label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
                    value={Object.keys(categorias).includes(newMaterial.categoria) ? newMaterial.categoria : '__nueva__'}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                      if (e.target.value !== '__nueva__') setNewMaterial((p) => ({ ...p, categoria: e.target.value }));
                      else setNewMaterial((p) => ({ ...p, categoria: '' }));
                    }}
                  >
                    {Object.keys(categorias).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    {!Object.keys(categorias).includes('Adicionales') && (
                      <option value="Adicionales">Adicionales</option>
                    )}
                    <option value="__nueva__">+ Nueva categoría...</option>
                  </select>
                  {(!Object.keys(categorias).includes(newMaterial.categoria) || newMaterial.categoria === '') && (
                    <Input
                      placeholder="Nombre de la categoría"
                      value={newMaterial.categoria}
                      className="mt-1"
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewMaterial((p) => ({ ...p, categoria: e.target.value }))}
                    />
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Cantidad</label>
                  <Input type="number" min={1} value={newMaterial.cantidad}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewMaterial((p) => ({ ...p, cantidad: parseFloat(e.target.value) || 1 }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Unidad</label>
                  <Input placeholder="und" value={newMaterial.unidad}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewMaterial((p) => ({ ...p, unidad: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground flex items-center gap-1">
                    Precio unit.
                    {precioSugerido && (
                      <button
                        type="button"
                        className="text-[10px] text-blue-500 hover:text-blue-700 underline ml-1"
                        onClick={() => setNewMaterial(p => ({ ...p, precioUnit: precioSugerido.precio }))}
                        title={`Suplidor: ${precioSugerido.suplidor ?? '—'} | ${new Date(precioSugerido.fecha).toLocaleDateString('es-DO')}`}
                      >
                        sugerido: {new Intl.NumberFormat('es-DO', { maximumFractionDigits: 0 }).format(precioSugerido.precio)} ↑
                      </button>
                    )}
                  </label>
                  <Input type="number" min={0} step={0.01} placeholder="0.00" value={newMaterial.precioUnit || ''}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewMaterial((p) => ({ ...p, precioUnit: parseFloat(e.target.value) || 0 }))} />
                </div>
              </div>
              <div className="space-y-1 mt-3">
                <label className="text-xs text-muted-foreground">Descripción (opcional)</label>
                <Textarea rows={2} maxLength={300} placeholder="Ej: Botella de 1 litro." value={newMaterial.descripcion}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNewMaterial((p) => ({ ...p, descripcion: e.target.value }))} />
              </div>
              <div className="flex gap-2 mt-4">
                <Button size="sm" onClick={handleAddMaterial} disabled={savingMaterial}>
                  <Plus className="w-4 h-4 mr-1" /> {savingMaterial ? 'Guardando...' : 'Agregar'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowAddMaterial(false)}>Cancelar</Button>
              </div>
            </CardContent>
          </Card>
        </FadeIn>
      )}

      {/* Materiales por categoría */}
      {Object.entries(categorias).map(([cat, items], ci) => {
        const CatIcon = CATEGORIA_ICONS[cat] ?? Wrench;
        const catColor = CATEGORIA_COLORS[cat] ?? 'bg-gray-100 text-gray-600';
        const collapsed = !!collapsedCats[cat];
        const itemsCount = (items ?? []).length;
        return (
          <FadeIn key={cat} delay={0.1 * ci}>
            <Card className="mb-4">
              <CardHeader className="py-3">
                <button
                  type="button"
                  onClick={() => setCollapsedCats((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                  className="w-full flex items-center gap-2 text-left"
                >
                  {collapsed ? <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                  <div className={`w-7 h-7 rounded-md flex items-center justify-center ${catColor}`}>
                    <CatIcon className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-display font-semibold">{cat}</span>
                  <span className="text-xs text-muted-foreground ml-auto">{itemsCount} {itemsCount === 1 ? 'ítem' : 'ítems'}</span>
                </button>
              </CardHeader>
              {!collapsed && (
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-6">Material</TableHead>
                        <TableHead className="text-center w-28">Cantidad</TableHead>
                        <TableHead className="text-center w-20">Unidad</TableHead>
                        {showPrices && (
                          <>
                            <TableHead className="text-center w-32">Precio Unit.</TableHead>
                            <TableHead className="text-right w-32 pr-6">Subtotal</TableHead>
                          </>
                        )}
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(items ?? []).map((m: any, mi: number) => {
                        const isCustom = !!m?.esPersonalizado;
                        const qty = quantities[m.id] ?? m?.cantidad ?? 0;
                        const price = prices[m.id] ?? m?.precioUnit ?? 0;
                        const subtotal = qty * price;
                        return (
                          <TableRow key={mi} className={isCustom ? 'bg-primary/5' : ''}>
                            <TableCell className="pl-6 font-medium">
                              <span className="flex items-center justify-between gap-3">
                                <span className="min-w-0 flex-1">
                                  {m?.nombre ?? ''}
                                  {m?.descripcion && (
                                    <span className="block text-[11px] font-normal text-muted-foreground whitespace-pre-line">{m.descripcion}</span>
                                  )}
                                  {showPrices && modelos[m.id] && (
                                    <span className="block text-[11px] font-normal text-muted-foreground">{modelos[m.id]}</span>
                                  )}
                                </span>
                                {isCustom && (
                                  <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">Adicional</span>
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="text-center w-24">
                              <Input
                                type="number"
                                min={0}
                                step={1}
                                className="w-20 h-8 text-center mx-auto"
                                value={qty || ''}
                                placeholder="0"
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setQuantities((prev) => ({ ...prev, [m.id]: val }));
                                }}
                              />
                            </TableCell>
                            <TableCell className="text-center text-muted-foreground">{m?.unidad ?? 'und'}</TableCell>
                            {showPrices && (
                              <>
                                <TableCell className="text-center">
                                  <Input
                                    type="number"
                                    min={0}
                                    step={0.01}
                                    className="w-28 h-8 text-right mx-auto"
                                    value={price || ''}
                                    placeholder="0.00"
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setPrices((prev) => ({ ...prev, [m.id]: val }));
                                    }}
                                  />
                                </TableCell>
                                <TableCell className="text-right font-mono pr-6">
                                  {subtotal > 0 ? `${simbolo} ${subtotal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}` : '-'}
                                </TableCell>
                              </>
                            )}
                            <TableCell className="text-center w-10 pr-4">
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                onClick={() => handleDeleteMaterial(m.id)}>
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
              )}
            </Card>
          </FadeIn>
        );
      })}

      {/* Cotización */}
      {showPrices && (
        <FadeIn>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-primary" />
                Resumen de Cotización
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs text-muted-foreground">Marca de equipos</label>
                  <div className="flex gap-2">
                    <select
                      className="flex-1 h-9 px-3 rounded-md border border-input bg-background text-sm"
                      value={cotizacion.marca}
                      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCotizacion((p) => ({ ...p, marca: e.target.value }))}
                    >
                      <option value="">Sin marca</option>
                      {marcas.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <Button size="sm" variant="outline" className="h-9" disabled={!cotizacion.marca || aplicandoMarca} onClick={handleAplicarMarca}>
                      {aplicandoMarca ? 'Aplicando…' : 'Aplicar precios'}
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Pone el precio de switches, cámaras, NVR, APs, teléfonos y centrales con esa marca. Sale en la cotización.</p>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Moneda</label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
                    value={moneda}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setMoneda(e.target.value)}
                  >
                    <option value="DOP">Peso dominicano (RD$)</option>
                    <option value="USD">Dólar estadounidense (US$)</option>
                  </select>
                </div>
                {moneda === 'USD' && (
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Tasa del dólar (RD$ por US$1)</label>
                    <Input
                      type="number" min={1} step={0.01}
                      value={tasaDolar}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTasaDolar(parseFloat(e.target.value) || 60)}
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Margen de ganancia (%)</label>
                  <Input type="number" min={0} value={cotizacion?.margenGanancia ?? 0} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), margenGanancia: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Mano de obra ({simbolo})</label>
                  <Input type="number" min={0} value={cotizacion?.costoManoObra ?? 0} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), costoManoObra: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Transporte ({simbolo})</label>
                  <Input type="number" min={0} value={cotizacion?.costoTransporte ?? 0} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), costoTransporte: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Configuración ({simbolo})</label>
                  <Input type="number" min={0} value={cotizacion?.costoConfiguracion ?? 0} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), costoConfiguracion: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Certificación ({simbolo})</label>
                  <Input type="number" min={0} value={cotizacion?.costoCertificacion ?? 0} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), costoCertificacion: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">ITBIS (%)</label>
                  <Input type="number" min={0} value={cotizacion?.itbis ?? 18} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), itbis: parseFloat(e.target.value) || 18 }))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Descuento (%)</label>
                  <Input type="number" min={0} max={100} step={0.5} value={cotizacion?.descuentoPct ?? 0} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), descuentoPct: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)) }))} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs text-muted-foreground">Motivo del descuento (sale en la cotización)</label>
                  <Input placeholder="Ej: por pronto pago o saldo completo" value={cotizacion?.descuentoConcepto ?? ''} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCotizacion((p) => ({ ...(p ?? {}), descuentoConcepto: e.target.value }))} />
                  <p className="text-[11px] text-muted-foreground">Se resta del subtotal antes del ITBIS. Guarda los precios para que quede en la cotización.</p>
                </div>
              </div>

              {totalesCot && (
                <div className="mt-4 p-4 rounded-lg bg-muted/50 space-y-2">
                  {moneda === 'USD' && (
                    <p className="text-xs text-muted-foreground mb-2">
                      Conversión a US$ usando tasa RD$ {tasa.toLocaleString('es-DO', { minimumFractionDigits: 2 })} por US$1
                    </p>
                  )}
                  <div className="flex justify-between text-sm">
                    <span>Subtotal materiales:</span>
                    <span className="font-mono">{fmtMonto(totalesCot.subtotalMateriales)}</span>
                  </div>
                  {(totalesCot?.margen ?? 0) > 0 && (
                    <div className="flex justify-between text-sm">
                      <span>Margen ({cotizacion?.margenGanancia}%):</span>
                      <span className="font-mono">{fmtMonto(totalesCot.margen)}</span>
                    </div>
                  )}
                  {(totalesCot?.costosAdicionales ?? 0) > 0 && (
                    <div className="flex justify-between text-sm">
                      <span>Costos adicionales:</span>
                      <span className="font-mono">{fmtMonto(totalesCot.costosAdicionales)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm border-t pt-2">
                    <span>Subtotal general:</span>
                    <span className="font-mono">{fmtMonto(totalesCot.subtotalGeneral)}</span>
                  </div>
                  {(totalesCot?.descuentoValor ?? 0) > 0 && (
                    <>
                      <div className="flex justify-between text-sm text-green-700">
                        <span>Descuento {totalesCot.descuentoPct}%{cotizacion?.descuentoConcepto?.trim() ? ` (${cotizacion.descuentoConcepto.trim()})` : ''}:</span>
                        <span className="font-mono">− {fmtMonto(totalesCot.descuentoValor)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span>Subtotal con descuento:</span>
                        <span className="font-mono">{fmtMonto(totalesCot.subtotalGeneral - totalesCot.descuentoValor)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-sm">
                    <span>ITBIS ({cotizacion?.itbis}%):</span>
                    <span className="font-mono">{fmtMonto(totalesCot.itbisValor)}</span>
                  </div>
                  <div className="flex justify-between text-lg font-bold border-t pt-2">
                    <span>Total General:</span>
                    <span className="font-mono text-primary">{fmtMonto(totalesCot.total)}</span>
                  </div>

                  {/* Pagos aplicados y balance pendiente */}
                  {(project?.pagos ?? []).length > 0 && (() => {
                    const totalPagado = (project?.pagos ?? []).reduce((acc: number, p: any) => acc + (p?.monto ?? 0), 0);
                    const balance = totalesCot.total - totalPagado;
                    return (
                      <>
                        <div className="border-t pt-2 mt-1 space-y-1">
                          <p className="text-xs font-medium text-muted-foreground">Pagos recibidos</p>
                          {(project?.pagos ?? []).map((p: any) => (
                            <div key={p.id} className="flex justify-between text-sm text-green-700">
                              <span>{fmtFecha(p?.fecha)} — {p?.concepto ?? 'Pago'}</span>
                              <span className="font-mono">− {fmtMonto(p?.monto ?? 0)}</span>
                            </div>
                          ))}
                          <div className="flex justify-between text-sm font-medium pt-1">
                            <span>Total pagado:</span>
                            <span className="font-mono text-green-700">− {fmtMonto(totalPagado)}</span>
                          </div>
                        </div>
                        <div className="flex justify-between text-lg font-bold border-t pt-2">
                          <span>Balance pendiente:</span>
                          <span className={`font-mono ${balance <= 0 ? 'text-green-600' : 'text-amber-600'}`}>{fmtMonto(balance)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </CardContent>
          </Card>
        </FadeIn>
      )}

      {/* Pagos — visible independientemente de showPrices */}
      {showPagos && (
        <FadeIn>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                Pagos y Anticipos
              </CardTitle>
              <CardDescription>Registra los abonos del cliente por fecha y monto</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Resumen financiero — solo si hay precios cargados */}
              {totalesCot && (() => {
                const totalCot = totalesCot.total;
                const totalPagado = (project?.pagos ?? []).reduce((acc: number, p: any) => acc + (p?.monto ?? 0), 0);
                const balance = totalCot - totalPagado;
                const pct = totalCot > 0 ? Math.min(100, Math.round((totalPagado / totalCot) * 100)) : 0;
                return (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-lg bg-muted/50 p-3">
                        <p className="text-lg font-mono font-bold">{fmtMonto(totalCot)}</p>
                        <p className="text-xs text-muted-foreground">Total cotizado</p>
                      </div>
                      <div className="rounded-lg bg-green-50 p-3">
                        <p className="text-lg font-mono font-bold text-green-700">{fmtMonto(totalPagado)}</p>
                        <p className="text-xs text-muted-foreground">Pagado</p>
                      </div>
                      <div className="rounded-lg bg-amber-50 p-3">
                        <p className="text-lg font-mono font-bold text-amber-700">{fmtMonto(balance)}</p>
                        <p className="text-xs text-muted-foreground">Balance pendiente</p>
                      </div>
                      <div className="rounded-lg bg-blue-50 p-3">
                        <p className="text-lg font-mono font-bold text-blue-700">{pct}%</p>
                        <p className="text-xs text-muted-foreground">Completado</p>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </>
                );
              })()}

              {/* Lista de pagos */}
              {(project?.pagos ?? []).length > 0 && (
                <div className="border rounded-lg divide-y">
                  {(project?.pagos ?? []).map((p: any) => (
                    <div key={p.id} className="flex items-center gap-3 p-3">
                      <div className="w-9 h-9 rounded-md bg-green-100 flex items-center justify-center shrink-0">
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{p?.concepto ?? 'Pago'}</p>
                        <p className="text-xs text-muted-foreground">
                          {fmtFecha(p?.fecha)}
                          {p?.metodoPago ? ` • ${p.metodoPago}` : ''}
                          {p?.referencia ? ` • Ref: ${p.referencia}` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-medium text-green-700">{fmtMonto(p?.monto ?? 0)}</span>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10"
                        onClick={() => handleDeletePago(p.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Selector tipo de pago */}
              {!pagoTipo && (
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setPagoTipo('anticipo');
                      setNewPago(p => ({ ...p, concepto: 'Anticipo' }));
                    }}
                    className="flex-1 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 hover:bg-amber-100 p-4 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center">
                      <Wallet className="w-5 h-5 text-amber-600" />
                    </div>
                    <span className="text-sm font-semibold text-amber-700">Anticipo</span>
                    <span className="text-xs text-amber-600 text-center">Abono parcial</span>
                  </button>
                  <button
                    onClick={() => {
                      const totalCot = totalesCot?.total ?? 0;
                      const totalPagado = (project?.pagos ?? []).reduce((acc: number, p: any) => acc + (p?.monto ?? 0), 0);
                      const balance = totalCot - totalPagado;
                      setPagoTipo('total');
                      setNewPago(p => ({ ...p, concepto: 'Pago total', monto: balance > 0 ? balance : 0 }));
                    }}
                    className="flex-1 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50 hover:bg-emerald-100 p-4 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-full bg-emerald-100 border border-emerald-300 flex items-center justify-center">
                      <CheckCircle className="w-5 h-5 text-emerald-600" />
                    </div>
                    <span className="text-sm font-semibold text-emerald-700">Pago Total</span>
                    <span className="text-xs text-emerald-600 text-center">Salda el balance completo</span>
                  </button>
                </div>
              )}

              {/* Formulario nuevo pago */}
              {pagoTipo && (
                <div className={`rounded-lg border p-4 ${pagoTipo === 'total' ? 'border-emerald-300 bg-emerald-50/50' : 'border-amber-300 bg-amber-50/50'}`}>
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-sm font-semibold ${pagoTipo === 'total' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {pagoTipo === 'total' ? '✓ Pago Total' : '◑ Anticipo'}
                    </span>
                    <button
                      onClick={() => { setPagoTipo(null); setNewPago(p => ({ ...p, concepto: '', monto: 0 })); }}
                      className="text-xs text-muted-foreground hover:text-foreground underline"
                    >
                      Cambiar tipo
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 items-end">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Concepto</label>
                      <Input placeholder="Ej: 50% anticipo" value={newPago.concepto}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPago((p) => ({ ...p, concepto: e.target.value }))} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Monto ({simbolo})</label>
                      <Input type="number" min={0} step={0.01} placeholder="0.00" value={newPago.monto || ''}
                        readOnly={pagoTipo === 'total'}
                        className={pagoTipo === 'total' ? 'bg-emerald-100 font-semibold' : ''}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPago((p) => ({ ...p, monto: parseFloat(e.target.value) || 0 }))} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Fecha</label>
                      <Input type="date" value={newPago.fecha}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPago((p) => ({ ...p, fecha: e.target.value }))} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Método</label>
                      <select className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
                        value={newPago.metodoPago}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setNewPago((p) => ({ ...p, metodoPago: e.target.value }))}>
                        <option>Transferencia</option>
                        <option>Efectivo</option>
                        <option>Cheque</option>
                        <option>Tarjeta</option>
                        <option>Depósito</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Referencia</label>
                      <Input placeholder="Opcional" value={newPago.referencia}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPago((p) => ({ ...p, referencia: e.target.value }))} />
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Button
                      size="sm"
                      className={pagoTipo === 'total' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-500 hover:bg-amber-600'}
                      onClick={async () => { await handleAddPago(); setPagoTipo(null); }}
                      disabled={savingPago}
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      {savingPago ? 'Guardando...' : pagoTipo === 'total' ? 'Registrar pago total' : 'Registrar anticipo'}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { setPagoTipo(null); setNewPago(p => ({ ...p, concepto: '', monto: 0 })); }}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}

              {moneda === 'USD' && (
                <p className="text-xs text-muted-foreground">
                  Nota: los montos se guardan en RD$. El monto que ingreses se interpreta en {simbolo} y se convierte a RD$ usando la tasa {tasa.toLocaleString('es-DO', { minimumFractionDigits: 2 })}.
                </p>
              )}
            </CardContent>
          </Card>
        </FadeIn>
      )}

      {/* Avance de obra (solo si está activado en Configuración) */}
      <AvanceObra projectId={projectId} nombreProyecto={project?.nombre ?? ''} />

      {/* Mapa de puertos / patcheo (solo si está activado en Configuración) */}
      <SeccionMapaPuertos projectId={projectId} />

      {/* Propuestas vinculadas al proyecto */}
      <FadeIn>
        <Card className="mb-6">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="font-display flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              Propuestas
            </CardTitle>
            <Button variant="outline" size="sm" onClick={() => setSubidaAbierta(true)}>
              <Plus className="w-4 h-4 mr-1" /> Subir
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {(project?.archivos ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">Sin propuestas</p>
            )}
            {(project?.archivos ?? []).map((a: any) => (
              <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <div className="min-w-0">
                  <button type="button" onClick={() => verArchivo(a)} className="font-medium text-primary hover:underline break-all text-left">
                    {a.nombre}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {[
                      a.enviadoEn ? `Enviada ${new Date(a.enviadoEn).toLocaleDateString('es-DO', { dateStyle: 'medium' })}` : null,
                      a.envioId ? 'por correo' : null,
                      `${(a.tamano / 1024 / 1024).toFixed(1)} MB`,
                      a.nota,
                    ].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0">
                  <Button variant="ghost" size="sm" onClick={() => verArchivo(a)} aria-label={`Ver ${a.nombre}`}>
                    <Eye className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="sm" asChild>
                    <a href={`/api/projects/${projectId}/archivos/${a.id}?descargar=1`} aria-label={`Descargar ${a.nombre}`}><Download className="w-4 h-4" /></a>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => borrarArchivo(a)} aria-label={`Quitar ${a.nombre}`}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </FadeIn>

      {/* Reporte final del trabajo, aparte de las propuestas */}
      <ReportesEntrega projectId={projectId} />

      {/* Historial de envíos por correo */}
      {(project?.envios ?? []).length > 0 && (
        <FadeIn>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="font-display flex items-center gap-2">
                <Mail className="w-5 h-5 text-primary" />
                Envíos al cliente
              </CardTitle>
              <CardDescription>Cada vez que se envió esta cotización por correo</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(project?.envios ?? []).map((e: any) => (
                <div key={e.id} className={`rounded-lg border p-3 text-sm ${e.estado === 'error' ? 'border-red-200 bg-red-50' : ''}`}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium">{e.estado === 'error' ? 'No se envió' : 'Enviado'} a {e.para}</span>
                    <span className="text-xs text-muted-foreground">
                      {e.createdAt ? new Date(e.createdAt).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' }) : ''}
                    </span>
                  </div>
                  {e.cc && <p className="text-xs text-muted-foreground">CC: {e.cc}</p>}
                  <p className="text-xs text-muted-foreground mt-1">
                    {e.asunto}{e.totalCents ? ` · Total RD$ ${(e.totalCents / 100).toLocaleString('es-DO', { minimumFractionDigits: 2 })}` : ''} · por {e.enviadoPor}
                  </p>
                  <p className="text-xs text-muted-foreground">Adjuntos: {e.adjuntos}</p>
                  {e.error && <p className="text-xs text-red-700 mt-1">{e.error}</p>}
                </div>
              ))}
            </CardContent>
          </Card>
        </FadeIn>
      )}

      <Dialog open={subidaAbierta} onOpenChange={(open) => { if (!subiendo) setSubidaAbierta(open); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Subir propuesta</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2 rounded-lg border p-3">
              {subida.archivos.map((f, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="truncate">{f.name} <span className="text-xs text-muted-foreground">({(f.size / 1024 / 1024).toFixed(1)} MB)</span></span>
                  <Button variant="ghost" size="sm" onClick={() => setSubida((v) => ({ ...v, archivos: v.archivos.filter((_, j) => j !== i) }))}>Quitar</Button>
                </div>
              ))}
              <label className="inline-flex items-center gap-1 text-sm text-primary cursor-pointer">
                <Plus className="w-4 h-4" /> Elegir PDF
                <input
                  type="file" accept="application/pdf,image/png,image/jpeg" multiple className="hidden"
                  onChange={(e) => { const fs = Array.from(e.target.files ?? []); setSubida((v) => ({ ...v, archivos: [...v.archivos, ...fs] })); e.target.value = ''; }}
                />
              </label>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Fecha en que se envió al cliente</label>
              <Input type="date" value={subida.enviadoEn} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSubida((v) => ({ ...v, enviadoEn: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Nota</label>
              <Input placeholder="Ej. enviada por WhatsApp" value={subida.nota} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSubida((v) => ({ ...v, nota: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubidaAbierta(false)} disabled={subiendo}>Cancelar</Button>
            <Button onClick={subirPropuestas} disabled={subiendo}>{subiendo ? 'Subiendo...' : 'Guardar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={envioAbierto} onOpenChange={(open) => { if (!enviando) setEnvioAbierto(open); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Enviar por correo</DialogTitle>
            <DialogDescription>
              Sale desde el correo de Cedanet con los PDF adjuntos y queda en el historial del proyecto.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Para (separa varios con coma)</label>
              <Input type="email" multiple placeholder="cliente@empresa.com" value={envio.para} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEnvio((v) => ({ ...v, para: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">CC</label>
              <Input value={envio.cc} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEnvio((v) => ({ ...v, cc: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Asunto</label>
              <Input value={envio.asunto} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEnvio((v) => ({ ...v, asunto: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Mensaje</label>
              <Textarea rows={7} value={envio.mensaje} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setEnvio((v) => ({ ...v, mensaje: e.target.value }))} />
            </div>
            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-xs font-medium">Adjuntos</p>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={envio.adjuntarCotizacion} onChange={(e) => setEnvio((v) => ({ ...v, adjuntarCotizacion: e.target.checked }))} />
                Cotización {project?.numeroCotizacion ?? ''} (PDF con firma y sello)
              </label>
              {archivosExtra.map((f, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="truncate">{f.name} <span className="text-xs text-muted-foreground">({(f.size / 1024 / 1024).toFixed(1)} MB)</span></span>
                  <Button variant="ghost" size="sm" onClick={() => setArchivosExtra((a) => a.filter((_, j) => j !== i))}>Quitar</Button>
                </div>
              ))}
              <label className="inline-flex items-center gap-1 text-sm text-primary cursor-pointer">
                <Plus className="w-4 h-4" /> Adjuntar propuesta u otro PDF
                <input
                  type="file" accept="application/pdf,image/png,image/jpeg" multiple className="hidden"
                  onChange={(e) => { const fs = Array.from(e.target.files ?? []); setArchivosExtra((a) => [...a, ...fs]); e.target.value = ''; }}
                />
              </label>
            </div>
            {showPrices && (
              <p className="text-[11px] text-muted-foreground">Se envía lo que está guardado. Si cambiaste precios o el descuento, guarda antes de enviar.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnvioAbierto(false)} disabled={enviando}>Cancelar</Button>
            <Button onClick={enviarPorCorreo} disabled={enviando}>
              <Mail className="w-4 h-4 mr-1" /> {enviando ? 'Enviando...' : 'Enviar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!verDoc} onOpenChange={(open) => { if (!open) cerrarVerDoc(); }}>
        <DialogContent className="max-w-4xl w-[95vw] h-[90vh] flex flex-col p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="break-all pr-6">{verDoc?.titulo}</DialogTitle>
            <DialogDescription>Vista previa, no se descarga nada.</DialogDescription>
          </DialogHeader>
          {verDoc && <iframe src={verDoc.url} title={verDoc.titulo} className="flex-1 w-full rounded border bg-white" />}
          <DialogFooter className="flex-row flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={verDoc?.url} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4 mr-1" /> Abrir en otra pestaña</a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={verDoc?.descargar} download={verDoc?.nombre}><Download className="w-4 h-4 mr-1" /> Descargar</a>
            </Button>
            <Button size="sm" onClick={cerrarVerDoc}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!vistaPrevia} onOpenChange={(open) => { if (!open && !facturando) cerrarVistaPrevia(); }}>
        <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Vista previa de la factura</DialogTitle>
            <DialogDescription>
              Así sale la factura de {project?.cliente || 'este cliente'}. Al confirmar se emite con el próximo NCF{vistaPrevia?.especial ? ' (E44, régimen especial)' : ''} y, si el cliente tiene correo, se le envía.
            </DialogDescription>
          </DialogHeader>
          {vistaPrevia && (vistaPrevia.correo ? (
            <p className="text-sm text-muted-foreground">Se enviará a <strong>{vistaPrevia.correo}</strong>.</p>
          ) : (
            <p className="text-sm rounded border border-amber-300 bg-amber-50 text-amber-800 px-3 py-2">
              <AlertTriangle className="w-4 h-4 inline mr-1" />
              Este cliente no tiene correo en su ficha: la factura se emitirá pero no se enviará. Cancela, agrega el correo en la ficha del cliente (o enlaza la ficha en Editar proyecto) y vuelve a facturar.
            </p>
          ))}
          {vistaPrevia && <iframe src={vistaPrevia.url} title="Vista previa de la factura" className="flex-1 w-full rounded border" />}
          <DialogFooter>
            <Button variant="outline" onClick={cerrarVistaPrevia} disabled={facturando}>Cancelar</Button>
            <Button onClick={confirmarFactura} disabled={facturando}>
              <Receipt className="w-4 h-4 mr-1" /> {facturando ? 'Emitiendo...' : 'Confirmar y emitir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
