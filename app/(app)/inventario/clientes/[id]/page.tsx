import { redirect } from 'next/navigation';

export default function InventarioClienteRedirect({ params }: { params: { id: string } }) {
  redirect(`/clientes/${params.id}`);
}
