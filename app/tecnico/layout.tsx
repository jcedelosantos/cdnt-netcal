export const metadata = {
  title: 'NetPlanner · Técnicos',
  description: 'Checklist de avance de obra para técnicos',
};

export default function TecnicoLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-muted/30">{children}</div>;
}
