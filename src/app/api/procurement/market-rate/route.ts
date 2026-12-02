import { NextRequest, NextResponse } from 'next/server';
import {
  parseProductSpecifications,
  normalizeOfferUnitPrice,
  computeMarketBenchmark,
  type MarketOffer,
} from '@/lib/procurement/market-intelligence-engine';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(body?.query || '').trim();
    if (!query) {
      return NextResponse.json({ success: false, error: 'Product query is required' }, { status: 400 });
    }

    const spec = parseProductSpecifications(query);
    const offers: MarketOffer[] = Array.isArray(body?.historicalOffers)
      ? body.historicalOffers
      : [];

    const serpApiKey = process.env.SERPAPI_API_KEY;
    let liveApiConfigured = false;

    if (serpApiKey) {
      liveApiConfigured = true;
      try {
        const url = `https://serpapi.com/search.json?engine=google_shopping&q=${encodeURIComponent(
          spec.normalizedName
        )}&gl=in&hl=en&api_key=${encodeURIComponent(serpApiKey)}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const shopping = Array.isArray(data?.shopping_results) ? data.shopping_results : [];
          for (let i = 0; i < Math.min(5, shopping.length); i++) {
            const item = shopping[i];
            const extracted = Number(item.extracted_price || 0);
            if (extracted > 0) {
              offers.push({
                id: `SERP-${i + 1}`,
                sourceName: 'Google Shopping (SerpApi)',
                sellerName: String(item.source || 'Online Seller'),
                sourceUrl: item.link,
                rawUnitPrice: extracted,
                gstIncluded: true,
                normalizedUnitPrice: normalizeOfferUnitPrice({
                  rawUnitPrice: extracted,
                  gstIncluded: true,
                }),
                availability: 'In Stock',
                retrievedAt: new Date().toISOString(),
                matchedSpecs: String(item.title || spec.normalizedName),
                isCredible: true,
              });
            }
          }
        }
      } catch {
        // Controlled fallback: return internal/vendor offers without fabricating rates
      }
    }

    const benchmark = computeMarketBenchmark(spec, offers);

    return NextResponse.json({
      success: true,
      liveApiConfigured,
      benchmark,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Market rate lookup failed' },
      { status: 400 }
    );
  }
}
