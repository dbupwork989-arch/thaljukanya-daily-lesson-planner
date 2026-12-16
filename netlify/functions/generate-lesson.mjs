
const MODEL = "gemini-3.5-flash-lite";

export default async (request) => {
  const headers = { "Content-Type": "application/json" };

  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "POST request मात्र स्वीकार हुन्छ।" }),
      { status: 405, headers }
    );
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("Gemini API Key भेटिएन।");
    }

    const {
      files,
      grade,
      subject,
      planDate,
      period
    } = await request.json();

    if (!Array.isArray(files) || files.length === 0) {
      return new Response(
        JSON.stringify({ error: "पाठ्यपुस्तकका फोटो अपलोड गर्नुहोस्।" }),
        { status: 400, headers }
      );
    }

    if (files.length > 5) {
      return new Response(
        JSON.stringify({ error: "एकपटकमा बढीमा ५ वटा फोटो मात्र अपलोड गर्न मिल्छ।" }),
        { status: 400, headers }
      );
    }

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    const hasPDF = files.some(file => file.mimeType === "application/pdf");
    const hasImage = files.some(file => file.mimeType.startsWith("image/"));

    if (hasPDF && files.length > 1) {
      return new Response(
        JSON.stringify({ error: "PDF फाइल एक्लै अपलोड गर्नुहोस्।" }),
        { status: 400, headers }
      );
    }

    if (files.length > 1 && !files.every(file => file.mimeType.startsWith("image/"))) {
      return new Response(
        JSON.stringify({ error: "धेरै फाइल अपलोड गर्दा फोटो मात्र छान्नुहोस्।" }),
        { status: 400, headers }
      );
    }

    let totalSize = 0;
    const imageParts = [];

    for (const file of files) {
      if (!file.fileBase64 || !allowedTypes.includes(file.mimeType)) {
        throw new Error("PDF, JPG, PNG वा WEBP फाइल मात्र स्वीकार हुन्छ।");
      }

      const cleanBase64 = file.fileBase64.replace(
        /^data:[^;]+;base64,/,
        ""
      );

      const fileSize = Math.floor(cleanBase64.length * 3 / 4);
      totalSize += fileSize;

      imageParts.push({
        inline_data: {
          mime_type: file.mimeType,
          data: cleanBase64
        }
      });
    }

    if (totalSize > 3.5 * 1024 * 1024) {
      return new Response(
        JSON.stringify({
          error: "सबै फोटोको जम्मा साइज ३.५ MB भन्दा कम राख्नुहोस्।"
        }),
        { status: 413, headers }
      );
    }

    const prompt = `
तपाईं नेपालको प्राथमिक तहका अनुभवी शिक्षक तथा पाठयोजना विशेषज्ञ हुनुहुन्छ।

अपलोड गरिएका सबै पाठ्यपुस्तकका पृष्ठहरू ध्यानपूर्वक पढ्नुहोस्।
सबै फोटोमा भएका विषयवस्तुलाई आपसमा जोडेर एउटै दैनिक पाठयोजना तयार गर्नुहोस्।

कक्षा: ${grade || "१"}
विषय: ${subject || "नेपाली"}
मिति: ${planDate || ""}
पिरियड: ${period || ""}

विद्यालय: श्री थलजुकन्या आधारभूत विद्यालय, टक्सार, लमजुङ।

निर्देशन:
- सबै अपलोड गरिएका पृष्ठहरू पढ्नुहोस्।
- पाठको शीर्षक र विषयवस्तु पहिचान गर्नुहोस्।
- विद्यार्थीको कक्षा र उमेरअनुसार सरल भाषा प्रयोग गर्नुहोस्।
- सिकाइ उपलब्धि मापन गर्न सकिने गरी लेख्नुहोस्।
- शिक्षक र विद्यार्थीका क्रियाकलाप छुट्टाछुट्टै लेख्नुहोस्।
- स्थानीय सामग्री र व्यवहारिक सिकाइलाई प्राथमिकता दिनुहोस्।
- मूल्याङ्कन र गृहकार्य पाठसँग सम्बन्धित बनाउनुहोस्।
- पुस्तकमा नभएको तथ्य नबनाउनुहोस्।
- उत्तर नेपाली भाषामा दिनुहोस्।

तलका Key भएको JSON मात्र फर्काउनुहोस्:
{
  "unit": "एकाइ वा पाठ",
  "lesson_title": "पाठको शीर्षक",
  "duration": "समय अवधि",
  "learning_outcomes": "सिकाइ उपलब्धि",
  "materials": "शैक्षिक सामग्री",
  "teacher_activities": "शिक्षकका क्रियाकलाप",
  "student_activities": "विद्यार्थीका क्रियाकलाप",
  "assessment": "मूल्याङ्कन",
  "homework": "गृहकार्य"
}
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              ...imageParts
            ]
          }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.3
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", result);
      throw new Error(
        result.error?.message || "Gemini बाट उत्तर प्राप्त भएन।"
      );
    }

    const text = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("");

    if (!text) {
      throw new Error("AI ले पाठयोजना तयार गर्न सकेन।");
    }

    const plan = JSON.parse(text);

    return new Response(
      JSON.stringify({ success: true, plan }),
      { status: 200, headers }
    );

  } catch (error) {
    console.error("Lesson generation error:", error);

    return new Response(
      JSON.stringify({
        error: error.message || "पाठयोजना बनाउन समस्या भयो।"
      }),
      { status: 500, headers }
    );
  }
};
