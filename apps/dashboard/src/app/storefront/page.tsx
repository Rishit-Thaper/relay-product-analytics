import { Suspense } from 'react';
import Storefront from '@/features/storefront/components/Storefront';

export default function StorefrontPage() {
  return <Suspense fallback={null}><Storefront /></Suspense>;
}
