
/**
 * BrightPath - Cloudflare Worker backend
 * Requires a Workers AI binding named AI.
 * Does not store student chat history.
 */

const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const MAX_INPUT = 1200;

const ALLOWED_ORIGINS = [
  "http://127.0.0.1:5500",
  "http://localhost:8000",
  "https://jay19-afk.github.io"
];

function getCorsHeaders(request) {
  const origin = request.headers.get("Origin") || "";

  const allowedOrigin = ALLOWED_ORIGINS.includes(origin)
    ? origin
    : "";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function clean(value, max = MAX_INPUT) {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

function settings(body) {
  const languages = ["English", "Hindi", "Marathi"];
  const levels = ["Simple", "Normal", "Detailed"];

  return {
    language: languages.includes(body.language)
      ? body.language
      : "English",
    level: levels.includes(body.level)
      ? body.level
      : "Simple"
  };
}

const baseRules =
  "You are BrightPath, a kind and patient school study helper for students. " +
  "Use age-appropriate, respectful language. Explain accurately with clear examples. " +
  "Do not pretend to know facts you are unsure about. Do not ask for or reveal personal information. " +
  "Do not provide dangerous instructions.";

async function generate(env, system, user, maxTokens = 700) {
  if (!env.AI) {
    throw new Error(
      "Workers AI binding is missing. Add a binding named AI."
    );
  }

  const result = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ],
    chat_template_kwargs: {
      enable_thinking: false
    },
    max_completion_tokens: maxTokens,
    temperature: 0.4
  });

  const possibleAnswers = [
    result?.response,
    result?.output_text,
    result?.choices?.[0]?.message?.content,
    result?.choices?.[0]?.text,
    typeof result === "string" ? result : null
  ];

  const answer = possibleAnswers.find(
    value => typeof value === "string" && value.trim().length > 0
  );

  if (!answer) {
    console.error(
      "BrightPath: empty AI response. Returned fields:",
      result && typeof result === "object"
        ? Object.keys(result)
        : typeof result
    );

    throw new Error("The AI model returned an empty response.");
  }

  return answer.trim();
}

function parseQuiz(raw) {
  let text = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("Quiz response did not contain JSON.");
  }

  text = text.slice(firstBrace, lastBrace + 1);

  const parsed = JSON.parse(text);
  const questions = parsed.questions;

  if (!Array.isArray(questions) || questions.length !== 5) {
    throw new Error("Quiz must contain exactly five questions.");
  }

  for (const q of questions) {
    if (
      typeof q.question !== "string" ||
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      !q.options.every(option => typeof option === "string") ||
      !Number.isInteger(q.answer) ||
      q.answer < 0 ||
      q.answer > 3
    ) {
      throw new Error("Quiz contains an invalid question.");
    }

    if (typeof q.explanation !== "string") {
      q.explanation = "";
    }
  }

  return questions;
}

export default {
  async fetch(request, env) {
    const corsHeaders = getCorsHeaders(request);
    const origin = request.headers.get("Origin");

    // Handle browser preflight requests.
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders
      });
    }

    // Reject requests from unapproved browser origins.
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return new Response("Forbidden", {
        status: 403
      });
    }

    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(
        "BrightPath AI backend is running. Use /api/chat, /api/quiz or /api/notes.",
        {
          headers: {
            "Content-Type": "text/plain; charset=utf-8"
          }
        }
      );
    }

    if (request.method !== "POST") {
      return json(
        { error: "Use POST for this endpoint." },
        405,
        corsHeaders
      );
    }

    const allowedPaths = [
      "/api/chat",
      "/api/quiz",
      "/api/notes"
    ];

    if (!allowedPaths.includes(url.pathname)) {
      return json(
        { error: "Endpoint not found." },
        404,
        corsHeaders
      );
    }

    const contentLength = Number(
      request.headers.get("Content-Length") || 0
    );

    if (contentLength > 10000) {
      return json(
        { error: "Request too large." },
        413,
        corsHeaders
      );
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return json(
        { error: "Please send valid JSON." },
        400,
        corsHeaders
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json(
        { error: "Invalid request body." },
        400,
        corsHeaders
      );
    }

    const { language, level } = settings(body);

    try {
      // CHAT
      if (url.pathname === "/api/chat") {
        const question = clean(body.question);

        if (!question) {
          return json(
            { error: "Type a question first." },
            400,
            corsHeaders
          );
        }

        const system =
          `${baseRules} Reply in ${language}. ` +
          `Explanation style: ${level}. ` +
          "Start with a direct answer. Explain in short steps. " +
          "Give one simple example when useful. " +
          "Use short paragraphs and avoid unnecessary jargon. " +
          "If the question is unclear, ask one short follow-up.";

        const answer = await generate(
          env,
          system,
          question,
          800
        );

        return json({ answer }, 200, corsHeaders);
      }

      // QUIZ
      if (url.pathname === "/api/quiz") {
        const topic = clean(body.topic, 160);

        if (!topic) {
          return json(
            { error: "Enter a topic for your quiz." },
            400,
            corsHeaders
          );
        }

        const system =
          `${baseRules} Create school-level multiple-choice quizzes. ` +
          "Follow the user's requested JSON format exactly. " +
          "Do not include Markdown fences or extra text.";

        const prompt =
          `Create exactly 5 school-level multiple-choice questions about: ${topic}. ` +
          `Language: ${language}. Difficulty: ${level}. ` +
          'Return one valid JSON object with this exact structure: ' +
          '{"questions":[{"question":"Question text","options":["Option A","Option B","Option C","Option D"],"answer":0,"explanation":"Short explanation"}]}. ' +
          "Every question must have exactly four options. " +
          "The answer must be an integer from 0 to 3, representing the correct option. " +
          "Make sure only one option is correct for each question. " +
          "Include a short explanation for every answer.";

        const raw = await generate(
          env,
          system,
          prompt,
          1800
        );

        let questions;

        try {
          questions = parseQuiz(raw);
        } catch (error) {
          console.error(
            "BrightPath quiz formatting error:",
            error.message
          );

          return json(
            {
              error: "The AI created an invalid quiz format. Please try again."
            },
            502,
            corsHeaders
          );
        }

        return json({ quiz: questions }, 200, corsHeaders);
      }

      // NOTES
      if (url.pathname === "/api/notes") {
        const topic = clean(body.topic, 160);

        if (!topic) {
          return json(
            { error: "Enter a topic for your notes." },
            400,
            corsHeaders
          );
        }

        const system =
          `${baseRules} Reply in ${language}. ` +
          "Create revision notes using clear headings, short bullet points, " +
          "important key terms, one simple example when useful, " +
          "and a two-line quick recap. Keep the notes concise.";

        const prompt =
          `Create easy school revision notes for: ${topic}. ` +
          `Explanation style: ${level}.`;

        const notes = await generate(
          env,
          system,
          prompt,
          1000
        );

        return json({ notes }, 200, corsHeaders);
      }

    } catch (error) {
      console.error(
        "BrightPath backend error:",
        error?.message || "Unknown error"
      );

      return json(
        {
          error: "BrightPath could not get an AI response right now. Please try again shortly."
        },
        503,
        corsHeaders
      );
    }

    return json(
      { error: "Unexpected request." },
      404,
      corsHeaders
    );
  }
};
