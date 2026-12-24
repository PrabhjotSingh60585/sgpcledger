import { NextRequest, NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import {
  parseProductSpecifications,
  normalizeOfferUnitPrice,
  computeMarketBenchmark,
  type MarketOffer,
} from '@/lib/procurement/market-intelligence-engine';

export const dynamic = 'force-dynamic';

function extractSellerFromUrl(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./i, '');
    if (host.includes('amazon')) return 'Amazon India';
    if (host.includes('flipkart')) return 'Flipkart';
    if (host.includes('indiamart')) return 'IndiaMART';
    if (host.includes('gem.gov.in')) return 'GeM Portal';
    if (host.includes('moglix')) return 'Moglix';
    if (host.includes('jiomart')) return 'JioMart';
    return host;
  } catch {
    return 'Online Shop';
  }
}

/**
 * Extracts real INR prices from public online marketplace search snippets.
 * Never fabricates prices when network or parsing yields no verified matches.
 */
async function fetchPublicOnlineShopOffers(normalizedName: string): Promise<{
  offers: MarketOffer[];
  checked: boolean;
}> {
  const offers: MarketOffer[] = [];
  try {
    const searchQuery = `${normalizedName} price india (site:amazon.in OR site:flipkart.com OR site:indiamart.com OR site:moglix.com OR site:gem.gov.in)`;
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}`;
    const res = await fetch(url, {
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SGPC Ledger/1.0)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return { offers, checked: false };

    const html = await res.text();
    const blockRegex = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)/gi;
    let match: RegExpExecArray | null;
    let idx = 0;

    while ((match = blockRegex.exec(html)) !== null && offers.length < 6) {
      idx += 1;
      const href = match[1] || '';
      const title = match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const snippet = (match[3] || match[4] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const combined = `${title} ${snippet}`;

      const priceMatch = combined.match(/(?:₹|Rs\.?|INR)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i);
      if (!priceMatch) continue;

      const numericPrice = Number(priceMatch[1].replace(/,/g, ''));
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) continue;

      let resolvedUrl = href;
      const uddgMatch = href.match(/uddg=([^&]+)/);
      if (uddgMatch) {
        try {
          resolvedUrl = decodeURIComponent(uddgMatch[1]);
        } catch {
          resolvedUrl = href;
        }
      }

      const sellerName = extractSellerFromUrl(resolvedUrl);
      offers.push({
        id: `SHOP-${idx}`,
        sourceName: `Online Shop (${sellerName})`,
        sellerName,
        sourceUrl: resolvedUrl,
        rawUnitPrice: numericPrice,
        gstIncluded: true,
        normalizedUnitPrice: normalizeOfferUnitPrice({
          rawUnitPrice: numericPrice,
          gstIncluded: true,
        }),
        availability: 'In Stock',
        retrievedAt: new Date().toISOString(),
        matchedSpecs: title || normalizedName,
        isCredible: true,
      });
    }

    return { offers, checked: true };
  } catch {
    return { offers, checked: false };
  }
}

export async function POST(req: NextRequest) {
  try {
    const principal = await getRequestPrincipal(req);
    if (!principal) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required.' }, { status: 401 });
    }
    if (String(principal.role || '').trim().toLowerCase() === 'student') {
      return NextResponse.json({ success: false, error: 'Forbidden: Procurement market lookup is restricted to staff and governance roles.' }, { status: 403 });
    }
    const body = await req.json();
    const query = String(body?.query || '').trim();
    if (!query) {
      return NextResponse.json({ success: false, error: 'Product query is required' }, { status: 400 });
    }

    const spec = parseProductSpecifications(query);
    const offers: MarketOffer[] = Array.isArray(body?.historicalOffers)
      ? [...body.historicalOffers]
      : [];

    const serpApiKey = process.env.SERPAPI_API_KEY;
    let liveApiConfigured = false;
    let liveShopCount = 0;
    const sourcesChecked: string[] = [];

    if (serpApiKey) {
      liveApiConfigured = true;
      sourcesChecked.push('Google Shopping (SerpApi)');
      try {
        const url = `https://serpapi.com/search.json?engine=google_shopping&q=${encodeURIComponent(
          spec.normalizedName
        )}&gl=in&hl=en&api_key=${encodeURIComponent(serpApiKey)}`;
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          const data = await res.json();
          const shopping = Array.isArray(data?.shopping_results) ? data.shopping_results : [];
          for (let i = 0; i < Math.min(6, shopping.length); i++) {
            const item = shopping[i];
            const extracted = Number(item.extracted_price || 0);
            if (extracted > 0) {
              liveShopCount += 1;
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
        // Controlled fallback to public online shop lookup and ERP order history
      }
    }

    if (body?.fetchOnline !== false) {
      const publicLookup = await fetchPublicOnlineShopOffers(spec.normalizedName);
      if (publicLookup.checked) {
        sourcesChecked.push('Indian Online Shops (Amazon/Flipkart/IndiaMART/GeM/Moglix)');
      }
      for (const shopOffer of publicLookup.offers) {
        liveShopCount += 1;
        offers.push(shopOffer);
      }
    }

    const benchmark = computeMarketBenchmark(spec, offers);

    return NextResponse.json({
      success: true,
      liveApiConfigured: liveApiConfigured || liveShopCount > 0,
      liveShopCount,
      liveShopStatus: liveShopCount > 0 ? 'live' : 'unavailable',
      sourcesChecked,
      benchmark,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Market rate lookup failed' },
      { status: 400 }
    );
  }
}
