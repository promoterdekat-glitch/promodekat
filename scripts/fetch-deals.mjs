import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

function sanitizeText(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<[^>]*>?/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function makeSlug(title) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 60) +
    "-" +
    Math.floor(1000 + Math.random() * 9000)
  );
}

async function generateSeoSummary(title, normalPrice, promoPrice, currency, merchantName, useAi) {
  const hemat = normalPrice > promoPrice ? (normalPrice - promoPrice).toLocaleString() : "";
  const fallback = hemat
    ? `Penawaran hemat ${currency} ${hemat} untuk ${title} di ${merchantName}. Segera klaim sebelum kuota habis.`
    : `Promo spesial ${title} tersedia resmi di ${merchantName}. Cek syarat dan ketersediaan stok hari ini.`;

  if (!GEMINI_API_KEY || !useAi) return fallback;

  try {
    const prompt = `Tulis 2 kalimat singkat dalam Bahasa Indonesia yang informatif untuk halaman promo: "${title}" di toko ${merchantName} dengan harga promo ${currency} ${promoPrice}. Tanpa emoji dan tanpa tanda kutip.`;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? sanitizeText(text) : fallback;
  } catch {
    return fallback;
  }
}

function detectCategory(title) {
  const t = title.toLowerCase();
  if (/laptop|macbook|notebook|lenovo|asus|acer|dell|hp victus|thinkpad|ssd|monitor|pc|rtx|keyboard|mouse/.test(t)) {
    return "laptop_komputer";
  }
  if (/mcu|medical|kesehatan|dokter|klinik|vitamin|dental|gigi|rs |rumah sakit|check-up|screening|massage|fitness/.test(t)) {
    return "kesehatan";
  }
  return "hp_gadget";
}

  if (/samsung|iphone|xiaomi|poco|redmi|oppo|vivo|realme|ipad|tablet|earbuds|watch|galaxy|pixel|tv|speaker|camera/.test(t)) {
    return "hp_gadget";
  }
  if (/mcu|medical|kesehatan|dokter|klinik|vitamin|dental|gigi|rs |rumah sakit|check-up|screening|massage|fitness/.test(t)) {
    return "kesehatan";
  }
  if (/kopi|coffee|makan|burger|pizza|voucher makan|resto|kfc|mcd|hokben|starbucks|snack|drink|tea/.test(t)) {
    return "makanan_minuman";
  }
  return "hp_gadget";
}

function getFallbackImage(category) {
  const images = {
    laptop_komputer: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800&q=80",
    hp_gadget: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=800&q=80",
    kesehatan: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=800&q=80",
    makanan_minuman: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80",
  };
  return images[category] || images.hp_gadget;
}

// Tarik hingga 150+ promo real-time dari RSS Feed publik
async function fetchLiveRssDeals() {
  const feeds = [
    { url: "https://www.dealnews.com/c142/Electronics/?rss=1", platform: "Amazon", country: "GLOBAL", currency: "USD" },
    { url: "https://www.dealnews.com/c49/Computers/?rss=1", platform: "Amazon", country: "GLOBAL", currency: "USD" },
    { url: "https://www.dealnews.com/c196/Home-Garden/?rss=1", platform: "Amazon", country: "GLOBAL", currency: "USD" },
    { url: "https://www.dealnews.com/c172/Gaming-Toys/?rss=1", platform: "Amazon", country: "GLOBAL", currency: "USD" },
    { url: "https://www.dealnews.com/c202/Clothing-Accessories/?rss=1", platform: "Amazon", country: "GLOBAL", currency: "USD" },
    { url: "https://www.dealnews.com/c39/Health-Beauty/?rss=1", platform: "Amazon", country: "GLOBAL", currency: "USD" },
  ];

  const liveDeals = [];

  for (const feed of feeds) {
    try {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; PromoDekatBot/1.0)" },
      });
      const xml = await res.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 25);

      for (const match of items) {
        const block = match[1];
        const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "";
        const rawLink = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "";
        const title = sanitizeText(rawTitle);
        const link = sanitizeText(rawLink);

        if (!title || !link.startsWith("http")) continue;

        const priceMatch = title.match(/\$(\d+(?:,\d+)?(?:\.\d+)?)/);
        const promoPrice = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, "")) : 49;
        const normalPrice = Math.round(promoPrice * 1.25);
        const category = detectCategory(title);

        liveDeals.push({
          title,
          category,
          platform: feed.platform,
          merchant_name: "Global Verified Store",
          image_url: getFallbackImage(category),
          normal_price: normalPrice,
          promo_price: promoPrice,
          currency: feed.currency,
          affiliate_url: link,
          country_code: feed.country,
          is_national: true,
          city: "Worldwide",
          lat: null,
          lng: null,
          terms: "Harga dapat berubah sewaktu-waktu sesuai kuota promo.",
          hours_valid: 48,
        });
      }
    } catch (err) {
      console.error("Gagal tarik RSS:", feed.url, err.message);
    }
  }

  return liveDeals;
}

// Katalog Promo Indonesia dengan Link Afiliasi Shopee Resmi Milik Anda
function getCuratedIndonesiaDeals() {
  return [
    {
      title: "Samsung Galaxy A55 5G 8/256GB Garansi Resmi SEIN",
      category: "hp_gadget",
      platform: "Shopee",
      merchant_name: "Samsung Official Shop",
      image_url: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=800&q=80",
      normal_price: 5999000,
      promo_price: 4849000,
      currency: "IDR",
      affiliate_url: "https://s.shopee.co.id/6q2n0uoYQT",
      country_code: "ID",
      is_national: true,
      city: "Indonesia",
      lat: null,
      lng: null,
      terms: "Voucher ekstra potongan tersedia saat checkout di Shopee.",
      hours_valid: 168,
    },
    {
      title: "iPhone 13 128GB Garansi Resmi iBox Indonesia",
      category: "hp_gadget",
      platform: "Shopee",
      merchant_name: "iBox Official Shop",
      image_url: "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=800&q=80",
      normal_price: 10249000,
      promo_price: 8749000,
      currency: "IDR",
      affiliate_url: "https://s.shopee.co.id/70MDDDnv5W",
      country_code: "ID",
      is_national: true,
      city: "Indonesia",
      lat: null,
      lng: null,
      terms: "Bebas ongkir dan proteksi gadget ekstra.",
      hours_valid: 168,
    },
    {
      title: "ASUS Vivobook Go 14 Ryzen 5 16GB/512GB Windows 11 + OHS",
      category: "laptop_komputer",
      platform: "Shopee",
      merchant_name: "ASUS Official Store Indonesia",
      image_url: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=800&q=80",
      normal_price: 8499000,
      promo_price: 6899000,
      currency: "IDR",
      affiliate_url: "https://s.shopee.co.id/7AfdPWnHkZ",
      country_code: "ID",
      is_national: true,
      city: "Indonesia",
      lat: null,
      lng: null,
      terms: "Gratis tas laptop resmi selama persediaan masih ada.",
      hours_valid: 168,
    },
    {
      title: "Lenovo IdeaPad Slim 3 Core i5 16GB SSD 512GB",
      category: "laptop_komputer",
      platform: "Shopee",
      merchant_name: "Lenovo Official Store",
      image_url: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=800&q=80",
      normal_price: 9299000,
      promo_price: 7199000,
      currency: "IDR",
      affiliate_url: "https://s.shopee.co.id/7Kz3bpmePc",
      country_code: "ID",
      is_national: true,
      city: "Indonesia",
      lat: null,
      lng: null,
      terms: "Garansi resmi Lenovo Indonesia 2 tahun + ADP.",
      hours_valid: 168,
    },
    {
      title: "Anker Soundcore R50i NC TWS True Wireless Earbuds",
      category: "hp_gadget",
      platform: "Shopee",
      merchant_name: "Soundcore Official Shop",
      image_url: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=800&q=80",
      normal_price: 399000,
      promo_price: 189000,
      currency: "IDR",
      affiliate_url: "https://s.shopee.co.id/7VITo8m14f",
      country_code: "ID",
      is_national: true,
      city: "Indonesia",
      lat: null,
      lng: null,
      terms: "Flash sale khusus pembeli melalui tautan promo.",
      hours_valid: 168,
    },
    {
      title: "Paket Medical Check-Up Lengkap & Konsultasi Dokter Spesialis",
      category: "kesehatan",
      platform: "RS & Klinik Sekitar",
      merchant_name: "RS Khusus Bedah & THT Jakarta Pusat",
      image_url: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=800&q=80",
      normal_price: 1400000,
      promo_price: 750000,
      currency: "IDR",
      affiliate_url: "https://wa.me/6281281080887?text=Halo%20saya%20ingin%20daftar%20Promo%20MCU",
      country_code: "ID",
      is_national: false,
      city: "Jakarta Pusat",
      lat: -6.1944,
      lng: 106.8492,
      terms: "Wajib booking minimal H-1 dan puasa 8 jam sebelum ambil darah.",
      hours_valid: 168,
    },
    {
      title: "Paket Endoskopi THT & Pemeriksaan Pendengaran Audiometri",
      category: "kesehatan",
      platform: "RS & Klinik Sekitar",
      merchant_name: "Klinik Spesialis THT Salemba",
      image_url: "https://images.unsplash.com/photo-1581594693702-fbdc51b2763b?w=800&q=80",
      normal_price: 950000,
      promo_price: 499000,
      currency: "IDR",
      affiliate_url: "https://wa.me/6281281080887?text=Halo%20saya%20ingin%20daftar%20Promo%20THT",
      country_code: "ID",
      is_national: false,
      city: "Jakarta Pusat",
      lat: -6.1944,
      lng: 106.8492,
      terms: "Berlaku untuk pasien umum dan reservasi via WhatsApp.",
      hours_valid: 168,
    },
  ];
}

async function runIngestion() {
  console.log("Memulai penarikan data diskon otomatis...");

  const localDeals = getCuratedIndonesiaDeals();
  const liveDeals = await fetchLiveRssDeals();
  const incomingDeals = [...localDeals, ...liveDeals];

  let count = 0;

  for (const item of incomingDeals) {
    const { data: existing } = await supabase
      .from("promos")
      .select("id")
      .eq("title", item.title)
      .gt("expires_at", new Date().toISOString())
      .limit(1);

    if (existing && existing.length > 0) continue;

    const useAi = count < 12;
    const aiSummary = await generateSeoSummary(
      item.title,
      item.normal_price,
      item.promo_price,
      item.currency,
      item.merchant_name,
      useAi
    );

    const payload = {
      slug: makeSlug(item.title),
      title: sanitizeText(item.title),
      ai_summary: aiSummary,
      category: item.category,
      platform: item.platform,
      merchant_name: sanitizeText(item.merchant_name),
      image_url: item.image_url,
      normal_price: item.normal_price,
      promo_price: item.promo_price,
      currency: item.currency,
      affiliate_url: item.affiliate_url,
      country_code: item.country_code.toUpperCase(),
      is_national: item.is_national,
      city: item.city,
      terms: sanitizeText(item.terms),
      expires_at: new Date(Date.now() + item.hours_valid * 3600 * 1000).toISOString(),
    };

    if (item.lat && item.lng) {
      payload.location = `SRID=4326;POINT(${item.lng} ${item.lat})`;
    }

    const { error } = await supabase.from("promos").insert(payload);
    if (error) {
      console.error("Gagal insert:", item.title, error.message);
    } else {
      count++;
    }
  }

  console.log(`Selesai. Total promo baru ditambahkan: ${count}`);
}

runIngestion();
