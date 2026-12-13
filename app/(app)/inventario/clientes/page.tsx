import { redirect } from 'next/navigation';

// Clientes ahora es su propia sección del menú.
export default function InventarioClientesRedirect() {
  redirect('/clientes');
}
