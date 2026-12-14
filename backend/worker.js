/**
 * BrightPath — Cloudflare Worker backend
 * Requires a Workers AI binding named AI in Cloudflare.
 * No student chat history is stored by this code.
 */
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const MAX_INPUT = 1200;
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS, GET',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function json(data, status=200) { return new Response(JSON.stringify(data), {status, headers:corsHeaders}); }
function clean(value, max=MAX_INPUT) { return typeof value === 'string' ? value.trim().slice(0,max) : ''; }
function settings(body) {
  const languages = ['English','Hindi','Marathi'];
  const levels = ['Simple','Normal','Detailed'];
  return {
    language: languages.includes(body.language) ? body.language : 'English',
    level: levels.includes(body.level) ? body.level : 'Simple'
  };
}
async function generate(env, system, user, maxTokens=650) {
  if (!env.AI) throw new Error('Workers AI binding is missing. Add an AI binding named AI in Worker Settings.');
  const result = await env.AI.run(MODEL, {
    messages: [
      {role:'system', content:system},
      {role:'user', content:user}
    ],
    max_tokens:maxTokens,
    temperature:0.4
  });
  const answer = result?.response || result?.output_text || result?.choices?.[0]?.message?.content;
  if (!answer || typeof answer !== 'string') throw new Error('The AI model returned an empty response. Please try again.');
  return answer.trim();
}
const baseRules = 'You are BrightPath, a kind and patient school study helper for students. Use age-appropriate, respectful language. Explain accurately with clear examples. Do not pretend to know facts you are unsure about; say when a teacher or textbook should be checked. Do not ask for or reveal personal information. Do not provide dangerous instructions.';

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:corsHeaders});
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') return new Response('BrightPath AI backend is running. Use the /api/chat, /api/quiz or /api/notes endpoints.',{headers:{'Content-Type':'text/plain; charset=utf-8'}});
    if (request.method !== 'POST') return json({error:'Use POST for this endpoint.'},405);
    if (!['/api/chat','/api/quiz','/api/notes'].includes(url.pathname)) return json({error:'Endpoint not found.'},404);
    let body;
    try { body = await request.json(); } catch { return json({error:'Please send valid JSON.'},400); }
    const {language,level}=settings(body);
    try {
      if (url.pathname === '/api/chat') {
        const question=clean(body.question);
        if (!question) return json({error:'Type a question first.'},400);
        const answer=await generate(env,`${baseRules} Reply in ${language}. Explanation style: ${level}. For a school question, start with a direct answer, explain in short steps, and include one simple example when useful. Use short paragraphs and avoid unnecessary jargon. If the question is unclear, ask one short follow-up.`,question,600);
        return json({answer});
      }
      if (url.pathname === '/api/quiz') {
        const topic=clean(body.topic,160);
        if (!topic) return json({error:'Enter a topic for your quiz.'},400);
        const prompt=`Create exactly 5 school-level multiple-choice questions about: ${topic}. Language: ${language}. Difficulty: ${level}. Return ONLY valid JSON, no markdown fences, with this exact shape: {"questions":[{"question":"...","options":["...","...","...","..."],"answer":0,"explanation":"..."}]}. The answer must be the zero-based index (0 to 3) of the correct option. Make exactly four options per question and ensure only one is correct. Keep explanations short.`;
        const raw=await generate(env,`${baseRules} Follow the requested JSON format exactly.`,prompt,1000);
        let parsed; try { parsed=JSON.parse(raw.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'').trim()); } catch { return json({error:'The AI could not format this quiz correctly. Please try again.'},502); }
        const questions=parsed.questions;
        if (!Array.isArray(questions)||questions.length!==5||questions.some(q=>typeof q.question!=='string'||!Array.isArray(q.options)||q.options.length!==4||!Number.isInteger(q.answer)||q.answer<0||q.answer>3)) return json({error:'The AI returned an incomplete quiz. Please try again.'},502);
        return json({quiz:questions});
      }
      if (url.pathname === '/api/notes') {
        const topic=clean(body.topic,160);
        if (!topic) return json({error:'Enter a topic for your notes.'},400);
        const notes=await generate(env,`${baseRules} Reply in ${language}. Use clear headings, short bullet points, key terms, one example if helpful, and a 2-line quick recap. Keep it concise for student revision.`, `Create easy revision notes for: ${topic}. Explanation style: ${level}.`,700);
        return json({notes});
      }
    } catch (error) {
      console.error('BrightPath request failed:',error?.message||'Unknown error');
      return json({error:'The AI service is temporarily unavailable. Check your AI binding, model access and free usage limit, then try again.'},503);
    }
  }
};
