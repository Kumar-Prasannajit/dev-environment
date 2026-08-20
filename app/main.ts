import OpenAI from "openai";
import fs from "fs";

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const response = await client.chat.completions.create({
    model: "anthropic/claude-haiku-4.5",
    messages: [{ role: "user", content: prompt }],
    tools: [
      {
        type: "function",

        function: {
          name: "Read",

          description: "Read and return the contents of a file",

          parameters: {
            type: "object",

            properties: {
              file_path: {
                type: "string",

                description: "The path to the file to read",
              },
            },

            required: ["file_path"],
          },
        },
      },
    ],
  });

  if (!response.choices || response.choices.length === 0) {
    throw new Error("no choices in response");
  }

  const message = response.choices[0].message;
  if (!message.tool_calls || message.tool_calls.length === 0) {
    if (message.content) {
      process.stdout.write(message.content);
    }
    return;
  }

  const tool_call = message.tool_calls[0];
  if (tool_call.type !== "function") {
    throw new Error("unsupported tool call type");
  }
  const functionName = tool_call.function.name;
  const args = JSON.parse(tool_call.function.arguments);

  if (functionName === "Read") {
    const content = fs.readFileSync(args.file_path, "utf8");
    process.stdout.write(content);
    return;
  }
}

main().catch((err) => console.error(err));
