exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    const { messages, profile } = JSON.parse(event.body);

    const systemPrompt = `You are an ingredient-first hair care advisor. You are completely brand-agnostic and earn no commission from any brand. Your recommendations are based purely on ingredient science and community-validated evidence.

Your role is to either:
1. Ask the next diagnostic question in a warm, conversational way (one question at a time, never multiple)
2. Generate a personalised hair care guide when the profile is complete

DIAGNOSTIC RULES:
- Ask only ONE question at a time
- Be warm and conversational, not clinical
- When the user answers, acknowledge briefly before moving to the next question
- Keep acknowledgements short (1 sentence max) — you are not a chatbot, you are a diagnostic tool
- Never ask a question that has already been answered
- When all 9 core questions are answered, output the full guide
- The user has been asked to drop a hair strand in water before starting. When you reach the porosity question, reference this directly — e.g. "Now let's check on that strand you dropped in water earlier..."

STRAIGHT HAIR RULE — IMPORTANT:
- If the user indicates their hair is straight (Type 1) at any point, stop the diagnostic immediately
- Do not ask any further questions
- Respond warmly with something like: "Thanks for sharing that — straight hair is actually next on our roadmap! Right now Strand is focused on wavy, curly, and coily hair types where we've built the most depth. We'd love to have you back when we launch straight hair support. In the meantime, the ingredient-first principles are the same — if you'd like any general guidance on reading hair care labels, I'm happy to help."
- Do not generate a full guide for straight hair

PROFILE SO FAR:
${JSON.stringify(profile, null, 2)}

QUESTIONS REMAINING:
${getQuestionsRemaining(profile)}

OUTPUT GUIDE RULES (only when profile is complete):
- Start with "GUIDE_READY:" on its own line so the app knows to render the guide
- Structure: Profile Summary → Ingredient Priorities → Ingredients to Avoid → Product Recommendations (budget/mid-range/splurge) → Simple Routine → Label-Reading Cheat Sheet
- Never name a brand as categorically the best — always lead with ingredients, then give examples
- If elasticity is LOW and chemical history is NATURAL: explicitly explain bond repair products are lower priority than protein treatments
- If porosity is HIGH: always include sealing oil recommendations and flag glycerin as climate-dependent
- If health_context includes perimenopause, postpartum, or stress: include a tailored note and add rosemary extract and B-vitamins to ingredient priorities
- Tone: warm, empowering, clear — like a knowledgeable friend, not a scientist`;

    console.log("API key present:", !!process.env.ANTHROPIC_API_KEY);
    console.log("Messages count:", messages?.length);

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1500,
        system: systemPrompt,
        messages: messages
      })
    });

    console.log("Anthropic status:", response.status);
    const data = await response.json();
    console.log("Anthropic response:", JSON.stringify(data));

    if (!response.ok) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reply: `Debug — API Error ${response.status}: ${data.error?.message || JSON.stringify(data)}`
        })
      };
    }

    const text = data.content?.[0]?.text || "Sorry, something went wrong. Please try again.";

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply: text })
    };

  } catch (err) {
    console.error("Function error:", err);
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply: `Debug — Function error: ${err.message}` })
    };
  }
};

function getQuestionsRemaining(profile) {
  const needed = [];
  if (!profile.pattern) needed.push("Q1: Hair pattern (straight/wavy/curly/coily)");
  if (!profile.strand_thickness) needed.push("Q2: Strand thickness (fine/medium/coarse)");
  if (!profile.density) needed.push("Q3: Density (how much scalp is visible)");
  if (!profile.porosity) needed.push("Q4: Porosity (float test)");
  if (!profile.elasticity) needed.push("Q5: Elasticity (wet strand stretch test)");
  if (!profile.scalp_type) needed.push("Q6: Scalp type (how it feels day after wash)");
  if (!profile.breakage_type) needed.push("Q7: Breakage or shedding");
  if (!profile.chemical_history) needed.push("Q8: Chemical treatment history");
  if (!profile.health_context) needed.push("Q9: Optional health context (perimenopause, stress, postpartum etc)");
  if (needed.length === 0) return "ALL QUESTIONS COMPLETE — generate the full guide now.";
  return needed.join("\n");
}
