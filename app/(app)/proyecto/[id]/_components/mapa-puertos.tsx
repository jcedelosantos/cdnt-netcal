'use client';

// Sección "Mapa de puertos" del proyecto (oficina). Solo aparece si está activado en Configuración.
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Network } from 'lucide-react';
import MapaPuertos from '@/components/mapa-puertos/mapa-puertos';

export default function SeccionMapaPuertos({ projectId }: { projectId: string }) {
  return (
    <MapaPuertos
      api={`/api/projects/${projectId}/puertos`}
      modo="oficina"
      projectId={projectId}
      marco={(contenido, { total }) => (
        <Card className="mb-6 scroll-mt-20" id="mapa-puertos">
          <CardHeader>
            <CardTitle className="font-display flex items-center gap-2">
              <Network className="h-5 w-5 text-primary" /> Mapa de puertos
            </CardTitle>
            <CardDescription>
              {total ? `${total} cables.` : ''} Rack y patcheo de cada cable. Los técnicos lo editan desde su celular; el reporte PDF sale de aquí con los cambios hechos en obra.
            </CardDescription>
          </CardHeader>
          <CardContent>{contenido}</CardContent>
        </Card>
      )}
    />
  );
}
