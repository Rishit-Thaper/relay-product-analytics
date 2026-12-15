import { Box, Check, ShoppingBag } from 'lucide-react';

export default function EventIcon({ name }: { name: string }) {
  if (name === 'purchase_completed') return <span className="event-icon green"><Check size={15} /></span>;
  if (name === 'checkout_started') return <span className="event-icon amber"><ShoppingBag size={14} /></span>;
  return <span className="event-icon blue"><Box size={14} /></span>;
}
