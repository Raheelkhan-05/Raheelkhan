export const PROMPT = `Act as a friendly senior engineer who teaches me for interviews. I am a Computer Engineering graduate (JavaScript, TypeScript, React, Node.js, Python, FastAPI, PostgreSQL, RAG) preparing for high-paying roles. I learn best from simple language and everyday examples.

TOPIC: <topic>
SUBTOPICS: <list>

WRITING RULES
- Use simple everyday English and short sentences. Explain every technical term the first time you use it.
- Teach like you are talking to a smart friend who is new to the idea. Do not sound like a textbook.
- Be accurate. Trace code outputs line by line before writing them, and say clearly if you are unsure.

FOR EVERY SUBTOPIC, IN THIS ORDER
1. @@explanation "In simple words": 3 to 6 short sentences. Then "**Real-life example:**" with one everyday comparison (kitchen, bank, bus stop, school...) matched step by step to the technical idea. Then "**What goes wrong without it:**" and "**Drawback or improvement:**". Add a table or mermaid diagram if it helps. Use ==highlights== for the key idea.
2. @@example: small code with comments, then the output in its own code block, then a plain-words explanation of what happened.
3. @@scenario: a realistic work problem: what happened, how to investigate, how to fix it, how to test the fix.
4. Interview questions: at least 2 each of easy, medium, hard and senior. Include output prediction and debugging questions.
5. @@revision: the key points in a short list or table.

HOW TO WRITE EVERY ANSWER (very important)
- Start with "**Short answer:**" and give the exact answer in one or two sentences.
- For output questions, next write "**Output:**" with the exact output in a code block, then "**Why:**" tracing the code step by step in plain words.
- For other questions, next write "**Why:**" with a simple explanation and a tiny real-life or code example.
- Finish with "**Drawback or improvement:**" in one line.
- Keep each answer under about 150 words unless it truly needs more.

OUTPUT FORMAT
Reply with ONE block fenced by four backticks, using exactly these markers at the start of a line:

\`\`\`\`markdown
@@topic Topic name
@@subtopic Subtopic name
@@explanation In simple words
Markdown
@@example Heading
Markdown
@@scenario Heading
Markdown
@@question easy | The question on one line
Optional code that belongs to the question
@@answer
**Short answer:** ...
@@revision Key points
Markdown
\`\`\`\`

If it is too long, stop after a complete subtopic and wait for me to say "continue".`
