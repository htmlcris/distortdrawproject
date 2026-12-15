import { getStorefrontCatalog } from '@/lib/catalog';
import CatalogoClient from './CatalogoClient';

export default async function CatalogoPage() {
  const { designs, liveSource, statusNotice } = await getStorefrontCatalog();
  return (
    <CatalogoClient
      designs={designs}
      liveSource={liveSource}
      statusNotice={statusNotice}
    />
  );
}

