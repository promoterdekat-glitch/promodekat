import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const AFFILIATE_DEEPLINK_BASE = process.env.AFFILIATE_DEEPLINK_BASE || "https://invl.io/cl_promodekat";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

function sanitizeText(str) {
  return String(str || "").replace(/<[^>]*>?/gm, "").trim();
}

function makeSlug(title) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") +
    "-" +
    Math.floor(1000 + Math.random() * 9000)
  );
}

// Konversi otomatis URL produk menjadi tautan afiliasi Anda
function wrapAffiliateUrl(rawUrl, platform) {
  if (rawUrl.includes("wa.me") || !rawUrl.startsWith("http")) return rawUrl;
  const encoded = encodeURIComponent(rawUrl);
  return `${AFFILIATE_DEEPLINK_BASE}?url=${encoded}&sub_id=promodekat&src=${encodeURIComponent(platform)}`;
}

// Gemini AI menulis deskripsi unik 2 kalimat sesuai bahasa/mata uang promo agar terindeks Google
async function generateSeoSummary(title, normalPrice, promoPrice, currency, merchant) {
  const hemat = (normalPrice - promoPrice).toLocaleString();
  const fallback = `Penawaran hemat ${currency} ${hemat} untuk ${title} di ${merchant}. Segera cek ketersediaan stok dan masa berlaku promo sebelum berakhir.`;

  if (!GEMINI_API_KEY) return fallback;

  try {
    const prompt = `Tulis 2 kalimat ringkas yang informatif untuk halaman promo: "${title}" di ${merchant}. Harga turun dari ${currency} ${normalPrice.toLocaleString()} menjadi ${currency} ${promoPrice.toLocaleString()} (hemat ${currency} ${hemat}). Jelaskan manfaat singkat produk dan ingatkan cek kuota promo. Tanpa emoji.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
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

async function runIngestion() {
  console.log("Memulai penarikan data diskon otomatis lintas negara...");

  const incomingDeals = [
    {
      title: "Samsung Galaxy A55 5G 8/256GB Garansi Resmi SEIN",
      category: "hp_gadget",
      platform: "Shopee",
      merchant_name: "Samsung Official Shop",
      image_url: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=600&q=80",
      normal_price: 5999000,
      promo_price: 4849000,
      currency: "IDR",
      raw_url: "https://shopee.co.id/samsung-galaxy-a55",
      country_code: "ID",
      is_national: true,
      city: "Indonesia",
      lat: null,
      lng: null,
      terms: "Voucher ekstra potongan tersedia saat checkout.",
      hours_valid: 48,
    },
    {
      title: "Lenovo IdeaPad Slim 3 Core i5 16GB SSD 512GB",
      category: "laptop_komputer",
      platform: "Akulaku",
      merchant_name: "Lenovo Official Partner",
      image_url: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=600&q=80",
      normal_price: 9299000,
      promo_price: 7199000,
      currency: "IDR",
      raw_url: "https://www.akulaku.com/lenovo-ideapad-slim-3",
      country_code: "ID",
      is_national: true,
      city: "Indonesia",
      lat: null,
      lng: null,
      terms: "Cicilan 0% tenor hingga 12 bulan.",
      hours_valid: 72,
    },
    {
      title: "Paket Medical Check-Up Lengkap & Konsultasi Dokter Spesialis",
      category: "kesehatan",
      platform: "RS & Klinik Sekitar",
      merchant_name: "RS Khusus Bedah & THT Jakarta Pusat",
      image_url: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=600&q=80",
      normal_price: 1400000,
      promo_price: 750000,
      currency: "IDR",
      raw_url: "https://wa.me/628120000000?text=Halo%20saya%20ingin%20daftar%20Promo%20MCU",
      country_code: "ID",
      is_national: false,
      city: "Jakarta Pusat",
      lat: -6.1944,
      lng: 106.8492,
      terms: "Wajib booking minimal H-1 dan puasa 8 jam sebelum ambil darah.",
      hours_valid: 168,
    },
    {
      title: "Apple MacBook Air M2 13-inch 8GB/256GB (Global Deal)",
      category: "laptop_komputer",
      platform: "Amazon",
      merchant_name: "Apple Store Global",
      image_url: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600&q=80",
      normal_price: 999,
      promo_price: 799,
      currency: "USD",
      raw_url: "https://www.amazon.com/dp/B0B3C2R8MP",
      country_code: "GLOBAL",
      is_national: true,
      city: "Worldwide",
      lat: null,
      lng: null,
      terms: "International shipping available on selected regions.",
      hours_valid: 72,
    },
    {
      title: "Klook Kuala Lumpur & Singapore Full Health Screening Voucher",
      category: "kesehatan",
      platform: "Shopee",
      merchant_name: "Sunway Medical Partner MY",
      image_url: "https://images.unsplash.com/photo-1538108149393-fbbd81895907?w=600&q=80",
      normal_price: 650,
      promo_price: 420,
      currency: "MYR",
      raw_url: "https://shopee.com.my/sunway-health-screening",
      country_code: "MY",
      is_national: true,
      city: "Kuala Lumpur",
      lat: 3.0673,
      lng: 101.6085,
      terms: "Advance appointment required via merchant voucher.",
      hours_valid: 120,
    },
  ];

  let count = 0;
  for (const item of incomingDeals) {
    const { data: existing } = await supabase
      .from("promos")
      .select("id")
      .eq("title", item.title)
      .gt("expires_at", new Date().toISOString())
      .limit(1);

    if (existing && existing.length > 0) continue;

    const aiSummary = await generateSeoSummary(
      item.title,
      item.normal_price,
      item.promo_price,
      item.currency,
      item.merchant_name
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
      affiliate_url: item.raw_url.includes("wa.me") ? item.raw_url : wrapAffiliateUrl(item.raw_url, item.platform),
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
      console.error("Gagal insert ke Supabase:", error.message, error.details);
    } else {
      count++;
    }
  }

  console.log(`Selesai. Total promo baru ditambahkan: ${count}`);
}

runIngestion();
