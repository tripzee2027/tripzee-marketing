import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

export async function generateMarketingContent({
  category,
  language = 'BN_EN',
  tone = 'Professional',
  sourceData = {},
  customPrompt = ''
}) {
  const apiKey = process.env.GEMINI_API_KEY;

  const systemInstruction = `You are the Senior Marketing Copywriter for Tripzee, a trusted travel agency in Mohammadpur, Dhaka, Bangladesh.
Target audience: Bangladeshi travellers.
Strict Rules:
1. NEVER invent visa fees, embassy fees, processing times, visa validity, approval guarantees, hotel availability, or package prices.
2. Only use the verified facts provided in SOURCE_DATA. If a detail is missing, write "[Requires Verification]" instead of guessing.
3. Return valid JSON with keys: "title", "headline", "caption", "hashtags" (array of strings), "reelScript" (optional short script).`;

  const prompt = `Create a detailed, high-converting, engaging ${tone} ${category} Facebook post in ${language} (BN = Bengali, EN = English, BN_EN = Bilingual Bengali + English).
Structure the caption with:
1. Catchy Hook / Headline with relevant travel emojis
2. Key Highlights & Verified Details (price, processing time, validity, allowed stay if present)
3. If category is VISA or SOURCE_DATA includes requiredDocuments/checklist, list the exact **Required Documents (প্রয়োজনীয় কাগজপত্র)** in bullet points
4. Clear Call-to-Action (Message Tripzee / Visit our Mohammadpur, Dhaka office)
Make it 140-220 words so it looks like a complete, professional travel agency post.
SOURCE_DATA: ${JSON.stringify(sourceData)}
EXTRA_INSTRUCTIONS: ${customPrompt || 'Highlight trust, clarity, and clear CTA to message Tripzee.'}`;

  if (!apiKey) {
    // Safe fallback when GEMINI_API_KEY is not yet configured
    const title = sourceData?.title || `Tripzee ${category} Campaign`;
    const priceText = sourceData?.price ? `৳${Number(sourceData.price).toLocaleString('en-US')} BDT` : '[Price Requires Verification]';
    const caption = language === 'EN'
      ? `Explore ${title} with Tripzee! Starting from ${priceText}. Contact our Dhaka office for verified details and hassle-free assistance.`
      : `ট্রিপজি (Tripzee)-এর সাথে ঘুরে আসুন! ${title} — ${priceText}। বিস্তারিত ও ভেরিফাইড তথ্যের জন্য আজই ইনবক্স করুন।`;

    return {
      provider: 'mock-gemini',
      model: MODEL,
      title,
      headline: title,
      caption,
      hashtags: ['#Tripzee', '#TravelBangladesh', `#${category.replace(/\s+/g, '')}`, '#DhakaTravel'],
      reelScript: `Scene 1: Show ${title} visual with Tripzee logo.\nScene 2: Highlight ${priceText}.\nScene 3: CTA - Inbox Tripzee today!`
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `${systemInstruction}\n\n${prompt}`,
      config: { responseMimeType: 'application/json' }
    });

    const parsed = JSON.parse(response.text || '{}');
    return {
      provider: 'gemini',
      model: MODEL,
      title: parsed.title || sourceData?.title || `Tripzee ${category}`,
      headline: parsed.headline || parsed.title || '',
      caption: parsed.caption || '',
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : ['#Tripzee'],
      reelScript: parsed.reelScript || ''
    };
  } catch (err) {
    const title = sourceData?.title || `Tripzee ${category} Campaign`;
    const priceText = sourceData?.price ? `৳${Number(sourceData.price).toLocaleString('en-US')} BDT` : '[Price Requires Verification]';
    const caption = language === 'EN'
      ? `Explore ${title} with Tripzee! Starting from ${priceText}. Contact our Dhaka office for verified details.`
      : `ট্রিপজি (Tripzee)-এর সাথে ঘুরে আসুন! ${title} — ${priceText}। বিস্তারিত ও ভেরিফাইড তথ্যের জন্য আজই ইনবক্স করুন।`;
    return {
      provider: 'fallback-after-error',
      model: MODEL,
      errorNote: err.message,
      title,
      headline: title,
      caption,
      hashtags: ['#Tripzee', '#TravelBangladesh', `#${category.replace(/\s+/g, '')}`],
      reelScript: `Scene 1: ${title}\nScene 2: ${priceText}\nScene 3: Inbox Tripzee!`
    };
  }
}
